// Keeps this browser's state in step with the account on the server. state.ts stays the store;
// this module owns the account token and the sync loop.
//
// The server holds one doc per key (shared/sync.ts) with a version. `baseline` remembers, per key,
// the version this browser last saw on the server and a hash of its value. A local value whose hash
// differs from the baseline is an unsent edit: it's PUT with the baseline version, and if the server
// moved on meanwhile (409) the server copy wins. Pulls adopt every doc whose version moved.
import { docsOf, parseDocKey } from '../../shared/sync'
import { USE_FIXTURES } from './api'
import { DEFAULT_SETTINGS, emptyPersisted, getPersisted, setState, subscribe, type State } from './state'

const TOKEN_KEY = 'tapcook:token'
const BASELINE_KEY = 'tapcook:synced'
const PUSH_DELAY = 300
const PULL_EVERY = 20_000
const RETRY_DELAY = 5_000

interface Seen {
  v: number // server version
  h: string // hash of its value
}

class Unauthorized extends Error {}

let baseline: Record<string, Seen> = loadBaseline()
let running = false
let queue: Promise<unknown> = Promise.resolve()
let pushTimer: ReturnType<typeof setTimeout> | undefined
let retryTimer: ReturnType<typeof setTimeout> | undefined
const rejected = new Map<string, string>() // key → hash the server refused (too big), so it isn't retried forever
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('tapcook:sync') : null

const token = () => localStorage.getItem(TOKEN_KEY)

/** Private link that signs another browser into this account. */
export function deviceLink(): string | null {
  const t = token()
  return t ? `${location.origin}/?account=${encodeURIComponent(t)}` : null
}

export function startSync() {
  if (USE_FIXTURES) {
    setState({ synced: true })
    return
  }
  adoptLinkedAccount()
  subscribe(() => {
    saveBaseline() // written with every state save, so the stored state and baseline come from the same tab
    schedulePush()
  })
  const pullIfVisible = () => document.visibilityState === 'visible' && void sync(true)
  window.addEventListener('focus', pullIfVisible)
  document.addEventListener('visibilitychange', pullIfVisible)
  setInterval(pullIfVisible, PULL_EVERY)
  if (channel) channel.onmessage = () => void sync(true)
  void boot()
}

