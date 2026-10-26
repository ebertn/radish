import { useMemo } from 'react'
import type { Aisle, IsoDate, Leftover, ListLine, Store } from '../../../shared/domain'
import { PageDots, Segmented } from '../components/Controls'
import { CartIcon, CheckIcon, InfoIcon, LeafIcon, PencilIcon, ShareIcon, SnowflakeIcon, TruckIcon, JarIcon } from '../components/Icons'
import { CheckRow } from '../components/SwipeRow'
import { toast } from '../components/Toast'
import { WeekPager } from '../components/WeekPager'
import { retryPlan, toggleChecked } from '../data'
import { monthDay, rangeLabel, weekName } from '../dates'
import { fractionWords, money, plural } from '../format'
import { openSheet } from '../nav'
import { useApp } from '../state'
import { shoppingDayText } from './shopping'

export type GrocerySegment = 'list' | 'storing'

const GROUPS: { title: string; aisles: Aisle[] }[] = [
  { title: 'Fresh', aisles: ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery'] },
  { title: 'Pantry', aisles: ['Pantry', 'Oils, sauces & staples', 'Spices'] },
  { title: 'Frozen', aisles: ['Frozen'] },
]

export function useStore(): Store | null {
  return useApp((s) => s.stores[s.settings.zip]?.find((st) => st.id === s.settings.storeId) ?? null)
}

export function listText(weekStart: IsoDate, list: ListLine[], storeName: string): string {
  const lines = list.map((l) => `• ${l.name} — ${l.packages}× ${l.packageLabel} (${money(l.price)})`)
  return `TapCook grocery list · ${rangeLabel(weekStart)}${storeName ? ` · ${storeName}` : ''}\n${lines.join('\n')}`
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
  onIndex: (i: number, how?: 'swipe') => void
  segment: GrocerySegment
  onSegment: (s: GrocerySegment) => void
}) {
  const weekStart = weeks[index]!
  const settings = useApp((s) => s.settings)
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  const store = useStore()
  const shop = shoppingDayText(settings.shoppingDay, settings.nights, weekStart)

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
            <button type="button" className="delivery-link" onClick={() => openSheet('delivery', { weekStart })}>
              Instacart · DoorDash ↑
            </button>
          </div>
        </div>
        <div className="grocery-sub">
          <span>
            {weekName(weekStart) === rangeLabel(weekStart) ? rangeLabel(weekStart) : `${weekName(weekStart)} · ${rangeLabel(weekStart)}`}
          </span>
          <span className="sep">•</span>
          <button type="button" className="shop-link" onClick={() => openSheet('shopping-day', { weekStart })}>
            <CartIcon size={20} /> Shop {/^(Today|Tomorrow|Yesterday)$/.test(shop.day) ? shop.day.toLowerCase() : shop.day} <PencilIcon size={15} />
          </button>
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
        onIndexChange={(i) => onIndex(i, 'swipe')}
        renderPage={(i, active) => (
          <WeekLists weekStart={weeks[i]!} segment={active ? segment : i > index ? 'list' : 'storing'} onSegment={active ? onSegment : () => {}} />
        )}
      />
    </section>
  )
}

function WeekLists({ weekStart, segment, onSegment }: { weekStart: IsoDate; segment: GrocerySegment; onSegment: (s: GrocerySegment) => void }) {
  return (
    <WeekPager
      nested
      count={2}
      index={segment === 'list' ? 0 : 1}
      onIndexChange={(i) => onSegment(i === 0 ? 'list' : 'storing')}
      renderPage={(i) => (i === 0 ? <ShoppingList weekStart={weekStart} /> : <Storing weekStart={weekStart} />)}
    />
  )
}

