import { Children, useEffect, useRef, useState, type ReactNode } from 'react'
import { attachMouseSwipe } from '../gestures'
import { PageDots } from './Controls'

// Native CSS scroll-snap pager (momentum and rubber-banding come from the browser on touch).
export function SnapPager({ children, label, className = '' }: { children: ReactNode; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const pages = Children.toArray(children)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const el = ref.current!
    const onScroll = () => setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)))
    el.addEventListener('scroll', onScroll, { passive: true })

    const detach = attachMouseSwipe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      detach()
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
