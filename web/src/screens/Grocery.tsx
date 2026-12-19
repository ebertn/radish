import { useMemo, useState } from 'react'
import type { Aisle, IsoDate, Leftover, ListLine, Store } from '../../../shared/domain'
import { PageDots, Segmented } from '../components/Controls'
import { CartIcon, CheckIcon, ChevronRight, InfoIcon, LeafIcon, ShareIcon, SnowflakeIcon, TruckIcon, JarIcon } from '../components/Icons'
import { toast } from '../components/Toast'
import { WeekPager } from '../components/WeekPager'
import { retryPlan, toggleChecked } from '../data'
import { monthDay, rangeLabel, weekName } from '../dates'
import { money, plural } from '../format'
import { fractionWords } from '../../../shared/quantity'
import { openSheet } from '../nav'
import { useApp } from '../state'
import { shoppingDayText } from './shopping'

export type GrocerySegment = 'list' | 'storing'

// Store walking order: the fresh perimeter first, then the center aisles, then the freezer.
const AISLES: Aisle[] = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery', 'Pantry', 'Oils, sauces & staples', 'Spices', 'Frozen']

export function useStore(): Store | null {
  return useApp((s) => s.stores[s.settings.zip]?.find((st) => st.id === s.settings.storeId) ?? null)
}

const priceIndexText = (index: number) => `${index.toFixed(2).replace(/0$/, '')}×`

/** How a store is priced and how far it is: "Live prices · 0.2 mi". */
export const storeDetail = (st: Store) =>
  `${st.priceSource === 'live' ? 'Live prices' : `Estimated at ${priceIndexText(st.priceIndex)}`} · ${(st.distanceKm * 0.621).toFixed(1)} mi`

