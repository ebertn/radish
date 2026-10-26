import { useEffect, useRef } from 'react'
import { haptic } from '../gestures'
import { setTab, TABS, useNav, type Tab } from '../nav'
import { CalendarIcon, CartIcon, FridgeIcon, HomeIcon, PersonIcon } from './Icons'

const LABELS: Record<Tab, string> = { home: 'Home', kitchen: 'Kitchen', plan: 'Plan', grocery: 'Grocery', you: 'You' }

function TabIcon({ tab, active }: { tab: Tab; active: boolean }) {
  switch (tab) {
    case 'home':
      return <HomeIcon filled={active} size={28} />
    case 'kitchen':
      return <FridgeIcon filled={active} size={28} />
    case 'plan':
      return <CalendarIcon filled={active} size={28} />
    case 'grocery':
      return <CartIcon filled={active} size={28} />
    case 'you':
      return <PersonIcon filled={active} size={28} />
  }
}

// Floating glass tab bar. The highlight slides between tabs, and you can scrub it with a finger
// like the iOS 26 tab bar: press, slide across, release on a tab.
export function TabBar() {
  const tab = useNav((n) => n.tab)
  const bar = useRef<HTMLElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const index = TABS.indexOf(tab)

  useEffect(() => {
    const el = bar.current!
    let id: number | null = null
    let startX = 0
    let scrubbing = false
    const slot = () => (el.clientWidth - 16) / TABS.length
    const at = (clientX: number) => {
      const r = el.getBoundingClientRect()
      return Math.max(0, Math.min(TABS.length - 1, Math.floor((clientX - r.left - 8) / slot())))
    }
    const place = (clientX: number) => {
      const r = el.getBoundingClientRect()
      const s = slot()
      const x = Math.max(0, Math.min((TABS.length - 1) * s, clientX - r.left - 8 - s / 2))
      pill.current!.style.transform = `translateX(${x}px) scale(1.06)`
    }
    const down = (e: PointerEvent) => {
      id = e.pointerId
      startX = e.clientX
      scrubbing = false
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      if (!scrubbing && Math.abs(e.clientX - startX) > 10) {
        scrubbing = true
        el.setPointerCapture(e.pointerId)
        el.classList.add('scrubbing')
      }
      if (scrubbing) place(e.clientX)
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = null
      if (!scrubbing) return
      scrubbing = false
      el.classList.remove('scrubbing')
      pill.current!.style.transform = ''
      const next = TABS[at(e.clientX)]!
      haptic()
      setTab(next)
      // Swallow the click that follows the scrub.
      const stop = (ev: Event) => {
        ev.stopPropagation()
        ev.preventDefault()
      }
      el.addEventListener('click', stop, { capture: true, once: true })
      setTimeout(() => el.removeEventListener('click', stop, { capture: true }), 50)
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [])

  return (
    <nav ref={bar} className="tabbar" style={{ ['--i' as string]: index }} aria-label="Tabs">
      <span ref={pill} className="tabbar-pill" />
      {TABS.map((t) => (
        <button
          key={t}
          type="button"
          className={`tab${t === tab ? ' active' : ''}`}
          aria-current={t === tab ? 'page' : undefined}
          onClick={() => {
            if (t !== tab) haptic()
            setTab(t)
          }}
        >
          <TabIcon tab={t} active={t === tab} />
          <span>{LABELS[t]}</span>
        </button>
      ))}
    </nav>
  )
}
