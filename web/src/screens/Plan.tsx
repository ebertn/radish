import { useLayoutEffect, useRef } from 'react'
import type { Allergen, Avoidable, Diet, DinnerTime, EatingStyle, Equipment, HealthLevel, IsoDate, Store, Weekday } from '../../../shared/domain'
import { HEALTH } from '../../../shared/health'
import { Chip, Segmented, Slider, Stepper, Toggle } from '../components/Controls'
import { SearchIcon, ShuffleIcon, UpDownIcon } from '../components/Icons'
import { WeekChips } from '../components/WeekChips'
import { WeekPager } from '../components/WeekPager'
import { ensureStores } from '../data'
import { DAY_LETTERS, rangeLabel, weekName } from '../dates'
import { money, plural, wholeMoney } from '../format'
import { openSheet } from '../nav'
import { toggleIn, updateSettings, useApp } from '../state'
import { shoppingDayText } from './shopping'

export const EQUIPMENT: { value: Equipment; label: string }[] = [
  { value: 'oven', label: 'Oven' },
  { value: 'slowCooker', label: 'Slow cooker' },
  { value: 'airFryer', label: 'Air fryer' },
]
const STYLES: { value: EatingStyle; label: string }[] = [
  { value: 'paleo', label: 'Paleo' },
  { value: 'keto', label: 'Keto' },
  { value: 'highProtein', label: 'High protein' },
  { value: 'lowerCarb', label: 'Lower carb' },
  { value: 'mediterranean', label: 'Mediterranean' },
]
const ALLERGIES: { value: Allergen; label: string }[] = [
  { value: 'dairy', label: 'Dairy' },
  { value: 'eggs', label: 'Eggs' },
  { value: 'gluten', label: 'Gluten' },
  { value: 'peanuts', label: 'Peanuts' },
  { value: 'treeNuts', label: 'Tree nuts' },
  { value: 'soy', label: 'Soy' },
  { value: 'sesame', label: 'Sesame' },
  { value: 'shellfish', label: 'Shellfish' },
  { value: 'fish', label: 'Fish' },
]
const WONT_EAT: { value: Avoidable; label: string }[] = [
  { value: 'pork', label: 'Pork' },
  { value: 'beef', label: 'Beef' },
  { value: 'mushrooms', label: 'Mushrooms' },
  { value: 'seafood', label: 'Seafood' },
  { value: 'olives', label: 'Olives' },
  { value: 'spicy', label: 'Spicy food' },
  { value: 'tofu', label: 'Tofu' },
  { value: 'eggplant', label: 'Eggplant' },
  { value: 'coconut', label: 'Coconut' },
  { value: 'cilantro', label: 'Cilantro' },
  { value: 'fetaGoat', label: 'Feta & goat cheese' },
]
const TIMES: { value: DinnerTime; label: string }[] = [
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
  { value: 'any', label: 'Any' },
]
const DIETS: { value: Diet; label: string }[] = [
  { value: 'anything', label: 'Anything' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
]

const HEALTH_OPTIONS: { value: HealthLevel; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'heart', label: 'Heart' },
  { value: 'dense', label: 'Dense' },
]

