import type { IsoDate, PlannedDinner } from '../../../shared/domain'
import { Logo } from '../components/Logo'
import { DotsIcon, SwapIcon, ThumbDown, ThumbUp, TimerIcon } from '../components/Icons'
import { WeekChips } from '../components/WeekChips'
import { WeekPager } from '../components/WeekPager'
import { canPlan, needsStore, planWeek, retryPlan, useRecipe } from '../data'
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
        <ul className={`dinner-list${planning ? ' refreshing' : ''}`}>
          {plan.dinners.map((d) => (
            <li key={d.day}>
              <DinnerRow weekStart={weekStart} dinner={d} />
            </li>
          ))}
        </ul>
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

function DinnerRow({ weekStart, dinner: d }: { weekStart: IsoDate; dinner: PlannedDinner }) {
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
          <div className="dinner-day">{DAY_NAMES[d.day]}</div>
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
          <div className="dinner-cuisine">{[calories ? `${calories.toLocaleString()} cal` : '', d.cuisine].filter(Boolean).join(' · ') || '\u00a0'}</div>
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
