import { useEffect, useRef, useState } from 'react'
import type { Aisle, IsoDate, SideRef, SwapOption, Weekday } from '../../../shared/domain'
import { Stepper } from '../components/Controls'
import { CheckIcon, ChevronRight, LinkOutIcon, SearchIcon, SwapIcon, TimerIcon } from '../components/Icons'
import { Sheet } from '../components/Sheet'
import { toast } from '../components/Toast'
import { decideReplan, dontRecommend, ensureStores, setNightServings, fixCourse, planWeek, swapOptions, toggleFavorite, useRecipe } from '../data'
import { DAY_NAMES, monthDay, todayIso } from '../dates'
import { minutes, money, plural } from '../format'
import { back, openSheet, push, useNav } from '../nav'
import { setState, updateSettings, useApp, type RecipeRef } from '../state'
import { listText, StoreLogo, storeDetail, useStore } from './Grocery'
import { removeDinner, swapDinner } from './Home'
import { shoppingDate } from './shopping'

// Keeps a sheet's payload while it animates closed (the overlay is already gone by then).
function useSheetData<T>(id: string): T | undefined {
  const data = useNav((n) => {
    for (let i = n.overlays.length - 1; i >= 0; i--) {
      const o = n.overlays[i]!
      if (o.kind === 'sheet' && o.id === id) return o.data as T
    }
    return undefined
  })
  const last = useRef<T | undefined>(data)
  if (data !== undefined) last.current = data
  return last.current
}

export function Sheets() {
  return (
    <>
      <DinnerMenuSheet />
      <DontRecommendSheet />
      <CourseFixSheet />
      <SwapSheet />
      <NewWeekSheet />
      <ReplanSheet />
      <ShoppingDaySheet />
      <StorePickerSheet />
      <LeaveOutSheet />
      <PricingSheet />
      <ServingsSheet />
      <PrintSheet />
      <DeliverySheet />
      <HouseholdSheet />
      <CreatorCodeSheet />
      <InfoSheets />
    </>
  )
}

function DinnerMenuSheet() {
  const data = useSheetData<{ weekStart: IsoDate; day: Weekday }>('dinner-menu')
  const dinner = useApp((s) => (data ? s.plans[data.weekStart]?.plan.dinners.find((d) => d.day === data.day) : undefined))
  const recipe = useRecipe(dinner?.recipeId ?? null)
  const favorite = useApp((s) => s.favorites.some((f) => f.recipeId === dinner?.recipeId))
  const people = useApp((s) => s.settings.people)
  const then = (fn: () => void) => () => {
    back()
    fn()
  }
  return (
    <Sheet id="dinner-menu" title={dinner ? `${DAY_NAMES[dinner.day]} · ${dinner.title}` : ''}>
      {dinner && data && (
        <div className="menu-list">
          <button type="button" onClick={then(() => setTimeout(() => push({ kind: 'recipe', id: dinner.recipeId, weekStart: data.weekStart, day: dinner.day }), 50))}>
            Open recipe
          </button>
          <button type="button" onClick={then(() => setTimeout(() => swapDinner(data.weekStart, dinner), 50))}>Swap for something else</button>
          <button type="button" onClick={then(() => setTimeout(() => openSheet('servings', { id: dinner.recipeId, weekStart: data.weekStart, day: dinner.day }), 50))}>
            <span>
              Servings
              <small>{plural(dinner.servings ?? people, 'serving')} {DAY_NAMES[dinner.day]}</small>
            </span>
          </button>
          <button type="button" disabled={!recipe} onClick={then(() => recipe && toggleFavorite(recipe))}>
            {favorite ? 'Remove from favorites' : 'Save to favorites'}
          </button>
          <button
            type="button"
            onClick={then(() =>
              setTimeout(() => askDontRecommend({ recipeId: dinner.recipeId.split('+')[0]!, title: dinner.title, image: dinner.image, cuisine: dinner.cuisine }, dinner.sides ?? []), 50),
            )}
          >
            Don’t recommend this
          </button>
          <button
            type="button"
            onClick={then(() =>
              setTimeout(() => askCourseFix({ recipeId: dinner.recipeId.split('+')[0]!, title: dinner.title, image: dinner.image, cuisine: dinner.cuisine }, dinner.sides ?? []), 50),
            )}
          >
            Main or side?
          </button>
          <button type="button" className="danger" onClick={then(() => removeDinner(data.weekStart, dinner))}>
            Skip {DAY_NAMES[dinner.day]} this week
          </button>
        </div>
      )}
    </Sheet>
  )
}

