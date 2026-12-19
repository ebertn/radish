// Web Push over WebCrypto, so it runs in the Worker and in Node: payload encryption (RFC 8291, aes128gcm)
// and VAPID sign-in to the push service (RFC 8292). Also stores each device's subscription.
import { first, type Sql } from './db.ts'

export interface Subscription {
  endpoint: string
  p256dh: string // the device's ECDH public key, base64url
  auth: string // the device's 16-byte auth secret, base64url
}

export interface Vapid {
  publicKey: string // uncompressed P-256 point, base64url: what browsers subscribe with
  privateJwk: JsonWebKey
  subject: string // mailto: or https: contact the push service can reach
}

const enc = new TextEncoder()
// Bytes WebCrypto and fetch accept: backed by a plain ArrayBuffer.
type Bytes = Uint8Array<ArrayBuffer>

export const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))

const concat = (...parts: Bytes[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

/**
 * The aes128gcm body for one push message. `sender` and `salt` are fresh per message; tests pass fixed
 * ones to check against the RFC's worked example.
 */
export async function encryptPayload(
  sub: Pick<Subscription, 'p256dh' | 'auth'>,
  plaintext: Bytes,
  sender?: { publicKey: Bytes; privateKey: CryptoKey },
  salt = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Bytes> {
  if (!sender) {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
    sender = { publicKey: new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer), privateKey: pair.privateKey }
  }
  const uaPublic = unb64u(sub.p256dh)
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, sender.privateKey, 256))
  const ikm = await hkdf(unb64u(sub.auth), ecdh, concat(enc.encode('WebPush: info\0'), uaPublic, sender.publicKey), 32)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  // One record, ended by the 0x02 delimiter.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plaintext, new Uint8Array([2]))))
  const header = new Uint8Array(21)
  header.set(salt)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = sender.publicKey.length
  return concat(header, sender.publicKey, sealed)
}

/** The Authorization header that signs a request to `endpoint`'s push service in as this app. */
export async function vapidAuth(endpoint: string, vapid: Vapid, now = Date.now()): Promise<string> {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject })))
  const key = await crypto.subtle.importKey('jwk', vapid.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  // WebCrypto's ECDSA signature is already JWS's raw r || s.
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`)))
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${vapid.publicKey}`
}

export interface Notice {
  title: string
  body: string
  url: string // where tapping it opens the app
}

/** 'gone' when the push service says the subscription no longer exists. */
export async function sendPush(sub: Subscription, notice: Notice, vapid: Vapid): Promise<'sent' | 'gone'> {
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidAuth(sub.endpoint, vapid),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(12 * 3600),
      urgency: 'normal',
    },
    body: await encryptPayload(sub, enc.encode(JSON.stringify(notice))),
  })
  if (res.status === 404 || res.status === 410) return 'gone'
  if (!res.ok) throw new Error(`Push service answered ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return 'sent'
}

/** The app's VAPID keys from VAPID_PRIVATE_KEY (a P-256 JWK with x, y and d), or null when push isn't set up. */
export function vapidFromEnv(env: Record<string, string | undefined>): Vapid | null {
  if (!env.VAPID_PRIVATE_KEY) return null
  const jwk = JSON.parse(env.VAPID_PRIVATE_KEY) as JsonWebKey
  const publicKey = b64u(concat(new Uint8Array([4]), unb64u(jwk.x!), unb64u(jwk.y!)))
  return { publicKey, privateJwk: jwk, subject: env.VAPID_SUBJECT ?? 'mailto:hello@tapcook.app' }
}

// ---------- Subscriptions ----------

// The push services browsers subscribe through. The server posts to a subscription's endpoint, so it only
// accepts these hosts.
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    return url.protocol === 'https:' && PUSH_HOSTS.test(url.hostname)
  } catch {
    return false
  }
}

export interface DeviceSub extends Subscription {
  accountId: string
  tz: string // IANA time zone, so reminders arrive in the device's evening
  lastWeek: string | null // the week its last freezer reminder was for
}

export interface PushSubs {
  save(accountId: string, sub: Subscription, tz: string): Promise<void>
  remove(accountId: string, endpoint: string): Promise<void>
  get(accountId: string, endpoint: string): Promise<DeviceSub | undefined>
  all(): Promise<DeviceSub[]>
  markSent(endpoint: string, week: string): Promise<void>
  drop(endpoint: string): Promise<void>
}

type Row = { endpoint: string; account_id: string; p256dh: string; auth: string; tz: string; last_week: string | null }
const fromRow = (r: Row): DeviceSub => ({ endpoint: r.endpoint, accountId: r.account_id, p256dh: r.p256dh, auth: r.auth, tz: r.tz, lastWeek: r.last_week })

export function pushSubsIn(sql: Sql): PushSubs {
  return {
    async save(accountId, sub, tz) {
      await sql.run(
        `INSERT INTO push_subs (endpoint, account_id, p256dh, auth, tz, created_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE SET account_id = excluded.account_id, p256dh = excluded.p256dh, auth = excluded.auth, tz = excluded.tz`,
        sub.endpoint,
        accountId,
        sub.p256dh,
        sub.auth,
        tz,
        Date.now(),
      )
    },
    async remove(accountId, endpoint) {
      await sql.run('DELETE FROM push_subs WHERE endpoint = ? AND account_id = ?', endpoint, accountId)
    },
    async get(accountId, endpoint) {
      const row = await first<Row>(sql, 'SELECT * FROM push_subs WHERE endpoint = ? AND account_id = ?', endpoint, accountId)
      return row && fromRow(row)
    },
    all: async () => (await sql.all<Row>('SELECT * FROM push_subs')).map(fromRow),
    async markSent(endpoint, week) {
      await sql.run('UPDATE push_subs SET last_week = ? WHERE endpoint = ?', week, endpoint)
    },
    async drop(endpoint) {
      await sql.run('DELETE FROM push_subs WHERE endpoint = ?', endpoint)
    },
  }
}
