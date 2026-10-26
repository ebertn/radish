import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { attachMouseSwipe, haptic } from '../gestures'

// Horizontal pager for weeks on native CSS scroll-snap, so a swipe gets the browser's own momentum,
// direction locking against the vertical lists inside, and edge bounce. Nothing inside a page claims
// horizontal swipes: every sideways swipe changes the week.
export function WeekPager({
  count,
  index,
  onIndexChange,
  renderPage,
}: {
  count: number
  index: number
  onIndexChange: (i: number) => void
  renderPage: (i: number, active: boolean) => ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(index)
  const latest = useRef({ index, onIndexChange })
  // The index this pager last reported itself, so its echo doesn't trigger a programmatic scroll mid-swipe.
  const reported = useRef<number | null>(null)
  // Target of a programmatic glide; pages passed on the way aren't reported.
  const gliding = useRef<number | null>(null)
  latest.current = { index, onIndexChange }

  const pageAt = (el: HTMLElement) => Math.round(el.scrollLeft / Math.max(1, el.clientWidth))

  useLayoutEffect(() => {
    const el = ref.current!
    const align = () => (el.scrollLeft = latest.current.index * el.clientWidth)
    align()
    const ro = new ResizeObserver(align)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Chip and dot taps glide to the page; during a swipe the finger is already taking it there.
  useEffect(() => {
    const el = ref.current!
    if (reported.current === index) return
    reported.current = null
    if (Math.abs(el.scrollLeft - index * el.clientWidth) > 1) {
      gliding.current = index
      el.scrollTo({ left: index * el.clientWidth, behavior: 'smooth' })
    }
  }, [index])

  useEffect(() => {
    const el = ref.current!
    // Report the week as soon as the page under the viewport changes, not when the scroll settles:
    // iOS keeps firing momentum scroll events, which delayed the chips and dots by seconds.
    const onScroll = () => {
      const i = Math.max(0, Math.min(el.children.length - 1, pageAt(el)))
      setNear(i)
      if (gliding.current !== null) {
        if (Math.abs(el.scrollLeft - gliding.current * el.clientWidth) < 2) gliding.current = null
        return
      }
      if (i !== latest.current.index) {
        reported.current = i
        haptic()
        latest.current.onIndexChange(i)
      }
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    const detach = attachMouseSwipe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      detach()
    }
  }, [])

  return (
    <div ref={ref} className="week-pager">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="week-page" aria-hidden={i !== index}>
          {Math.abs(i - index) <= 1 || Math.abs(i - near) <= 1 ? renderPage(i, i === index) : null}
        </div>
      ))}
    </div>
  )
}