const block = (ref: RecipeRef) => {
  toast(`We won’t suggest ${ref.title} again. Bring it back from You.`)
  void dontRecommend(ref)
}

/** A dinner on its own is blocked right away; one with sides asks which part to stop suggesting. */
export function askDontRecommend(main: RecipeRef, sides: SideRef[]) {
  if (!sides.length) block(main)
  else openSheet('dont-recommend', { main, sides })
}

function DontRecommendSheet() {
  const data = useSheetData<{ main: RecipeRef; sides: SideRef[] }>('dont-recommend')
  const choose = (ref: RecipeRef) => () => {
    back()
    block(ref)
  }
  return (
    <Sheet id="dont-recommend" title="Don’t recommend">
      {data && (
        <div className="menu-list">
          <button type="button" onClick={choose(data.main)}>
            <span>
              {data.main.title}
              <small>Never plan this dish again</small>
            </span>
          </button>
          {data.sides.map((s) => (
            <button key={s.id} type="button" onClick={choose({ recipeId: s.id, title: s.title, image: s.image, cuisine: '' })}>
              <span>
                {s.title}
                <small>Never suggest it as a side</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}

/** Lets a household refile the dinner's main as a side, or one of its NYT sides as a main. Radish's own basics stay sides. */
export function askCourseFix(main: RecipeRef, sides: SideRef[]) {
  openSheet('course-fix', { main, sides: sides.filter((s) => s.course === 'side') })
}

function CourseFixSheet() {
  const data = useSheetData<{ main: RecipeRef; sides: SideRef[] }>('course-fix')
  const choose = (ref: RecipeRef, course: 'main' | 'side') => () => {
    back()
    toast(course === 'side' ? `${ref.title} is a side now. It’ll come with mains instead of on its own.` : `${ref.title} is a main now. It’ll plan as a dinner of its own.`)
    void fixCourse({ ...ref, course })
  }
  return (
    <Sheet id="course-fix" title="Main or side?">
      {data && (
        <>
          <p className="sheet-text">If NYT filed a recipe wrong, fix it for your plans. Undo it any time from You.</p>
          <div className="menu-list">
            <button type="button" onClick={choose(data.main, 'side')}>
              <span>
                {data.main.title} is a side
                <small>Pair it with a main instead of planning it alone</small>
              </span>
            </button>
            {data.sides.map((s) => (
              <button key={s.id} type="button" onClick={choose({ recipeId: s.id, title: s.title, image: s.image, cuisine: '' }, 'main')}>
                <span>
                  {s.title} is a main
                  <small>Plan it as a dinner of its own</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}

type SwapLoad = { key: string; options: SwapOption[] | null; error: string | null }

function SwapSheet() {
  const data = useSheetData<{ weekStart: IsoDate; day: Weekday }>('swap')
  const open = useNav((n) => n.overlays.some((o) => o.kind === 'sheet' && o.id === 'swap'))
  const dinner = useApp((s) => (data ? s.plans[data.weekStart]?.plan.dinners.find((d) => d.day === data.day) : undefined))
  const key = data && dinner ? `${data.weekStart}:${data.day}:${dinner.recipeId}` : ''
  const [load, setLoad] = useState<SwapLoad>({ key: '', options: null, error: null })

  useEffect(() => {
    if (!open || !data || !key) return
    let live = true
    setLoad({ key, options: null, error: null })
    swapOptions(data.weekStart, data.day).then(
      (options) => live && setLoad({ key, options, error: null }),
      (err) => live && setLoad({ key, options: null, error: err instanceof Error ? err.message : 'Couldn’t load ideas' }),
    )
    return () => {
      live = false
    }
  }, [open, key]) // key covers the week, the night and the dinner being replaced

  const choose = (run: () => void) => {
    back()
    run()
  }
  const options = load.key === key ? load.options : null
  const group = (kind: SwapOption['kind'], heading: string) => {
    const list = options?.filter((o) => o.kind === kind) ?? []
    if (!list.length || !data) return null
    return (
      <>
        <h3 className="swap-heading">{heading}</h3>
        <ul className="swap-list">
          {list.map((o) => (
            <li key={o.recipeId}>
              <button type="button" className="swap-option" onClick={() => choose(() => void planWeek(data.weekStart, { kind: 'pick', day: data.day, recipeId: o.recipeId }))}>
                <img src={o.image} alt="" loading="lazy" draggable={false} />
                <span className="swap-body">
                  <span className="swap-title">{o.title}</span>
                  <span className="swap-meta">
                    <TimerIcon size={13} /> {minutes(o.totalMinutes)} · {money(o.costPerServing)}/serving{o.cuisine ? ` · ${o.cuisine}` : ''}
                  </span>
                  <span className="swap-effect">{listEffect(o)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </>
    )
  }

  return (
    <Sheet id="swap" title={dinner ? `Swap ${DAY_NAMES[dinner.day]} · ${dinner.title}` : ''}>
      {data && dinner && (
        <>
          {!options && !load.error && load.key === key && <p className="sheet-text swap-status">Finding dinners that fit your list…</p>}
          {load.error && load.key === key && <p className="sheet-text swap-status">{load.error}</p>}
          {options && !options.length && <p className="sheet-text swap-status">No other dinners fit your settings for this night.</p>}
          {group('fit', 'Works with your list')}
          {group('different', 'Something different')}
          <div className="sheet-actions">
            <button type="button" className="plain-btn swap-surprise" onClick={() => choose(() => void planWeek(data.weekStart, { kind: 'swap', day: data.day }))}>
              <SwapIcon size={17} /> Just pick one for me
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}

// "$2.10 less · Uses what you're buying" or "$1.40 more · + Shiitake mushrooms +1 · 3 fewer items"
function listEffect(o: SwapOption): string {
  const parts: string[] = []
  if (Math.abs(o.totalDelta) >= 50) parts.push(`${money(Math.abs(o.totalDelta))} ${o.totalDelta < 0 ? 'less' : 'more'}`)
  parts.push(o.adds.length ? `+ ${o.adds[0]}${o.adds.length > 1 ? ` +${o.adds.length - 1}` : ''}` : 'Uses what you’re buying')
  if (o.drops.length) parts.push(plural(o.drops.length, 'fewer item', 'fewer items'))
  return parts.join(' · ')
}

function NewWeekSheet() {
  const data = useSheetData<{ weekStart: IsoDate }>('new-week')
  return (
    <Sheet id="new-week" title="Start this week over?">
      <p className="sheet-text">We’ll pick all-new dinners and rebuild the grocery list. Checked-off items for this week are cleared.</p>
      <div className="sheet-actions">
        <button
          type="button"
          className="dark-btn"
          onClick={() => {
            back()
            if (data) {
              setState((s) => ({ checked: { ...s.checked, [data.weekStart]: [] } }))
              void planWeek(data.weekStart, { kind: 'fresh' })
            }
          }}
        >
          Build a new week
        </button>
        <button type="button" className="plain-btn" onClick={back}>
          Keep these dinners
        </button>
      </div>
    </Sheet>
  )
}

// Settings changed after weeks were planned. Nothing re-plans until the household answers.
function ReplanSheet() {
  const data = useSheetData<{ weeks: number }>('replan')
  const n = data?.weeks ?? 1
  const answer = (choice: 'replan' | 'keep') => () => {
    back()
    decideReplan(choice)
  }
  return (
    <Sheet id="replan" title="Re-plan with your new settings?">
      <p className="sheet-text">
        Your settings changed after {n === 1 ? 'a week was' : `${n} weeks were`} planned. Re-planning picks new dinners and rebuilds the grocery list. Keeping your dinners only updates the list, like
        prices at a new store.
      </p>
      <div className="sheet-actions">
        <button type="button" className="dark-btn" onClick={answer('replan')}>
          Re-plan {n === 1 ? 'the week' : `${n} weeks`}
        </button>
        <button type="button" className="plain-btn" onClick={answer('keep')}>
          Keep my dinners
        </button>
      </div>
    </Sheet>
  )
}

function ShoppingDaySheet() {
  const data = useSheetData<{ weekStart: IsoDate }>('shopping-day')
  const settings = useApp((s) => s.settings)
  const options: (Weekday | 'auto')[] = ['auto', 0, 1, 2, 3, 4, 5, 6]
  return (
    <Sheet id="shopping-day" title="Shopping day">
      <div className="menu-list radio">
        {options.map((o) => {
          const date = data ? shoppingDate(o, settings.nights, data.weekStart) : null
          return (
            <button
              key={o}
              type="button"
              className={settings.shoppingDay === o ? 'on' : ''}
              onClick={() => {
                updateSettings({ shoppingDay: o })
                back()
              }}
            >
              <span>
                {o === 'auto' ? 'Pick for me' : DAY_NAMES[o]}
                <small>{o === 'auto' ? 'The day before your first dinner' : date ? monthDay(date) : ''}</small>
              </span>
              {settings.shoppingDay === o && <CheckIcon size={20} />}
            </button>
          )
        })}
      </div>
    </Sheet>
  )
}

function StorePickerSheet() {
  const zip = useApp((s) => s.settings.zip)
  const storeId = useApp((s) => s.settings.storeId)
  const stores = useApp((s) => s.stores[zip])
  return (
    <Sheet id="store-picker" title="Your store">
      <p className="sheet-text">The store you shop at most. Every week is priced there, and it only changes when you pick another.</p>
      <label className="zip-row in-sheet">
        <span>Stores near ZIP</span>
        <input
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          value={zip}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 5)
            updateSettings({ zip: next })
            ensureStores(next)
          }}
        />
      </label>
      <div className="menu-list radio">
        {!/^\d{5}$/.test(zip) ? (
          <p className="sheet-text">Enter a 5-digit ZIP to see stores.</p>
        ) : !stores ? (
          <p className="sheet-text">Finding stores…</p>
        ) : stores.length === 0 ? (
          <p className="sheet-text">No supermarkets found near {zip}.</p>
        ) : (
          [...stores]
            .sort((a, b) => a.distanceKm - b.distanceKm)
            .map((st) => (
              <button
                key={st.id}
                type="button"
                className={`store-option${st.id === storeId ? ' on' : ''}`}
                onClick={() => {
                  updateSettings({ storeId: st.id })
                  back()
                }}
              >
                <StoreLogo name={st.name} logo={st.logo} />
                <span className="store-option-text">
                  {st.name}
                  <small>
                    {st.address} · {storeDetail(st)}
                  </small>
                </span>
                {st.id === storeId && <CheckIcon size={20} />}
              </button>
            ))
        )}
      </div>
      <button
        type="button"
        className="text-link"
        onClick={() => {
          back()
          setTimeout(() => openSheet('missing-store'), 50)
        }}
      >
        Don’t see your store?
      </button>
    </Sheet>
  )
}

const AISLES: Aisle[] = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery', 'Frozen', 'Pantry', 'Oils, sauces & staples', 'Spices']

function LeaveOutSheet() {
  const custom = useApp((s) => s.settings.customAvoid)
  const catalog = useApp((s) => s.catalog)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Aisle | null>(null)
  const isOut = (name: string) => custom.some((c) => c.toLowerCase() === name.toLowerCase())
  const toggle = (name: string) => {
    const v = name.trim()
    if (!v) return
    updateSettings({ customAvoid: isOut(v) ? custom.filter((c) => c.toLowerCase() !== v.toLowerCase()) : [...custom, v] })
  }
  const items = [...(catalog ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const query = q.trim().toLowerCase()
  const matches = query ? items.filter((c) => c.name.toLowerCase().includes(query)) : []
  const row = (name: string) => (
    <button key={name} type="button" className={isOut(name) ? 'on' : ''} aria-pressed={isOut(name)} onClick={() => toggle(name)}>
      {name}
      {isOut(name) && <CheckIcon size={20} />}
    </button>
  )
  return (
    <Sheet id="leave-out" title="Leave out something else" className="tall">
      <form
        className="search-field in-sheet"
        onSubmit={(e) => {
          e.preventDefault()
          if (!isOut(q)) toggle(q)
          setQ('')
        }}
      >
        <SearchIcon size={18} />
        <input type="search" placeholder="Search any ingredient" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="done" />
      </form>
      {custom.length > 0 && (
        <div className="chips sheet-chips">
          {custom.map((c) => (
            <button key={c} type="button" className="chip selected" onClick={() => toggle(c)}>
              {c} ✕
            </button>
          ))}
        </div>
      )}
      {query ? (
        <div className="menu-list leave-out-list">
          {!matches.some((m) => m.name.toLowerCase() === query) && !isOut(q) && (
            <button type="button" onClick={() => (toggle(q), setQ(''))}>
              Leave out “{q.trim()}”
            </button>
          )}
          {matches.map((m) => row(m.name))}
        </div>
      ) : (
        <>
          <div className="label leave-out-label">All ingredients</div>
          <div className="aisle-groups">
            {AISLES.map((aisle) => {
              const inAisle = items.filter((c) => c.aisle === aisle)
              if (!inAisle.length) return null
              const out = inAisle.filter((c) => isOut(c.name)).length
              const expanded = open === aisle
              return (
                <div key={aisle} className={`aisle-group${expanded ? ' open' : ''}`}>
                  <button type="button" className="aisle-toggle" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : aisle)}>
                    <span className="aisle-name">{aisle}</span>
                    <span className="aisle-count">{out ? `${out} left out` : inAisle.length}</span>
                    <ChevronRight size={16} />
                  </button>
                  {expanded && <div className="menu-list leave-out-list">{inAisle.map((c) => row(c.name))}</div>}
                </div>
              )
            })}
          </div>
        </>
      )}
    </Sheet>
  )
}

function PricingSheet() {
  const store = useStore()
  return (
    <Sheet id="pricing" title="How we price this">
      <div className="sheet-text">
        <p>
          Every ingredient is priced as the package you’d actually buy at <b>{store?.name ?? 'your store'}</b> — a whole bunch of cilantro, not the two tablespoons the recipe uses. Leftovers show up under <i>Storing it</i>.
        </p>
        <p>
          <b>Live prices</b> come straight from the store’s own product search (Kroger family stores like Ralphs). They refresh every day.
        </p>
        <p>
          <b>Estimated prices</b>, marked “(est.)”, start from national average shelf prices and are adjusted for how that chain usually prices. Expect your receipt to land within about 10%.
        </p>
        <p>Pantry staples you’ve ticked in Kitchen come off the bill. Tax and delivery fees aren’t included.</p>
      </div>
    </Sheet>
  )
}

// From a planned night, the count is that night's: its groceries re-price and the other nights stay as they are.
// Anywhere else (favorites, history) it only rescales the recipe.
function ServingsSheet() {
  const data = useSheetData<{ id: string; weekStart?: IsoDate; day?: Weekday }>('servings')
  const people = useApp((s) => s.settings.people)
  const night = useApp((s) => (data?.weekStart !== undefined && data.day !== undefined ? s.plans[data.weekStart]?.plan.dinners.find((d) => d.day === data.day && d.recipeId === data.id) : undefined))
  const servings = useApp((s) => (!data ? 1 : night ? (night.servings ?? people) : (s.recipeServings[data.id] ?? people)))
  const set = (v: number) => {
    if (!data) return
    if (night && data.weekStart) setNightServings(data.weekStart, night.day, v)
    else setState((s) => ({ recipeServings: { ...s.recipeServings, [data.id]: v } }))
  }
  return (
    <Sheet id="servings" title="Servings">
      <div className="sheet-stepper">
        <Stepper
          value={servings}
          min={1}
          max={12}
          label="servings"
          onChange={set}
        >
          <span className="stepper-value big">{servings}</span>
        </Stepper>
        <span className="stepper-unit">{servings === 1 ? 'serving' : 'servings'}</span>
      </div>
      <p className="sheet-text">
        {night
          ? `Your grocery list updates for ${DAY_NAMES[night.day]}. The dinners stay as they are, and other nights still cook for ${people}.`
          : 'Ingredient amounts rescale as you go.'}
      </p>
    </Sheet>
  )
}

function PrintSheet() {
  const data = useSheetData<{ links: { title: string; url: string }[] }>('print')
  return (
    <Sheet id="print" title="Recipe">
      <div className="menu-list">
        <button
          type="button"
          onClick={() => {
            back()
            setTimeout(() => window.print(), 350)
          }}
        >
          Print this recipe
        </button>
        {data?.links.map((l) => (
          <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
            {data.links.length > 1 ? `Open ${l.title} on NYT Cooking` : 'Open the original on NYT Cooking'} <LinkOutIcon size={18} />
          </a>
        ))}
      </div>
    </Sheet>
  )
}

function DeliverySheet() {
  const data = useSheetData<{ weekStart: IsoDate }>('delivery')
  const plan = useApp((s) => (data ? s.plans[data.weekStart]?.plan : undefined))
  const store = useStore()
  const first = plan?.list[0]?.name ?? 'groceries'
  const copy = async () => {
    if (!plan || !data) return
    try {
      await navigator.clipboard.writeText(listText(data.weekStart, plan.list, store?.name ?? ''))
      toast('List copied — paste it into the cart search')
    } catch {
      toast('Couldn’t copy the list')
    }
  }
  return (
    <Sheet id="delivery" title="Get it delivered">
      <p className="sheet-text">Copy the list, then search for each item in your delivery app{store ? ` at ${store.name}` : ''}.</p>
      <div className="menu-list">
        <button type="button" onClick={copy} disabled={!plan}>
          Copy the list ({plan?.list.length ?? 0} items · {plan ? money(plan.total) : '—'})
        </button>
        <a href={`https://www.instacart.com/store/s?k=${encodeURIComponent(first)}`} target="_blank" rel="noreferrer">
          Open Instacart <LinkOutIcon size={18} />
        </a>
        <a href={`https://www.doordash.com/search/store/${encodeURIComponent(first)}/`} target="_blank" rel="noreferrer">
          Open DoorDash <LinkOutIcon size={18} />
        </a>
      </div>
    </Sheet>
  )
}

function HouseholdSheet() {
  const people = useApp((s) => s.settings.people)
  return (
    <Sheet id="household" title="Household">
      <div className="sheet-stepper">
        <Stepper value={people} min={1} max={12} label="people" onChange={(v) => updateSettings({ people: v })}>
          <span className="stepper-value big">{people}</span>
        </Stepper>
        <span className="stepper-unit">{people === 1 ? 'person' : 'people'}</span>
      </div>
      <p className="sheet-text">Every week is planned and priced for this many people.</p>
    </Sheet>
  )
}

function CreatorCodeSheet() {
  const saved = useApp((s) => s.creatorCode)
  const [code, setCode] = useState(saved)
  return (
    <Sheet id="creator-code" title="Creator code">
      <form
        className="code-form"
        onSubmit={(e) => {
          e.preventDefault()
          setState({ creatorCode: code.trim().toUpperCase() })
          back()
          toast(code.trim() ? 'Code saved — thanks for supporting them' : 'Code removed')
        }}
      >
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. COOKWITHSAM" autoCapitalize="characters" />
        <button type="submit" className="dark-btn">
          Save
        </button>
      </form>
    </Sheet>
  )
}

function InfoSheets() {
  const today = todayIso()
  return (
    <>
      <Sheet id="recipe-source" title="Where the recipes come from">
        <p className="sheet-text">
          Every dinner is a New York Times Cooking recipe rated 4 stars or higher by home cooks. We split each recipe into phases, price its ingredients at your store, and link back to the original. Updated {monthDay(today)}.
        </p>
      </Sheet>
      <Sheet id="missing-store" title="Don’t see your store?">
        <p className="sheet-text">We list supermarkets within a few miles of your ZIP. Small and independent grocers are added as we find price data for them.</p>
        <div className="sheet-actions">
          <a className="dark-btn" href="mailto:hello@tapcook.app?subject=Please%20add%20my%20store">
            Tell us which store
          </a>
        </div>
      </Sheet>
    </>
  )
}
