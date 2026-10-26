import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { attachDrag, haptic, rubberband, settleIndex, spring } from '../gestures'
import { BridgeContext, closeOpenRow, type PagerBridge } from './swipeShared'

// Horizontal pager for weeks. Pointer-driven rather than native scroll-snap so it can share
// gestures with swipeable rows inside it: a row claims the swipes it owns (left to reveal
// actions, right to check off) and every other horizontal swipe pages, with velocity-projected
// settling and rubber-banding past the first and last week. Vertical scrolling inside each page
// stays native (touch-action: pan-y).
export function WeekPager({
  count,
  index,
  onIndexChange,
  renderPage,
  nested = false,
  className = '',
}: {
  count: number
  index: number
  onIndexChange: (i: number) => void
  renderPage: (i: number, active: boolean) => ReactNode
  // Inside another pager: only claim swipes that have a page to go to, so a swipe past the
  // last page carries on to the outer pager instead of rubber-banding.
  nested?: boolean
  className?: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const pos = useRef(-index * 402)
  const width = useRef(402)
  const stop = useRef<() => void>(() => {})
  const settling = useRef<number | null>(null)
  const latest = useRef({ index, count, onIndexChange })
  latest.current = { index, count, onIndexChange }
  const [near, setNear] = useState(index)
  const parent = useContext(BridgeContext)
  const parentRef = useRef(parent)
  parentRef.current = parent
  // dir: -1 = finger moving left (next page), 1 = moving right (previous page)
  const canGo = (dir: 1 | -1) => (dir < 0 ? latest.current.index < latest.current.count - 1 : latest.current.index > 0)

  const apply = (x: number) => {
    pos.current = x
    if (track.current) track.current.style.transform = `translate3d(${x}px, 0, 0)`
  }

  useLayoutEffect(() => {
    const el = container.current!
    const measure = () => {
      width.current = el.clientWidth || 402
      stop.current()
      apply(-latest.current.index * width.current)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // External index changes (chip taps, dots) and the end of a flick both glide to the page.
  useEffect(() => {
    setNear(index)
    if (settling.current === index) {
      settling.current = null
      return
    }
    stop.current()
    stop.current = spring(pos.current, -index * width.current, 0, apply, undefined, { stiffness: 300, damping: 34 })
  }, [index])

  const drag = useMemo(
    () => ({
      start() {
        stop.current()
        closeOpenRow()
      },
      move(dx: number) {
        const { index, count } = latest.current
        const W = width.current
        let x = -index * W + dx
        const min = -(count - 1) * W
        if (x > 0) x = rubberband(x, W)
        else if (x < min) x = min + rubberband(x - min, W)
        apply(x)
        const showing = Math.round(-x / W)
        if (showing !== index) setNear(showing)
      },
      end(dx: number, vx: number) {
        const { index, count, onIndexChange } = latest.current
        const W = width.current
        const target = settleIndex(index, dx, W, vx, count)
        stop.current()
        stop.current = spring(pos.current, -target * W, vx, apply, undefined, { stiffness: 300, damping: 34 })
        if (target !== index) {
          if (!nested) haptic()
          settling.current = target
          onIndexChange(target)
        }
      },
    }),
    [],
  )

  const bridge = useMemo<PagerBridge>(
    () => ({
      begin(clientX, dir) {
        if (nested && !canGo(dir)) return parentRef.current?.begin(clientX, dir) ?? null
        drag.start()
        return { move: (x) => drag.move(x - clientX), end: (x, vx) => drag.end(x - clientX, vx) }
      },
    }),
    [],
  )

  useEffect(() => {
    const el = container.current!
    return attachDrag(el, {
      axis: 'x',
      shouldLock: nested ? (dx) => canGo(dx < 0 ? -1 : 1) : undefined,
      onStart: () => drag.start(),
      onMove: ({ dx }) => drag.move(dx),
      onEnd: ({ dx, vx }) => drag.end(dx, vx),
    })
  }, [])

  return (
    <div ref={container} className={`week-pager ${className}`}>
      <div ref={track} className="week-track">
        <BridgeContext.Provider value={bridge}>
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="week-page" aria-hidden={i !== index}>
              {Math.abs(i - index) <= 1 || Math.abs(i - near) <= 1 ? renderPage(i, i === index) : null}
            </div>
          ))}
        </BridgeContext.Provider>
      </div>
    </div>
  )
}