// The chain's logo; the store's first letter when it has none or the logo fails to load.
export function StoreLogo({ name, logo }: { name: string; logo: string | null }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="store-logo" aria-hidden="true">
      {logo && !failed ? <img src={logo} alt="" onError={() => setFailed(true)} /> : name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

const weekLabel = (weekStart: IsoDate) => (weekName(weekStart) === rangeLabel(weekStart) ? rangeLabel(weekStart) : `${weekName(weekStart)} · ${rangeLabel(weekStart)}`)

// The week's trip in one place: what's left to buy, where, and when. Each row opens the sheet that changes it.
function TripCard({ weekStart }: { weekStart: IsoDate }) {
  const settings = useApp((s) => s.settings)
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  const checked = useApp((s) => s.checked[weekStart]) ?? []
  const store = useStore()
  const shop = shoppingDayText(settings.shoppingDay, settings.nights, weekStart)
  const left = plan?.list.filter((l) => !checked.includes(l.itemId)) ?? []
  const done = plan ? plan.list.length - left.length : 0
  return (
    <section className="card trip-card">
      <div className="label">{weekLabel(weekStart)}</div>
      <div className="trip-total">
        <div className="total">{plan ? money(left.reduce((n, l) => n + l.price, 0)) : '—'}</div>
        {plan && <div className="trip-count">{!left.length ? 'All set' : done ? `${left.length} of ${plan.list.length} left` : plural(plan.list.length, 'item')}</div>}
      </div>
      {plan && plan.list.length > 0 && (
        <div className="trip-progress" role="progressbar" aria-label="Items checked off" aria-valuemin={0} aria-valuemax={plan.list.length} aria-valuenow={done}>
          <span style={{ width: `${(done / plan.list.length) * 100}%` }} />
        </div>
      )}
      <button type="button" className="trip-row" onClick={() => openSheet('store-picker')}>
        {store ? <StoreLogo name={store.name} logo={store.logo} /> : <span className="store-logo empty" aria-hidden="true" />}
        <span className="trip-row-text">
          {store ? store.name : 'Choose your store'}
          <small>{store ? storeDetail(store) : 'Every week is priced at the store you pick'}</small>
        </span>
        <ChevronRight size={18} className="chev" />
      </button>
      <button type="button" className="trip-row" onClick={() => openSheet('shopping-day', { weekStart })}>
        <span className="trip-icon" aria-hidden="true">
          <CartIcon size={22} />
        </span>
        <span className="trip-row-text">
          Shop {/^(Today|Tomorrow|Yesterday)$/.test(shop.day) ? shop.day.toLowerCase() : shop.day}
          <small>{shop.caption}</small>
        </span>
        <ChevronRight size={18} className="chev" />
      </button>
      <button type="button" className="text-link with-icon trip-pricing" onClick={() => openSheet('pricing', { estimated: plan?.list.some((l) => l.source === 'estimate') ?? true })}>
        <InfoIcon size={16} /> How we price this
      </button>
    </section>
  )
}

export function listText(weekStart: IsoDate, list: ListLine[], storeName: string): string {
  const lines = list.map((l) => `• ${l.name} — ${l.packages}× ${l.packageLabel} (${money(l.price)})${l.need ? `, or just ${l.need.label} from the counter` : ''}`)
  return `Radish grocery list · ${rangeLabel(weekStart)}${storeName ? ` · ${storeName}` : ''}\n${lines.join('\n')}`
}

export function Grocery({
  weeks,
  index,
  onIndex,
  segment,
  onSegment,
}: {
  weeks: IsoDate[]
  index: number
  onIndex: (i: number) => void
  segment: GrocerySegment
  onSegment: (s: GrocerySegment) => void
}) {
  const weekStart = weeks[index]!
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  const store = useStore()

  const share = async () => {
    if (!plan) return
    const text = listText(weekStart, plan.list, store?.name ?? '')
    try {
      if (navigator.share) await navigator.share({ title: 'Grocery list', text })
      else {
        await navigator.clipboard.writeText(text)
        toast('List copied')
      }
    } catch {
      // Share sheet dismissed.
    }
  }

  return (
    <section className="screen grocery">
      <header className="screen-head">
        <div className="grocery-title">
          <h1 className="large-title">Grocery</h1>
          <div className="grocery-tools">
            <div className="grocery-icons">
              <button type="button" aria-label="Order delivery" onClick={() => openSheet('delivery', { weekStart })}>
                <TruckIcon size={28} />
              </button>
              <button type="button" aria-label="Share list" onClick={share}>
                <ShareIcon size={26} />
              </button>
            </div>
          </div>
        </div>
        <Segmented
          className="grocery-seg"
          options={[
            { value: 'list', label: 'Shopping list' },
            { value: 'storing', label: `Storing it (${plan?.leftovers.length ?? 0})` },
          ]}
          value={segment}
          onChange={onSegment}
        />
        <PageDots count={weeks.length} index={index} label="Week" onSelect={onIndex} />
      </header>
      <WeekPager
        count={weeks.length}
        index={index}
        onIndexChange={onIndex}
        renderPage={(i, active) => (
          (active ? segment : 'list') === 'list' ? <ShoppingList weekStart={weeks[i]!} /> : <Storing weekStart={weeks[i]!} />
        )}
      />
    </section>
  )
}

function ShoppingList({ weekStart }: { weekStart: IsoDate }) {
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  const error = useApp((s) => s.planErrors[weekStart])
  const checked = useApp((s) => s.checked[weekStart]) ?? []

  const aisles = useMemo(
    () => (plan ? AISLES.map((aisle) => ({ aisle, lines: plan.list.filter((l) => l.aisle === aisle) })).filter((a) => a.lines.length) : []),
    [plan],
  )

  return (
    <div className="page-scroll">
      <TripCard weekStart={weekStart} />
      {!plan && error && (
        <div className="empty-note">
          <p>We couldn’t price this week. {error}</p>
          <button type="button" className="pill-btn" onClick={() => retryPlan(weekStart)}>
            Try again
          </button>
        </div>
      )}
      {aisles.map(({ aisle, lines }) => (
        <div key={aisle} className="list-group">
          <h2 className="group-label">
            <span>{aisle}</span>
            <span>{money(lines.reduce((n, l) => n + l.price, 0))}</span>
          </h2>
          <section className="card list-card">
            <ul>
              {lines.map((l) => {
                const on = checked.includes(l.itemId)
                return (
                  <li key={l.itemId}>
                    <button
                      type="button"
                      className={`list-row${on ? ' checked' : ''}`}
                      aria-pressed={on}
                      aria-label={on ? `Uncheck ${l.name}` : `Check off ${l.name}`}
                      onClick={() => toggleChecked(weekStart, l.itemId)}
                    >
                      <span className="check-circle">{on && <CheckIcon size={13} />}</span>
                      <div className="row-text">
                        <div className="row-name">{l.name}</div>
                        <div className="row-sub">
                          {l.packages}× {l.packageLabel}
                        </div>
                        {l.need && (
                          <div className="row-sub row-need">
                            Only need {l.need.label} · about {money(l.need.price)}
                          </div>
                        )}
                      </div>
                      <div className="row-price">{money(l.price)}</div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      ))}
      {aisles.length > 0 && <p className="footer-note">Swipe an item right to check it off.</p>}
    </div>
  )
}

const KEEP: Record<Leftover['keeping'], { title: string; how: string; icon: React.ReactNode }> = {
  fridge: { title: 'Fridge', how: 'Wrap it well and keep it cold.', icon: <LeafIcon size={16} /> },
  freezer: { title: 'Freezer', how: 'Seal it in a bag with the air pressed out.', icon: <SnowflakeIcon size={16} /> },
  shelf: { title: 'Pantry shelf', how: 'Close it up and keep it somewhere cool and dry.', icon: <JarIcon size={16} /> },
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function Storing({ weekStart }: { weekStart: IsoDate }) {
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  if (!plan) return <div className="page-scroll" />
  const byKeep = (['fridge', 'freezer', 'shelf'] as const).map((k) => ({ k, items: plan.leftovers.filter((l) => l.keeping === k) })).filter((g) => g.items.length)
  const soonest = [...plan.leftovers].sort((a, b) => a.useBy.localeCompare(b.useBy))[0]
  return (
    <div className="page-scroll">
      <section className="card trip-card">
        <div className="label">{weekLabel(weekStart)}</div>
        <div className="trip-total">
          <div className="total">{plural(plan.leftovers.length, 'leftover')}</div>
        </div>
        <p className="trip-note">
          {soonest ? `What this week’s dinners don’t use up. Use the ${soonest.name.toLowerCase()} first, by ${monthDay(soonest.useBy)}.` : 'Every package gets used up this week.'}
        </p>
      </section>
      {byKeep.map(({ k, items }) => (
        <div key={k} className="list-group">
          <h2 className="group-label">
            <span className="group-title">
              {KEEP[k].icon} {KEEP[k].title}
            </span>
          </h2>
          <p className="group-note">{KEEP[k].how}</p>
          <section className="card list-card">
            <ul>
              {items.map((l) => (
                <li key={l.itemId} className="list-row store-row">
                  <div className="row-text">
                    <div className="row-name">{l.name}</div>
                    <div className="row-sub">
                      {capitalize(fractionWords(l.fraction))} · use by {monthDay(l.useBy)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ))}
    </div>
  )
}