const nightsText = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} nights`)

// Read off the same table the planner uses, so the card can't promise something the plan doesn't do.
function healthRules(level: HealthLevel): string {
  const { label, dinner: d, week: w } = HEALTH[level]
  if (!d || !w) return 'No nutrition rules: any dinner NYT readers rate 4★ or higher.'
  const dinner = [
    `under ${d.maxSodium.toLocaleString()} mg sodium`,
    `under ${Math.round(d.maxSatFatShare * 100)}% of calories from saturated fat`,
    d.minCalories ? `${d.minCalories}–${d.maxCalories} calories` : `under ${d.maxCalories.toLocaleString()} calories`,
    ...(d.minFiber ? [`at least ${d.minFiber} g fiber`] : []),
  ]
  const week = [
    ...(w.minFish ? [`fish ${nightsText(w.minFish)}`] : []),
    ...(w.minLegume ? [`beans or lentils ${nightsText(w.minLegume)}`] : []),
    `red meat at most ${nightsText(w.maxRed)}`,
    w.maxProcessed ? `bacon, sausage or ham at most ${nightsText(w.maxProcessed)}` : 'no bacon, sausage or ham',
  ]
  return `${label}. Each dinner ${dinner.join(', ')}. Each week ${week.join(', ')}.`
}

export const BUDGET_MIN = 2000
export const BUDGET_MAX = 10500

export const priceIndexText = (index: number) => `${index.toFixed(2).replace(/0$/, '')}×`

export function storeLabel(store: Pick<Store, 'name' | 'priceSource' | 'priceIndex'>) {
  return store.priceSource === 'estimate' ? `${store.name} (${priceIndexText(store.priceIndex)})` : store.name
}

export function Plan({ weeks, index, onIndex }: { weeks: IsoDate[]; index: number; onIndex: (i: number) => void }) {
  const scrollTop = useRef(0)
  return (
    <section className="screen plan">
      <header className="screen-head">
        <h1 className="large-title">Plan</h1>
        <WeekChips weeks={weeks} index={index} onSelect={onIndex} />
      </header>
      <WeekPager count={weeks.length} index={index} onIndexChange={onIndex} renderPage={(i) => <PlanPage weekStart={weeks[i]!} scrollTop={scrollTop} />} />
    </section>
  )
}

// Settings are the same every week; only the top card changes. All mounted pages share one scroll
// position so swiping to another week keeps you where you were.
function PlanPage({ weekStart, scrollTop }: { weekStart: IsoDate; scrollTop: { current: number } }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.scrollTop = scrollTop.current
    const sync = () => {
      if (el.closest('.week-page')?.getAttribute('aria-hidden') === 'true') return
      scrollTop.current = el.scrollTop
      for (const other of el.closest('.week-pager')?.querySelectorAll<HTMLElement>('.page-scroll') ?? []) {
        if (other !== el) other.scrollTop = el.scrollTop
      }
    }
    el.addEventListener('scroll', sync, { passive: true })
    return () => el.removeEventListener('scroll', sync)
  }, [])
  return (
    <div ref={ref} className="page-scroll plan-scroll">
      <PlanBody weekStart={weekStart} />
    </div>
  )
}

function PlanBody({ weekStart }: { weekStart: IsoDate }) {
  const s = useApp((st) => st.settings)
  const record = useApp((st) => st.plans[weekStart])
  const planning = useApp((st) => st.planning[weekStart] ?? false)
  const stores = useApp((st) => st.stores[s.zip])
  const store = stores?.find((x) => x.id === s.storeId)
  const nights = s.nights.length
  const dinners = record?.plan.dinners.length ?? 0
  const meatlessMax = s.diet === 'anything' || s.diet === 'pescatarian' ? nights : 0

  const timeCaption = s.maxMinutes === 'any' ? 'Dinners of any length can go in your week.' : `Every dinner is ready in ${s.maxMinutes === 60 ? 'an hour' : `${s.maxMinutes} minutes`} or less.`
  const shop = shoppingDayText(s.shoppingDay, s.nights, weekStart)

  return (
    <div className="cards">
      <section className="card week-card">
        <div className="card-top">
          <span className="label">{weekName(weekStart) === rangeLabel(weekStart) ? rangeLabel(weekStart) : weekName(weekStart)}</span>
          <span className="week-total">{record ? money(record.plan.total) : planning ? '…' : ''}</span>
        </div>
        <div className="week-count">{record ? `${plural(dinners, 'dinner')} planned` : 'Planning…'}</div>
        <button type="button" className="outline-btn" disabled={!record} onClick={() => openSheet('new-week', { weekStart })}>
          <ShuffleIcon size={18} /> Want a completely new week?
        </button>
      </section>

      <section className="card">
        <div className="label">Cooking for</div>
        <div className="stepper-row">
          <Stepper value={s.people} min={1} max={12} label="people" onChange={(people) => updateSettings({ people })}>
            <span className="stepper-value big">{s.people}</span>
          </Stepper>
          <span className="stepper-unit">{s.people === 1 ? 'person' : 'people'}</span>
        </div>
        <div className="toggle-row">
          <span>Show kid friendly dinners</span>
          <Toggle label="Show kid friendly dinners" on={s.kidFriendly} onChange={(kidFriendly) => updateSettings({ kidFriendly })} />
        </div>
      </section>

      <section className="card">
        <div className="label">Nights you're cooking</div>
        <div className="days">
          {DAY_LETTERS.map((l, d) => (
            <button
              key={d}
              type="button"
              className={`day${s.nights.includes(d as Weekday) ? ' selected' : ''}`}
              aria-pressed={s.nights.includes(d as Weekday)}
              aria-label={['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][d]}
              onClick={() => {
                const next = toggleIn(s.nights, d as Weekday).sort() as Weekday[]
                if (next.length) updateSettings({ nights: next, meatlessNights: Math.min(s.meatlessNights, next.length) })
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <p className="caption">{plural(nights, 'dinner')} a week</p>
      </section>

      <section className="card">
        <div className="label">Time for dinner</div>
        <div className="time-chips">
          {TIMES.map((t) => (
            <Chip key={t.value} className="box" selected={s.maxMinutes === t.value} onClick={() => updateSettings({ maxMinutes: t.value })}>
              {t.label}
            </Chip>
          ))}
        </div>
        <p className="caption">{timeCaption}</p>
      </section>

      <section className="card">
        <div className="label">Shopping day</div>
        <div className="shop-row">
          <div>
            <div className="shop-day">{shop.day}</div>
            <p className="caption tight">{shop.caption}</p>
          </div>
          <button type="button" className="pill-btn" onClick={() => openSheet('shopping-day', { weekStart })}>
            Change
          </button>
        </div>
      </section>

      <section className="card">
        <div className="label">Grocery budget</div>
        <div className="budget">{wholeMoney(s.budget)}</div>
        <Slider label="Grocery budget" value={s.budget} min={BUDGET_MIN} max={BUDGET_MAX} step={500} onChange={(budget) => budget !== s.budget && updateSettings({ budget })} />
        <div className="toggle-row strong">
          <span>Just build the cheapest week</span>
          <Toggle label="Just build the cheapest week" on={s.cheapestWeek} onChange={(cheapestWeek) => updateSettings({ cheapestWeek })} />
        </div>
        <p className="caption">The whole checkout — food and pantry. Tick off what you already own in Kitchen and it comes off the bill.</p>
      </section>

      <section className="card">
        <div className="label">Diet</div>
        <Segmented options={DIETS} value={s.diet} onChange={(diet) => updateSettings({ diet, meatlessNights: diet === 'anything' || diet === 'pescatarian' ? s.meatlessNights : 0 })} />
        {meatlessMax > 0 && (
          <div className="stepper-row">
            <Stepper value={s.meatlessNights} min={0} max={meatlessMax} label="meatless nights" onChange={(meatlessNights) => updateSettings({ meatlessNights })}>
              <span className="stepper-value">{s.meatlessNights} meatless</span>
            </Stepper>
          </div>
        )}
        <p className="caption">Meatless nights are usually the cheapest of the week, so this doubles as a budget lever.</p>
      </section>

      <section className="card">
        <div className="label">Health</div>
        <Segmented options={HEALTH_OPTIONS} value={s.health} onChange={(health) => updateSettings({ health })} />
        <p className="caption">{healthRules(s.health)}</p>
        {s.health !== 'any' && <p className="caption">From NYT's nutrition per serving, with AHA, Dietary Guidelines and WCRF advice scaled to one dinner. Leans toward fiber and vegetables too.</p>}
      </section>

      <section className="card">
        <div className="label">What you can cook with</div>
        <div className="chips">
          {EQUIPMENT.map((e) => (
            <Chip key={e.value} selected={s.equipment.includes(e.value)} onClick={() => updateSettings({ equipment: toggleIn(s.equipment, e.value) })}>
              {e.label}
            </Chip>
          ))}
        </div>
        <p className="caption">A stove is assumed. Anything you don't have is filtered out entirely — you'll never be handed a dinner you can't make.</p>
      </section>

      <section className="card">
        <div className="label">Eating style</div>
        <div className="chips">
          {STYLES.map((e) => (
            <Chip key={e.value} selected={s.styles.includes(e.value)} onClick={() => updateSettings({ styles: toggleIn(s.styles, e.value) })}>
              {e.label}
            </Chip>
          ))}
        </div>
        <p className="caption">Optional. Narrows every week to dinners that match.</p>
      </section>

      <section className="card">
        <div className="label">Allergies &amp; things to avoid</div>
        <div className="chips">
          {ALLERGIES.map((e) => (
            <Chip key={e.value} selected={s.allergies.includes(e.value)} onClick={() => updateSettings({ allergies: toggleIn(s.allergies, e.value) })}>
              {e.label}
            </Chip>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="label">Won't eat</div>
        <div className="chips">
          {WONT_EAT.map((e) => (
            <Chip key={e.value} selected={s.wontEat.includes(e.value)} onClick={() => updateSettings({ wontEat: toggleIn(s.wontEat, e.value) })}>
              {e.label}
            </Chip>
          ))}
          {s.customAvoid.map((c) => (
            <Chip key={c} selected onClick={() => updateSettings({ customAvoid: s.customAvoid.filter((x) => x !== c) })}>
              {c}
            </Chip>
          ))}
        </div>
        <Chip className="search-chip" onClick={() => openSheet('leave-out')}>
          <SearchIcon size={17} /> Leave out something else
        </Chip>
      </section>

      <section className="card">
        <div className="label">Where you shop</div>
        <label className="zip-row">
          <span>ZIP</span>
          <input
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            value={s.zip}
            onChange={(e) => {
              const zip = e.target.value.replace(/\D/g, '').slice(0, 5)
              updateSettings({ zip, storeId: zip === s.zip ? s.storeId : null })
              ensureStores(zip)
            }}
          />
        </label>
        <button type="button" className="store-btn" disabled={!stores?.length} onClick={() => openSheet('store-picker')}>
          {store ? storeLabel(store) : stores ? (stores.length ? 'Pick a store' : 'No stores found nearby') : /^\d{5}$/.test(s.zip) ? 'Finding stores…' : 'Enter your ZIP'}
          <UpDownIcon size={16} />
        </button>
        <button type="button" className="text-link" onClick={() => openSheet('missing-store')}>
          Don't see your store?
        </button>
      </section>

      <p className="footer-note">These settings apply to every week.</p>
    </div>
  )
}