function ShoppingList({ weekStart }: { weekStart: IsoDate }) {
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  const error = useApp((s) => s.planErrors[weekStart])
  const checked = useApp((s) => s.checked[weekStart]) ?? []
  const store = useStore()

  const groups = useMemo(() => {
    if (!plan) return []
    return GROUPS.map((g) => ({
      title: g.title,
      aisles: g.aisles.map((a) => ({ aisle: a, lines: plan.list.filter((l) => l.aisle === a) })).filter((a) => a.lines.length),
    })).filter((g) => g.aisles.length)
  }, [plan])

  if (!plan) {
    return (
      <div className="page-scroll">
        {error ? (
          <div className="empty-note">
            <p>We couldn’t price this week. {error}</p>
            <button type="button" className="pill-btn" onClick={() => retryPlan(weekStart)}>
              Try again
            </button>
          </div>
        ) : (
          <div className="card total-card sk-card" />
        )}
      </div>
    )
  }

  const left = plan.list.filter((l) => !checked.includes(l.itemId))
  const leftTotal = left.reduce((n, l) => n + l.price, 0)
  const estimated = plan.list.some((l) => l.source === 'estimate')

  return (
    <div className="page-scroll">
      <section className="card total-card">
        <div>
          <div className="label">{rangeLabel(weekStart)}</div>
          <div className="total">{money(leftTotal)}</div>
          <div className="total-sub">
            {left.length ? `${plural(left.length, 'item')} left` : 'All set'}
            {store ? ` · ${store.name}` : ''}
          </div>
          <button type="button" className="text-link with-icon" onClick={() => openSheet('pricing', { estimated })}>
            <InfoIcon size={16} /> How we price this
          </button>
        </div>
        <StoreTile store={store} />
      </section>

      {groups.map((g) => (
        <div key={g.title} className="list-group">
          <h2 className="group-label">{g.title}</h2>
          {g.aisles.map(({ aisle, lines }) => (
            <section key={aisle} className="card list-card">
              <h3 className="label">{aisle}</h3>
              <ul>
                {lines.map((l) => {
                  const on = checked.includes(l.itemId)
                  return (
                    <li key={l.itemId}>
                      <CheckRow checked={on} onToggle={() => toggleChecked(weekStart, l.itemId)}>
                        <div className={`list-row${on ? ' checked' : ''}`}>
                          <button type="button" className="check-circle" aria-label={on ? `Uncheck ${l.name}` : `Check off ${l.name}`} aria-pressed={on} onClick={() => toggleChecked(weekStart, l.itemId)}>
                            {on && <CheckIcon size={13} />}
                          </button>
                          <div className="row-text">
                            <div className="row-name">{l.name}</div>
                            <div className="row-sub">
                              {l.packages}× {l.packageLabel}
                            </div>
                          </div>
                          <div className="row-price">{money(l.price)}</div>
                        </div>
                      </CheckRow>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      ))}
      <p className="footer-note">Swipe an item right to check it off.</p>
    </div>
  )
}

const KEEP: Record<Leftover['keeping'], { title: string; verb: string; icon: React.ReactNode }> = {
  fridge: { title: 'Fridge', verb: 'Wrap it and keep it in the fridge', icon: <LeafIcon size={18} /> },
  freezer: { title: 'Freezer', verb: 'Freeze it in a sealed bag', icon: <SnowflakeIcon size={18} /> },
  shelf: { title: 'Pantry shelf', verb: 'Close it up and keep it on the shelf', icon: <JarIcon size={18} /> },
}

function Storing({ weekStart }: { weekStart: IsoDate }) {
  const plan = useApp((s) => s.plans[weekStart]?.plan)
  if (!plan) return <div className="page-scroll" />
  const byKeep = (['fridge', 'freezer', 'shelf'] as const).map((k) => ({ k, items: plan.leftovers.filter((l) => l.keeping === k) })).filter((g) => g.items.length)
  return (
    <div className="page-scroll">
      <p className="storing-intro">What’s left after this week’s dinners, and how to keep it so nothing goes to waste.</p>
      {byKeep.length === 0 && <div className="empty-note"><p>Nothing left over this week. Every package gets used up.</p></div>}
      {byKeep.map(({ k, items }) => (
        <div key={k} className="list-group">
          <h2 className="group-label">{KEEP[k].title}</h2>
          <section className="card list-card">
            <ul>
              {items.map((l) => (
                <li key={l.itemId} className="list-row store-row">
                  <span className="store-icon">{KEEP[k].icon}</span>
                  <div className="row-text">
                    <div className="row-name">{l.name}</div>
                    <div className="row-sub">
                      {fractionWords(l.fraction)} · {KEEP[k].verb}, use by {monthDay(l.useBy)}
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

export function StoreTile({ store }: { store: Store | null }) {
  if (store?.logo) {
    return (
      <div className="store-tile">
        <img src={store.logo} alt={store.name} />
      </div>
    )
  }
  if (store?.chain === 'whole-foods') {
    return (
      <div className="store-tile" aria-label={store.name}>
        <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
          <path d="M20 4.5c3.6-2.6 8.6-2 10.6.6-3 .2-5.6 1.4-7.4 3.6 1.2 1.4 1.4 3 1 4.4-1.4-2-3.6-3.2-6-3.4 0-2.2.6-4 1.8-5.2Z" fill="#6fb33f" />
          <path d="M20.4 12.6c7.2 0 11.2 5.4 11.2 12s-4.4 12-11.4 12S8.8 31 8.8 24.6c0-3.4 1.2-6 3-8 .8 1.8 2.6 3 4.8 3.2-1.6 1.2-2.6 3-2.6 5.2 0 4 2.6 7.2 6.2 7.2s6.2-3.2 6.2-7.6-2.8-7.6-6.6-7.6c-1.6 0-3 .4-4 1.2 0-2.8 2.6-5.6 4.6-5.6Z" fill="#6fb33f" />
        </svg>
      </div>
    )
  }
  return (
    <div className="store-tile initial" aria-hidden="true">
      {store?.name.charAt(0) ?? '?'}
    </div>
  )
}
