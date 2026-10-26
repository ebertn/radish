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

  // Chip and dot taps glide to the page; a finished swipe is already there.
  useEffect(() => {
    const el = ref.current!
    if (Math.abs(el.scrollLeft - index * el.clientWidth) > 1) el.scrollTo({ left: index * el.clientWidth, behavior: 'smooth' })
  }, [index])

  useEffect(() => {
    const el = ref.current!
    let timer = 0
    // scrollend isn't everywhere yet; the timer covers browsers without it.
    const settle = () => {
      clearTimeout(timer)
      const i = pageAt(el)
      if (i !== latest.current.index && Math.abs(el.scrollLeft - i * el.clientWidth) < 2) {
        haptic()
        latest.current.onIndexChange(i)
      }
    }
    const onScroll = () => {
      setNear(pageAt(el))
      clearTimeout(timer)
      timer = window.setTimeout(settle, 150)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('scrollend', settle)
    const detach = attachMouseSwipe(el)
    return () => {
      clearTimeout(timer)
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', settle)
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