// Opening `/?account=<token>` switches this browser to that account, replacing its local data.
function adoptLinkedAccount() {
  const params = new URLSearchParams(location.search)
  const linked = params.get('account')
  if (!linked) return
  params.delete('account')
  const query = params.toString()
  history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`)
  if (linked === token()) return
  localStorage.setItem(TOKEN_KEY, linked)
  baseline = {}
  saveBaseline()
  setState(emptyPersisted())
}

async function boot() {
  for (let delay = 1000; ; delay = Math.min(delay * 2, 30_000)) {
    try {
      await exclusive(async () => {
        if (!token()) await withLock('tapcook:account', createAccount)
        await pull()
      })
      break
    } catch (err) {
      if (err instanceof Unauthorized) forgetAccount()
      else await sleep(delay) // server unreachable: keep working locally and try again
    }
  }
  running = true
  setState({ synced: true })
  schedulePush(0)
}

// First run in this browser: the account starts with whatever is already here.
async function createAccount() {
  if (token()) return // another tab made it while we waited for the lock
  const docs = docsOf(getPersisted())
  const res = await call('POST', '/api/account', JSON.stringify({ docs }))
  if (!res.ok) throw new Error(`Could not create account: ${res.status}`)
  localStorage.setItem(TOKEN_KEY, ((await res.json()) as { token: string }).token)
  // The server now holds exactly what was sent, at version 1. Edits made while this request was in
  // flight (say, the nearest store getting picked) then differ from the baseline and get pushed.
  baseline = Object.fromEntries(Object.entries(docs).map(([key, value]) => [key, { v: 1, h: hash(JSON.stringify(value)) }]))
  saveBaseline()
}

function forgetAccount() {
  localStorage.removeItem(TOKEN_KEY)
  baseline = {}
  saveBaseline()
}

function schedulePush(delay = PUSH_DELAY) {
  if (!running) return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => void sync(false), delay)
}

function sync(pullFirst: boolean) {
  return exclusive(async () => {
    if (!running) return // still booting; boot pulls and pushes when it's done
    clearTimeout(retryTimer)
    try {
      if (pullFirst) await pull()
      await push()
    } catch (err) {
      if (err instanceof Unauthorized) {
        // The account is gone (e.g. the server's database was reset): start a new one from local data.
        forgetAccount()
        running = false
        setState({ synced: false })
        void boot()
        return
      }
      retryTimer = setTimeout(() => void sync(true), RETRY_DELAY)
    }
  })
}

async function pull() {
  const res = await call('GET', '/api/state')
  if (res.status === 401) throw new Unauthorized()
  if (!res.ok) throw new Error(`GET /api/state: ${res.status}`)
  const { docs } = (await res.json()) as { docs: Record<string, { value: unknown; version: number }> }
  const changed: Record<string, unknown> = {}
  for (const [key, doc] of Object.entries(docs)) {
    if (baseline[key]?.v === doc.version) continue
    changed[key] = doc.value
    baseline[key] = { v: doc.version, h: hash(JSON.stringify(doc.value)) }
  }
  applyDocs(changed)
  saveBaseline()
}

async function push() {
  let pushed = false
  for (const [key, value] of Object.entries(docsOf(getPersisted()))) {
    const json = JSON.stringify(value)
    const h = hash(json)
    const seen = baseline[key]
    if (seen?.h === h || rejected.get(key) === h) continue
    const res = await call('PUT', `/api/state/${encodeURIComponent(key)}`, `{"value":${json},"baseVersion":${seen?.v ?? 0}}`)
    if (res.status === 401) throw new Unauthorized()
    if (res.status === 409) {
      // Another tab or device wrote this first: take theirs.
      const doc = (await res.json()) as { value: unknown; version: number }
      baseline[key] = { v: doc.version, h: hash(JSON.stringify(doc.value)) }
      applyDocs({ [key]: doc.value })
    } else if (res.ok) {
      baseline[key] = { v: ((await res.json()) as { version: number }).version, h }
      pushed = true
    } else if (res.status === 400 || res.status === 413) {
      console.warn(`sync: server refused ${key}`, res.status)
      rejected.set(key, h)
    } else {
      throw new Error(`PUT ${key}: ${res.status}`)
    }
  }
  saveBaseline()
  if (pushed) {
    setState({}) // re-save local state next to the new baseline
    channel?.postMessage('pushed') // other tabs of this browser pull now
  }
}

function applyDocs(docs: Record<string, unknown>) {
  if (!Object.keys(docs).length) return
  setState((s) => {
    const patch: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(docs)) {
      const ref = parseDocKey(key)
      if (!ref) continue
      if (ref.week === undefined) patch[ref.field] = ref.field === 'settings' ? { ...DEFAULT_SETTINGS, ...(value as object) } : value
      else patch[ref.field] = { ...((patch[ref.field] ?? s[ref.field]) as object), [ref.week]: value }
    }
    return patch as Partial<State>
  })
}

// ---------- Helpers ----------

async function call(method: string, path: string, body?: string): Promise<Response> {
  const t = token()
  return fetch(path, { method, body, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) } })
}

// One request sequence at a time per tab, so a pull never lands in the middle of a push.
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task)
  queue = run.catch(() => {})
  return run
}

// Across tabs of this browser, so two first-run tabs don't each create an account.
function withLock(name: string, task: () => Promise<void>): Promise<void> {
  return navigator.locks ? navigator.locks.request(name, task) : task()
}

function loadBaseline(): Record<string, Seen> {
  try {
    return JSON.parse(localStorage.getItem(BASELINE_KEY) ?? '{}') as Record<string, Seen>
  } catch {
    return {}
  }
}

function saveBaseline() {
  try {
    localStorage.setItem(BASELINE_KEY, JSON.stringify(baseline))
  } catch {
    // Storage full: the next boot treats every key as unseen and takes the server's copy.
  }
}

// cyrb53: a fast 53-bit string hash; only used to notice that a value changed.
function hash(s: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
