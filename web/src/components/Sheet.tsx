import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { attachDrag, rubberband, spring } from '../gestures'
import { back, useNav } from '../nav'

// Bottom sheet driven by the nav stack: open while an overlay with this id is on it. Drag it down
// (from the grabber, or from the content once it's scrolled to the top) to dismiss.
export function Sheet({ id, title, children, className = '' }: { id: string; title?: ReactNode; children: ReactNode; className?: string }) {
  const open = useNav((n) => n.overlays.some((o) => o.kind === 'sheet' && o.id === id))
  const [mounted, setMounted] = useState(open)
  const panel = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const y = useRef(0)
  const stop = useRef<() => void>(() => {})
  const releaseVelocity = useRef(0)

  if (open && !mounted) setMounted(true)

  const apply = (value: number) => {
    y.current = value
    const el = panel.current
    if (!el) return
    el.style.transform = `translate3d(0, ${value}px, 0)`
    const h = el.offsetHeight || 1
    if (scrim.current) scrim.current.style.opacity = String(Math.max(0, Math.min(1, 1 - value / h)))
  }

  // Animate in on open, out on close (then unmount).
  useLayoutEffect(() => {
    const el = panel.current
    if (!mounted || !el) return
    stop.current()
    const h = el.offsetHeight
    if (open) {
      if (y.current === 0) apply(h)
      stop.current = spring(y.current, 0, 0, apply)
    } else {
      stop.current = spring(y.current, h, releaseVelocity.current, apply, () => {
        releaseVelocity.current = 0
        y.current = 0
        setMounted(false)
      }, { stiffness: 420, damping: 42 })
    }
  }, [open, mounted])

  useEffect(() => {
    const el = panel.current
    if (!mounted || !el) return
    const atTop = () => (body.current?.scrollTop ?? 0) <= 0
    const cleanup = attachDrag(el, {
      axis: 'y',
      shouldLock: (_dx, dy, e) => (e.target as Element).closest('.sheet-grabber, .sheet-head') !== null || (atTop() && dy > 0),
      onStart: () => stop.current(),
      onMove: ({ dy }) => apply(dy > 0 ? dy : rubberband(dy, el.offsetHeight, 0.4)),
      onEnd: ({ dy, vy }) => {
        if (vy > 0.45 || dy > el.offsetHeight * 0.33) {
          releaseVelocity.current = Math.max(vy, 0)
          back()
        } else {
          stop.current = spring(y.current, 0, vy, apply)
        }
      },
    })
    // iOS: keep the content from rubber-banding when the pull should move the sheet instead.
    let startY = 0
    const touchstart = (e: TouchEvent) => (startY = e.touches[0]!.clientY)
    const touchmove = (e: TouchEvent) => {
      if (atTop() && e.touches[0]!.clientY > startY && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchstart', touchstart, { passive: true })
    el.addEventListener('touchmove', touchmove, { passive: false })
    return () => {
      cleanup()
      el.removeEventListener('touchstart', touchstart)
      el.removeEventListener('touchmove', touchmove)
    }
  }, [mounted])

  if (!mounted) return null
  return (
    <div className={`sheet-layer${open ? ' open' : ''}`}>
      <div ref={scrim} className="sheet-scrim" onClick={() => open && back()} />
      <div ref={panel} className={`sheet ${className}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} style={{ transform: 'translate3d(0, 100%, 0)' }}>
        <div className="sheet-grabber" />
        {title && (
          <div className="sheet-head">
            <h2>{title}</h2>
          </div>
        )}
        <div ref={body} className="sheet-body">
          {children}
        </div>
      </div>
    </div>
  )
}
