import { Children, useEffect, useRef, useState, type ReactNode } from 'react'
import { settleIndex } from '../gestures'
import { PageDots } from './Controls'

// Native CSS scroll-snap pager (momentum and rubber-banding come from the browser on touch).
// Mouse and pen drags, which don't scroll natively, are mapped onto scrollLeft and snapped.
export function SnapPager({ children, label, className = '' }: { children: ReactNode; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const pages = Children.toArray(children)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const el = ref.current!
    const onScroll = () => setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)))
    el.addEventListener('scroll', onScroll, { passive: true })

    let id: number | null = null
    let startX = 0
    let startLeft = 0
    let lastX = 0
    let lastT = 0
    let vx = 0
    let dragging = false
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      id = e.pointerId
      startX = lastX = e.clientX
      startLeft = el.scrollLeft
      lastT = e.timeStamp
      dragging = false
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const dx = e.clientX - startX
      if (!dragging && Math.abs(dx) > 6) {
        dragging = true
        el.setPointerCapture(e.pointerId)
        el.style.scrollSnapType = 'none'
      }
      if (!dragging) return
      const dt = Math.max(1, e.timeStamp - lastT)
      vx = 0.8 * ((e.clientX - lastX) / dt) + 0.2 * vx
      lastX = e.clientX
      lastT = e.timeStamp
      el.scrollLeft = startLeft - dx
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = null
      if (!dragging) return
      const w = el.clientWidth
      const current = Math.round(startLeft / w)
      const target = settleIndex(current, startLeft - el.scrollLeft, w, vx, Math.round(el.scrollWidth / w))
      el.scrollTo({ left: target * w, behavior: 'smooth' })
      setTimeout(() => (el.style.scrollSnapType = ''), 400)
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
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [])

  return (
    <div className={`snap-pager ${className}`}>
      <div ref={ref} className="snap-track">
        {pages.map((p, i) => (
          <div key={i} className="snap-page">
            {p}
          </div>
        ))}
      </div>
      <PageDots count={pages.length} index={index} label={label} onSelect={(i) => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: 'smooth' })} />
    </div>
  )
}
