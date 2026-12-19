import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Decor } from './components/Decor'
import { TabBar } from './components/TabBar'
import { Toast } from './components/Toast'
import { ensureCatalog, ensureStores, useDebouncedSettingsKey, useEnsurePlan, useBackgroundPlans, useReplanPrompt } from './data'
import { defaultWeekIndex, weekStarts } from './dates'
import { attachDrag, spring } from './gestures'
import { back, setTab, setWeek, useNav, type Overlay, type Tab, TABS } from './nav'
import { Grocery, type GrocerySegment } from './screens/Grocery'
import { Home } from './screens/Home'
import { Kitchen } from './screens/Kitchen'
import { Plan } from './screens/Plan'
import { RecipeScreen } from './screens/Recipe'
import { Sheets } from './screens/Sheets'
import { You } from './screens/You'
import { applyAppIcon } from './appIcon'
import { applyTheme, useApp } from './state'

export function App() {
  const tab = useNav((n) => n.tab)
  const navWeek = useNav((n) => n.week)
  const weekStartsOn = useApp((s) => s.weekStartsOn)
  const WEEKS = useMemo(weekStarts, [weekStartsOn])
  const index = navWeek < 0 ? defaultWeekIndex() : navWeek
  const zip = useApp((s) => s.settings.zip)
  const [segment, setSegment] = useState<GrocerySegment>('list')
  // A tapped reminder opens a link like /?tab=grocery&week=2026-12-14&segment=storing: at launch, or as a
  // message from the service worker when the app is already open.
  useEffect(() => {
    const open = (search: string) => {
      const q = new URLSearchParams(search)
      const tab = q.get('tab') as Tab | null
      if (tab && TABS.includes(tab)) setTab(tab)
      const week = WEEKS.indexOf(q.get('week') ?? '')
      if (week >= 0) setWeek(week)
      if (q.get('segment') === 'storing' || q.get('segment') === 'list') setSegment(q.get('segment') as GrocerySegment)
    }
    if (location.search) {
      open(location.search)
      history.replaceState(history.state, '', location.pathname)
    }
    const onMessage = (e: MessageEvent<{ open?: string }>) => {
      if (e.data?.open) open(new URL(e.data.open, location.origin).search)
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
  }, [WEEKS])
  const debouncedKey = useDebouncedSettingsKey()
  const theme = useApp((s) => s.theme)

  useLayoutEffect(() => applyTheme(theme), [theme])
  const appIcon = useApp((s) => s.appIcon)
  useLayoutEffect(() => applyAppIcon(appIcon), [appIcon])

  useEffect(ensureCatalog, [])
  useEffect(() => ensureStores(zip), [zip])
  useEnsurePlan(WEEKS[index]!, debouncedKey)
  useBackgroundPlans(WEEKS, debouncedKey)
  useReplanPrompt(WEEKS, debouncedKey)

  const onIndex = (i: number) => setWeek(i)

  return (
    <>
      <Decor />
      <div className="app-base">
        <main className="app-main">
          {tab === 'home' && <Home weeks={WEEKS} index={index} onIndex={onIndex} />}
          {tab === 'kitchen' && <Kitchen />}
          {tab === 'plan' && <Plan weeks={WEEKS} index={index} onIndex={onIndex} />}
          {tab === 'grocery' && <Grocery weeks={WEEKS} index={index} onIndex={onIndex} segment={segment} onSegment={setSegment} />}
          {tab === 'you' && <You />}
        </main>
        <TabBar />
        <div className="base-dim" />
      </div>
      <RecipeStack />
      <Sheets />
      <Toast />
    </>
  )
}

// ---------- Recipe pages: push from the right, iOS edge swipe to go back ----------

const keys = new WeakMap<Overlay, number>()
let nextKey = 1
const keyOf = (o: Overlay) => {
  if (!keys.has(o)) keys.set(o, nextKey++)
  return keys.get(o)!
}

type RecipeOverlay = Extract<Overlay, { kind: 'recipe' }>

function RecipeStack() {
  const overlays = useNav((n) => n.overlays)
  const live = useMemo(() => overlays.filter((o): o is RecipeOverlay => o.kind === 'recipe'), [overlays])
  const [closing, setClosing] = useState<RecipeOverlay[]>([])
  const prev = useRef<RecipeOverlay[]>([])

  useLayoutEffect(() => {
    const gone = prev.current.filter((o) => !live.includes(o))
    if (gone.length) setClosing((c) => [...c, ...gone])
    prev.current = live
  }, [live])

  const shown = [...live, ...closing.filter((c) => !live.includes(c))]
  return (
    <>
      {shown.map((o, depth) => (
        <RecipeLayer key={keyOf(o)} overlay={o} depth={depth} closing={!live.includes(o)} onGone={() => setClosing((c) => c.filter((x) => x !== o))} />
      ))}
    </>
  )
}

const EDGE = 24

function scrollsBackAt(target: Element, root: Element): boolean {
  for (let n: Element | null = target; n && n !== root; n = n.parentElement) {
    if (n.matches('input, textarea, .slider')) return true
    if (n.scrollWidth > n.clientWidth && n.scrollLeft > 0 && getComputedStyle(n).overflowX !== 'hidden') return true
  }
  return false
}

function RecipeLayer({ overlay, depth, closing, onGone }: { overlay: RecipeOverlay; depth: number; closing: boolean; onGone: () => void }) {
  const layer = useRef<HTMLDivElement>(null)
  const x = useRef(window.innerWidth)
  const velocity = useRef(0)
  const stop = useRef<() => void>(() => {})

  // The screen underneath slides a third of the way and dims, like a UINavigationController.
  const under = () => (depth === 0 ? document.querySelector<HTMLElement>('.app-base') : document.querySelector<HTMLElement>(`.recipe-layer[data-depth="${depth - 1}"]`))
  const apply = (v: number) => {
    x.current = v
    const el = layer.current
    if (!el) return
    const w = el.offsetWidth || window.innerWidth
    el.style.transform = `translate3d(${v}px, 0, 0)`
    el.style.setProperty('--shadow', String(1 - v / w))
    const u = under()
    if (u) {
      const p = Math.min(1, Math.max(0, v / w))
      u.style.transform = p >= 1 ? '' : `translate3d(${-0.3 * w * (1 - p)}px, 0, 0)`
      u.style.setProperty('--dim', String(0.14 * (1 - p)))
    }
  }

  useLayoutEffect(() => {
    stop.current()
    const w = layer.current!.offsetWidth
    if (!closing) {
      apply(x.current)
      stop.current = spring(x.current, 0, 0, apply, undefined, { stiffness: 320, damping: 36 })
    } else {
      stop.current = spring(x.current, w, Math.max(velocity.current, 0), apply, () => {
        apply(w)
        onGone()
      }, { stiffness: 320, damping: 34 })
    }
    return () => stop.current()
  }, [closing])

  useEffect(() => {
    const el = layer.current!
    return attachDrag(el, {
      axis: 'x',
      // Anywhere on the page, like a full-width back swipe. From the edge it always works; elsewhere a
      // sideways scroller that can still move back (the stats pager on page 2) keeps the swipe.
      accept: (e) => e.clientX - el.getBoundingClientRect().left <= EDGE || !scrollsBackAt(e.target as Element, el),
      shouldLock: (dx) => dx > 0,
      onStart: () => stop.current(),
      onMove: ({ dx }) => apply(Math.max(0, dx)),
      onEnd: ({ vx }) => {
        const w = el.offsetWidth
        if (x.current + vx * 200 > w / 2 && vx > -0.1) {
          velocity.current = vx
          back()
        } else {
          stop.current = spring(x.current, 0, vx, apply, undefined, { stiffness: 320, damping: 36 })
        }
      },
    })
  }, [])

  return (
    <div ref={layer} className="recipe-layer" data-depth={depth} style={{ transform: 'translate3d(100%, 0, 0)' }} aria-hidden={closing}>
      <RecipeScreen id={overlay.id} weekStart={overlay.weekStart} day={overlay.day} />
      <div className="base-dim" />
    </div>
  )
}
