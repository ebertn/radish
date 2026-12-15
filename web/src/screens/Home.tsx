import { useEffect, useRef, useState } from 'react'
import type { IsoDate, PlannedDinner, Weekday } from '../../../shared/domain'
import { Logo } from '../components/Logo'
import { DotsIcon, SwapIcon, ThumbDown, ThumbUp, TimerIcon } from '../components/Icons'
import { WeekChips } from '../components/WeekChips'
import { WeekPager } from '../components/WeekPager'
import { canPlan, moveDinner, needsStore, planWeek, retryPlan, useRecipe } from '../data'
import { haptic, swallowNextClick } from '../gestures'
import { DAY_NAMES, weekName } from '../dates'
import { minutes, money } from '../format'
import { openSheet, push, setTab } from '../nav'
import { useApp } from '../state'

export function Home({ weeks, index, onIndex }: { weeks: IsoDate[]; index: number; onIndex: (i: number) => void }) {
  return (
    <section className="screen home">
      <header className="screen-head home-head">
        <Logo />
        <WeekChips weeks={weeks} index={index} onSelect={onIndex} />
      </header>
      <WeekPager count={weeks.length} index={index} onIndexChange={onIndex} renderPage={(i) => <HomeWeek weekStart={weeks[i]!} />} />
    </section>
  )
}

export function dinnersHeading(weekStart: IsoDate): string {
  const name = weekName(weekStart)
  return /week$/.test(name) ? `${name}'s dinners` : `Dinners · ${name}`
}

function HomeWeek({ weekStart }: { weekStart: IsoDate }) {
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  const planning = useApp((s) => s.planning[weekStart] ?? false)
  const error = useApp((s) => s.planErrors[weekStart])
  const ready = useApp(canPlan)
  const zip = useApp((s) => s.settings.zip)
  const noStore = useApp(needsStore)
  const list = useRef<HTMLUListElement>(null)
  // While a dinner is held over another night, every row shows the night it would land on.
  const [preview, setPreview] = useState<{ from: number; to: number } | null>(null)
  const hasList = !!plan?.dinners.length
  useEffect(() => {
    if (!hasList || !list.current) return
    return attachReorder(list.current, {
      onPreview: (from, to) => setPreview({ from, to }),
      onDrop: (from, to) => {
        setPreview(null)
        moveDinner(weekStart, from, to)
      },
    })
  }, [hasList, weekStart])
  const shownDay = (i: number): Weekday => {
    const days = plan!.dinners.map((d) => d.day)
    if (!preview) return days[i]!
    const order = days.map((_, k) => k)
    order.splice(preview.to, 0, ...order.splice(preview.from, 1))
    return days[order.indexOf(i)]!
  }

  return (
    <div className="page-scroll">
      <h2 className="rule-heading">{dinnersHeading(weekStart)}</h2>
      {!ready && !/^\d{5}$/.test(zip) ? (
        <div className="empty-note">
          <p>Add your ZIP so we can price dinners at a store near you.</p>
          <button type="button" className="pill-btn" onClick={() => setTab('plan')}>
            Set up in Plan
          </button>
        </div>
      ) : noStore ? (
        <div className="empty-note">
          <p>Pick the store you shop at most. Every week is priced there until you pick another.</p>
          <button type="button" className="pill-btn" onClick={() => openSheet('store-picker')}>
            Choose your store
          </button>
        </div>
      ) : error && !plan ? (
        <div className="empty-note">
          <p>We couldn’t plan this week. {error}</p>
          <button type="button" className="pill-btn" onClick={() => retryPlan(weekStart)}>
            Try again
          </button>
        </div>
      ) : !plan ? (
        <SkeletonRows />
      ) : plan.dinners.length === 0 ? (
        <div className="empty-note">
          <p>No dinners fit these settings. Try loosening a filter in Plan.</p>
        </div>
      ) : (
        <>
          <ul ref={list} className={`dinner-list${planning ? ' refreshing' : ''}`}>
            {plan.dinners.map((d, i) => (
              <li key={d.recipeId}>
                <DinnerRow weekStart={weekStart} dinner={d} day={shownDay(i)} />
              </li>
            ))}
          </ul>
          {plan.dinners.length > 1 && <p className="footer-note reorder-hint">Press and hold a dinner to move it to another night.</p>}
        </>
      )}
    </div>
  )
}

function SkeletonRows() {
  return (
    <ul className="dinner-list skeleton" aria-label="Planning your week">
      {[0, 1, 2, 3].map((i) => (
        <li key={i}>
          <div className="dinner">
            <div className="dinner-img sk" />
            <div className="dinner-body">
              <div className="sk sk-line" style={{ width: 60 }} />
              <div className="sk sk-line big" />
              <div className="sk sk-line big" style={{ width: '70%' }} />
              <div className="sk sk-line" style={{ width: 90 }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function swapDinner(weekStart: IsoDate, d: PlannedDinner) {
  openSheet('swap', { weekStart, day: d.day })
}

export function removeDinner(weekStart: IsoDate, d: PlannedDinner) {
  void planWeek(weekStart, { kind: 'remove', day: d.day })
}

function DinnerRow({ weekStart, dinner: d, day }: { weekStart: IsoDate; dinner: PlannedDinner; day: Weekday }) {
  const thumbs = useApp((s) => s.thumbs[d.recipeId])
  const planning = useApp((s) => s.planning[weekStart] ?? false)
  const open = () => push({ kind: 'recipe', id: d.recipeId, weekStart, day: d.day })
  // Weeks planned before dinners carried calories read them from the recipe, so they keep their dinners.
  const recipe = useRecipe(d.calories === undefined ? d.recipeId : null)
  const calories = d.calories === undefined ? recipe?.macros?.calories : d.calories
  return (
      <div className="dinner" role="button" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
        <div className={`dinner-img split-${Math.min(2, d.sides?.length ?? 0)}`}>
          {[d.image, ...(d.sides ?? []).slice(0, 2).map((x) => x.image)].map((src, n) => (
            <img key={n} src={src} alt="" loading="lazy" draggable={false} />
          ))}
        </div>
        <div className="dinner-body">
          <div className="dinner-day">{DAY_NAMES[day]}</div>
          <div className="dinner-title">{d.title}</div>
          {d.sides?.length > 0 && <div className="dinner-sides">with {d.sides.map((x) => x.title.toLowerCase()).join(' & ')}</div>}
          <div className="dinner-meta">
            <span className="dinner-price">{money(d.costPerServing)}</span>
            <span className="dinner-time">
              <TimerIcon size={14} />
              {minutes(d.totalMinutes)}
            </span>
            <span className="thumb up">
              <ThumbUp size={15} />
              {thumbs?.up ?? 0}
            </span>
            <span className="thumb down">
              <ThumbDown size={15} />
              {thumbs?.down ?? 0}
            </span>
          </div>
          <div className="dinner-cuisine">{[d.servings ? `Serves ${d.servings}` : '', calories ? `${calories.toLocaleString()} cal` : '', d.cuisine].filter(Boolean).join(' · ') || '\u00a0'}</div>
        </div>
        <button
          type="button"
          className="dots-btn"
          aria-label={`More for ${d.title}`}
          onClick={(e) => {
            e.stopPropagation()
            openSheet('dinner-menu', { weekStart, day: d.day })
          }}
        >
          <DotsIcon width={17} height={6} />
        </button>
        <button
          type="button"
          className="swap-btn"
          disabled={planning}
          onClick={(e) => {
            e.stopPropagation()
            swapDinner(weekStart, d)
          }}
        >
          <SwapIcon size={17} className={planning ? 'spin' : ''} />
          Swap
        </button>
      </div>
  )
}

// Press and hold a row, then drag it up or down: the rows it passes slide over to make room, and the page
// scrolls when the finger nears its top or bottom edge. Moving before the hold ends scrolls or pages instead.
const HOLD_MS = 380
const SLOP = 8
const EDGE = 70

function attachReorder(list: HTMLElement, { onPreview, onDrop }: { onPreview: (from: number, to: number) => void; onDrop: (from: number, to: number) => void }): () => void {
  const scroller = list.closest<HTMLElement>('.page-scroll')!
  let id: number | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let lifted = false
  let startX = 0
  let startY = 0
  let lastY = 0
  let startScroll = 0
  let raf = 0
  let rows: HTMLElement[] = []
  let tops: number[] = [] // row tops and heights in list coordinates, measured at lift
  let heights: number[] = []
  let gap = 0
  let from = -1
  let to = -1

  const pitch = (i: number) => heights[i]! + gap
  const offset = () => lastY - startY + (scroller.scrollTop - startScroll)

  const update = () => {
    const dy = offset()
    rows[from]!.style.transform = `translate3d(0, ${dy}px, 0) scale(1.02)`
    const center = tops[from]! + heights[from]! / 2 + dy
    const next = rows.filter((_, i) => i !== from && tops[i]! + heights[i]! / 2 < center).length
    if (next === to) return
    to = next
    rows.forEach((r, i) => {
      if (i === from) return
      const shift = from < i && i <= to ? -pitch(from) : to <= i && i < from ? pitch(from) : 0
      r.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : ''
    })
    haptic(6)
    onPreview(from, to)
  }

  // Scroll while the finger is near an edge of the visible list (the tab bar covers the bottom).
  const autoscroll = () => {
    const box = scroller.getBoundingClientRect()
    const bar = document.querySelector('.tabbar')?.getBoundingClientRect().top ?? box.bottom
    const top = box.top + EDGE
    const bottom = Math.min(box.bottom, bar) - EDGE
    const speed = lastY < top ? -(top - lastY) / 4 : lastY > bottom ? (lastY - bottom) / 4 : 0
    if (speed) {
      scroller.scrollTop += Math.max(-18, Math.min(18, speed))
      update()
    }
    raf = requestAnimationFrame(autoscroll)
  }

  const lift = (li: HTMLElement) => {
    lifted = true
    rows = [...list.children] as HTMLElement[]
    const base = list.getBoundingClientRect().top
    const rects = rows.map((r) => r.getBoundingClientRect())
    tops = rects.map((r) => r.top - base)
    heights = rects.map((r) => r.height)
    gap = rects.length > 1 ? rects[1]!.top - rects[0]!.bottom : 0
    from = to = rows.indexOf(li)
    startScroll = scroller.scrollTop
    li.classList.add('lifted')
    list.classList.add('reordering')
    try {
      list.setPointerCapture(id!)
    } catch {
      // Pointer already gone.
    }
    haptic(14)
    update()
    raf = requestAnimationFrame(autoscroll)
  }

  const reset = () => {
    cancelAnimationFrame(raf)
    for (const r of rows) {
      r.style.transition = ''
      r.style.transform = ''
      r.classList.remove('lifted')
    }
    list.classList.remove('reordering')
    lifted = false
    rows = []
  }

  // Glide the held row into the slot it was dropped on (or back home), then hand the new order to React.
  const settle = (commit: boolean) => {
    cancelAnimationFrame(raf)
    const target = commit ? to : from
    let y = 0
    if (target > from) for (let i = from + 1; i <= target; i++) y += pitch(i)
    else for (let i = target; i < from; i++) y -= pitch(i)
    const row = rows[from]!
    const [a, b] = [from, target]
    if (!commit) rows.forEach((r, i) => i !== from && (r.style.transform = ''))
    row.style.transition = 'transform 0.18s ease-out'
    row.style.transform = `translate3d(0, ${y}px, 0)`
    setTimeout(() => {
      reset()
      onDrop(a, b)
    }, 180)
  }

  const down = (e: PointerEvent) => {
    if (id !== null || lifted || (e.pointerType === 'mouse' && e.button !== 0)) return
    const target = e.target as Element
    const li = target.closest<HTMLElement>('.dinner-list > li')
    if (!li || li.parentElement !== list || target.closest('button') || list.classList.contains('refreshing')) return
    id = e.pointerId
    startX = e.clientX
    startY = lastY = e.clientY
    timer = setTimeout(() => lift(li), HOLD_MS)
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    if (!lifted) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > SLOP) {
        clearTimeout(timer)
        id = null
      }
      return
    }
    // Keep the week pager's mouse swipe out of it.
    e.stopPropagation()
    lastY = e.clientY
    update()
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    clearTimeout(timer)
    id = null
    if (!lifted) return
    e.stopPropagation()
    swallowNextClick(list)
    settle(true)
  }
  const cancel = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    clearTimeout(timer)
    id = null
    if (lifted) settle(false)
  }
  // Once a row is held, the finger moves the row, not the page.
  const touchmove = (e: TouchEvent) => {
    if (lifted && e.cancelable) e.preventDefault()
  }
  // Android opens a context menu on a long press.
  const contextmenu = (e: Event) => {
    if (id !== null || lifted) e.preventDefault()
  }

  list.addEventListener('pointerdown', down)
  list.addEventListener('pointermove', move)
  list.addEventListener('pointerup', up)
  list.addEventListener('pointercancel', cancel)
  list.addEventListener('lostpointercapture', cancel)
  list.addEventListener('touchmove', touchmove, { passive: false })
  list.addEventListener('contextmenu', contextmenu)
  return () => {
    clearTimeout(timer)
    if (lifted) reset()
    list.removeEventListener('pointerdown', down)
    list.removeEventListener('pointermove', move)
    list.removeEventListener('pointerup', up)
    list.removeEventListener('pointercancel', cancel)
    list.removeEventListener('lostpointercapture', cancel)
    list.removeEventListener('touchmove', touchmove)
    list.removeEventListener('contextmenu', contextmenu)
  }
}
