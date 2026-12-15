import { useEffect, useRef, useState } from 'react'
import type { IsoDate, PlanRequest, Recipe, RecipeId, Settings, SwapOption, Weekday } from '../../shared/domain'
import { getCatalog, getRecipe, getStores, postPlan, postSwapOptions } from './api'
import { daysBetween, mondayOf, todayIso } from './dates'
import { openSheet, useNav } from './nav'
import { getState, setState, toggleIn, useApp, type CourseFixRef, type PlanRecord, type RecipeRef, type State } from './state'

// ---------- Catalog, stores, recipes ----------

let catalogRequested = false
export function ensureCatalog() {
  if (catalogRequested) return
  catalogRequested = true
  getCatalog()
    .then((catalog) => setState({ catalog }))
    .catch(() => (catalogRequested = false))
}

const storesRequested = new Set<string>()
export function ensureStores(zip: string) {
  if (!/^\d{5}$/.test(zip) || storesRequested.has(zip)) return
  storesRequested.add(zip)
  getStores(zip)
    // Only the user picks the store. The app never chooses one for them.
    .then((stores) => setState((s) => ({ stores: { ...s.stores, [zip]: stores } })))
    .catch(() => storesRequested.delete(zip))
}

const recipesRequested = new Set<RecipeId>()
export function useRecipe(id: RecipeId | null): Recipe | null {
  const recipe = useApp((s) => (id ? s.recipes[id] : undefined))
  useEffect(() => {
    if (!id || recipe || recipesRequested.has(id)) return
    recipesRequested.add(id)
    getRecipe(id)
      .then((r) => setState((s) => ({ recipes: { ...s.recipes, [id]: r } })))
      .catch(() => recipesRequested.delete(id))
  }, [id, recipe])
  return recipe ?? null
}

// ---------- Planning ----------

export function settingsKey(s: Settings): string {
  // 'any' leaves the key as it was before Health existed, so weeks planned then aren't planned again.
  return JSON.stringify(s.health === 'any' ? { ...s, health: undefined } : s)
}

// Planned with settings that would pick other dinners. The shopping day only moves the trip and the number of
// people only changes amounts, so changing either re-prices the list and keeps the dinners.
export function isStale(record: PlanRecord, key: string): boolean {
  const dinnersKey = (k: string) => {
    const { shoppingDay: _, people: __, ...rest } = JSON.parse(k) as Partial<Settings>
    return JSON.stringify(rest)
  }
  return record.settingsKey !== key && dinnersKey(record.settingsKey) !== dinnersKey(key)
}

// A planned week only re-plans after the household says so: "Keep my dinners" re-prices the list instead.
export function decideReplan(choice: 'replan' | 'keep') {
  setState((s) => ({ replan: { key: settingsKey(s.settings), choice } }))
}
const decided = (s: State, key: string) => (s.replan?.key === key ? s.replan.choice : null)
// Bump when the grocery list gains a field or the recipe data under it changes: saved weeks then re-price
// once, keeping their dinners.
export const LIST_VERSION = 2
const oldList = (record: PlanRecord) => (record.listVersion ?? 1) < LIST_VERSION

const staleMode = (choice: 'replan' | 'keep'): PlanMode => (choice === 'replan' ? { kind: 'full' } : { kind: 'keepAll' })

export function ownedKey(owned: string[]): string {
  return [...owned].sort().join(',')
}

export type PlanMode =
  | { kind: 'full' } // settings changed or first view
  | { kind: 'keepAll' } // pantry changed: same dinners, re-priced list
  | { kind: 'swap'; day: Weekday; refill?: boolean } // planner picks the replacement; refill lets it pick the same main again
  | { kind: 'pick'; day: Weekday; recipeId: RecipeId } // user picked it from the swap sheet
  | { kind: 'remove'; day: Weekday }
  | { kind: 'fresh' } // "Want a completely new week?"

const sequence: Record<IsoDate, number> = {}

// Waits for the account's state, so a tab never plans a week the server already has.
export function canPlan(s: State): boolean {
  return s.synced && hasStore(s)
}

/** The store the user picked is one of the stores near their ZIP. */
export const hasStore = (s: State): boolean => !!s.stores[s.settings.zip]?.some((st) => st.id === s.settings.storeId)

/** Stores near the ZIP have loaded, and none of them is the user's pick: they need to choose one. */
export const needsStore = (s: State): boolean => !!s.stores[s.settings.zip] && !hasStore(s)

// Dinners already planned within two weeks either side, so neighboring weeks don't repeat each other.
function nearbyDinners(plans: State['plans'], weekStart: IsoDate): RecipeId[] {
  return Object.entries(plans)
    .filter(([w]) => w !== weekStart && Math.abs(daysBetween(w, weekStart)) <= 14)
    .flatMap(([, rec]) => rec?.plan.dinners.map((d) => d.recipeId) ?? [])
}

// Dinners from up to six weeks either side, so the planner can steer away from last week's main ingredient and sides.
function recentDinners(plans: State['plans'], weekStart: IsoDate): NonNullable<PlanRequest['recent']> {
  return Object.entries(plans).flatMap(([w, rec]) => {
    const weeksAway = Math.round(Math.abs(daysBetween(w, weekStart)) / 7)
    return weeksAway < 1 || weeksAway > 6 ? [] : (rec?.plan.dinners.map((d) => ({ recipeId: d.recipeId, weeksAway })) ?? [])
  })
}

// The request a mode sends, plus the removed nights and excluded recipes it leaves behind for the week.
function requestFor(s: State, weekStart: IsoDate, mode: PlanMode): { body: PlanRequest; removed: Weekday[]; excluded: RecipeId[] } {
  const current = s.plans[weekStart]?.plan
  let removed = s.removedDays[weekStart] ?? []
  let excluded = s.excluded[weekStart] ?? []
  let keep: PlanRequest['keep'] = []

  if (mode.kind === 'keepAll' && current) keep = current.dinners.map((d) => ({ day: d.day, recipeId: d.recipeId }))
  if ((mode.kind === 'swap' || mode.kind === 'pick' || mode.kind === 'remove') && current) {
    keep = current.dinners.filter((d) => d.day !== mode.day).map((d) => ({ day: d.day, recipeId: d.recipeId }))
    const out = current.dinners.find((d) => d.day === mode.day)
    if (mode.kind !== 'remove' && !(mode.kind === 'swap' && mode.refill) && out) excluded = [...new Set([...excluded, out.recipeId])]
    if (mode.kind === 'pick') keep.push({ day: mode.day, recipeId: mode.recipeId })
    if (mode.kind === 'remove') removed = [...new Set([...removed, mode.day])]
  }
  if (mode.kind === 'fresh') {
    removed = []
    excluded = current ? current.dinners.map((d) => d.recipeId) : []
  }
  if (mode.kind === 'full') removed = removed.filter((d) => s.settings.nights.includes(d))

  // Each night's own servings count stays with the night, whichever dinner ends up on it.
  const servings = (current?.dinners ?? []).flatMap((d) => (d.servings ? [{ day: d.day, servings: d.servings }] : []))
  const body: PlanRequest = {
    settings: { ...s.settings, nights: s.settings.nights.filter((d) => !removed.includes(d)) },
    weekStart,
    owned: s.owned,
    keep,
    ...(servings.length ? { servings } : {}),
    exclude: [...new Set([...excluded, ...nearbyDinners(s.plans, weekStart), ...s.blocked.map((b) => b.recipeId)])],
    recent: recentDinners(s.plans, weekStart),
    ...(s.courseFixes.length ? { courses: s.courseFixes.map(({ recipeId, course }) => ({ recipeId, course })) } : {}),
  }
  return { body, removed, excluded }
}

// Candidates to replace one night, asked with exactly the request a planner-picked swap would send.
export async function swapOptions(weekStart: IsoDate, day: Weekday): Promise<SwapOption[]> {
  const s = getState()
  const out = s.plans[weekStart]?.plan.dinners.find((d) => d.day === day)
  if (!canPlan(s) || !out) return []
  const { body } = requestFor(s, weekStart, { kind: 'swap', day })
  return postSwapOptions({ ...body, day, replacing: out.recipeId })
}

export async function planWeek(weekStart: IsoDate, mode: PlanMode): Promise<void> {
  const s = getState()
  if (!canPlan(s)) return
  const current = s.plans[weekStart]?.plan
  const { body, removed, excluded } = requestFor(s, weekStart, mode)

  const seq = (sequence[weekStart] ?? 0) + 1
  sequence[weekStart] = seq
  setState((st) => ({
    planning: { ...st.planning, [weekStart]: true },
    removedDays: { ...st.removedDays, [weekStart]: removed },
    excluded: { ...st.excluded, [weekStart]: excluded },
  }))

  try {
    const plan = await postPlan(body)
    if (sequence[weekStart] !== seq) return
    // Another tab or device planned this week first and sync already brought its plan in: keep that one.
    if (mode.kind === 'full' && !current && getState().plans[weekStart]) {
      setState((st) => ({ planning: { ...st.planning, [weekStart]: false } }))
      return
    }
    const record: PlanRecord = { plan, settingsKey: settingsKey(s.settings), ownedKey: ownedKey(s.owned), listVersion: LIST_VERSION }
    setState((st) => {
      const planErrors = { ...st.planErrors }
      delete planErrors[weekStart]
      // Checked-off lines that are no longer on the list fall away.
      const checked = (st.checked[weekStart] ?? []).filter((id) => plan.list.some((l) => l.itemId === id))
      return {
        plans: { ...st.plans, [weekStart]: record },
        planning: { ...st.planning, [weekStart]: false },
        planErrors,
        checked: { ...st.checked, [weekStart]: checked },
      }
    })
  } catch (err) {
    if (sequence[weekStart] !== seq) return
    setState((st) => ({
      planning: { ...st.planning, [weekStart]: false },
      planErrors: { ...st.planErrors, [weekStart]: err instanceof Error ? err.message : 'Could not plan this week' },
    }))
  }
}

// Settings keys settle 600 ms after the last change, so dragging the budget slider plans once.
export function useDebouncedSettingsKey(): string {
  const key = useApp((s) => settingsKey(s.settings))
  const [debounced, setDebounced] = useState(key)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(key), 600)
    return () => clearTimeout(t)
  }, [key])
  return debounced
}

// Generates the viewed week lazily the first time it's shown. A week planned with other settings waits
// for the household's answer to the re-plan prompt; a pantry change keeps the dinners and re-prices the list.
export function useEnsurePlan(weekStart: IsoDate, debouncedKey: string) {
  const record = useApp((s) => s.plans[weekStart])
  const choice = useApp((s) => decided(s, debouncedKey))
  const owned = useApp((s) => ownedKey(s.owned))
  const ready = useApp(canPlan)
  const planning = useApp((s) => s.planning[weekStart] ?? false)
  const failed = useApp((s) => s.planErrors[weekStart] !== undefined)
  useEffect(() => {
    if (!ready || planning || failed) return
    if (settingsKey(getState().settings) !== debouncedKey) return // still settling
    if (!record) void planWeek(weekStart, { kind: 'full' })
    else if (isStale(record, debouncedKey)) {
      if (choice) void planWeek(weekStart, staleMode(choice))
    } else if (record.ownedKey !== owned || record.settingsKey !== debouncedKey || oldList(record)) void planWeek(weekStart, { kind: 'keepAll' })
  }, [ready, planning, failed, record, owned, choice, debouncedKey, weekStart])
}

// Plans weeks that have never been planned, then carries out the re-plan answer on the other stale weeks, one
// at a time in date order, so swiping ahead finds them ready. Waits while any week is planning, so the viewed
// week always goes first.
export function useBackgroundPlans(weeks: IsoDate[], debouncedKey: string) {
  const ready = useApp(canPlan)
  const next = useApp((s) => {
    if (Object.values(s.planning).some(Boolean)) return null
    const open = weeks.filter((w) => s.planErrors[w] === undefined)
    const choice = decided(s, debouncedKey)
    const reprice = open.find((w) => s.plans[w] && (s.plans[w].settingsKey !== debouncedKey || oldList(s.plans[w])) && !isStale(s.plans[w], debouncedKey))
    return open.find((w) => !s.plans[w]) ?? (choice ? open.find((w) => isStale(s.plans[w]!, debouncedKey)) : undefined) ?? reprice ?? null
  })
  useEffect(() => {
    if (!ready || !next || settingsKey(getState().settings) !== debouncedKey) return
    const t = setTimeout(() => {
      const s = getState()
      if (Object.values(s.planning).some(Boolean)) return
      const record = s.plans[next]
      const choice = decided(s, debouncedKey)
      if (!record) void planWeek(next, { kind: 'full' })
      else if (!isStale(record, debouncedKey)) void planWeek(next, { kind: 'keepAll' })
      else if (choice) void planWeek(next, staleMode(choice))
    }, 400)
    return () => clearTimeout(t)
  }, [ready, next, debouncedKey])
}

// Asks once per settings change, and not while the household is still changing them on Plan or looking at a
// sheet or recipe. Swiping the prompt away leaves every week as it is until the settings change again.
export function useReplanPrompt(weeks: IsoDate[], debouncedKey: string) {
  const ready = useApp(canPlan)
  const stale = useApp((s) => weeks.filter((w) => s.plans[w] && isStale(s.plans[w]!, debouncedKey)).length)
  const choice = useApp((s) => decided(s, debouncedKey))
  const busy = useNav((n) => n.tab === 'plan' || n.overlays.length > 0)
  const asked = useRef<string | null>(null)
  useEffect(() => {
    if (!ready || !stale || choice || busy || asked.current === debouncedKey) return
    if (settingsKey(getState().settings) !== debouncedKey) return
    asked.current = debouncedKey
    openSheet('replan', { weeks: stale })
  }, [ready, stale, choice, busy, debouncedKey])
}

export function retryPlan(weekStart: IsoDate) {
  setState((s) => {
    const planErrors = { ...s.planErrors }
    delete planErrors[weekStart]
    return { planErrors }
  })
}

// ---------- Votes, cooking, favorites ----------

export function vote(recipeId: RecipeId, dir: 1 | -1) {
  setState((s) => {
    const t = s.thumbs[recipeId] ?? { up: 0, down: 0, mine: 0 }
    let { up, down } = t
    if (t.mine === 1) up--
    if (t.mine === -1) down--
    const mine = t.mine === dir ? 0 : dir
    if (mine === 1) up++
    if (mine === -1) down++
    return { thumbs: { ...s.thumbs, [recipeId]: { up, down, mine } } }
  })
}

export function markCooked(recipe: Recipe) {
  setState((s) => {
    const today = todayIso()
    const cooked = [{ recipeId: recipe.id, title: recipe.title, image: recipe.image, cuisine: recipe.cuisine, date: today }, ...s.cooked]
    // Leftovers this dinner opened that keep in the freezer move to Kitchen's freezer list.
    const freezer = [...s.freezer]
    for (const { plan } of Object.values(s.plans)) {
      if (!plan.dinners.some((d) => d.recipeId === recipe.id)) continue
      for (const left of plan.leftovers) {
        const line = plan.list.find((l) => l.itemId === left.itemId)
        const usedHere = line ? line.usedBy.includes(recipe.id) : recipe.ingredients.some((i) => i.itemId === left.itemId)
        if (!usedHere || left.keeping !== 'freezer' || freezer.some((f) => f.itemId === left.itemId)) continue
        freezer.unshift({ itemId: left.itemId, name: left.name, fraction: left.fraction, frozenOn: today })
      }
    }
    return { cooked, freezer }
  })
}

export function toggleFavorite(recipe: Recipe) {
  setState((s) => ({
    favorites: s.favorites.some((f) => f.recipeId === recipe.id)
      ? s.favorites.filter((f) => f.recipeId !== recipe.id)
      : [{ recipeId: recipe.id, title: recipe.title, image: recipe.image, cuisine: recipe.cuisine }, ...s.favorites],
  }))
}

export function toggleChecked(weekStart: IsoDate, itemId: string) {
  setState((s) => ({ checked: { ...s.checked, [weekStart]: toggleIn(s.checked[weekStart] ?? [], itemId) } }))
}

// Cooks one night for its own count. The dinners stay; the grocery list re-prices once the taps settle.
const repriceTimers: Record<IsoDate, ReturnType<typeof setTimeout>> = {}
export function setNightServings(weekStart: IsoDate, day: Weekday, servings: number) {
  setState((s) => {
    const record = s.plans[weekStart]
    if (!record) return {}
    const dinners = record.plan.dinners.map((d) => {
      if (d.day !== day) return d
      const { servings: _, ...rest } = d
      return servings === s.settings.people ? rest : { ...rest, servings }
    })
    return { plans: { ...s.plans, [weekStart]: { ...record, plan: { ...record.plan, dinners } } } }
  })
  // A plan already on its way back was asked for without this count: drop it, the re-price below replaces it.
  sequence[weekStart] = (sequence[weekStart] ?? 0) + 1
  clearTimeout(repriceTimers[weekStart])
  repriceTimers[weekStart] = setTimeout(() => void planWeek(weekStart, { kind: 'keepAll' }), 500)
}

// Moves one dinner to another night; the dinners between shift over one night each. Each takes its servings
// count along, so the groceries are the same and nothing re-plans.
export function moveDinner(weekStart: IsoDate, from: number, to: number) {
  setState((s) => {
    const record = s.plans[weekStart]
    if (!record || from === to) return {}
    const days = record.plan.dinners.map((d) => d.day)
    const order = [...record.plan.dinners]
    order.splice(to, 0, ...order.splice(from, 1))
    const dinners = order.map((d, i) => ({ ...d, day: days[i]! }))
    return { plans: { ...s.plans, [weekStart]: { ...record, plan: { ...record.plan, dinners } } } }
  })
}

/** Whether a planned dinner is, or includes as a side, this recipe. */
export const dinnerUses = (dinnerId: RecipeId, recipeId: RecipeId) => dinnerId.split('+').includes(recipeId)

// Re-plans each night, this week and later, whose dinner includes this recipe, keeping the other nights.
async function replanNightsWith(recipeId: RecipeId, refill: (dinnerId: RecipeId) => boolean) {
  const thisWeek = mondayOf(todayIso()) // the week still running, even after the app rolls over on Sunday
  for (const [week, rec] of Object.entries(getState().plans)) {
    if (week < thisWeek || !rec) continue
    // One night at a time: each swap keeps the other nights, including ones already swapped.
    for (const d of rec.plan.dinners) if (dinnerUses(d.recipeId, recipeId)) await planWeek(week, { kind: 'swap', day: d.day, refill: refill(d.recipeId) })
  }
}

// Never plan this main or side again, and swap it out of this week and every later week already planned.
export async function dontRecommend(ref: RecipeRef) {
  setState((s) => ({ blocked: [ref, ...s.blocked.filter((b) => b.recipeId !== ref.recipeId)] }))
  // Blocking a side leaves its main eligible, so the quesadillas can come back with a salad instead of the eggs.
  await replanNightsWith(ref.recipeId, (id) => id.split('+')[0] !== ref.recipeId)
}

// Files one recipe as a main or a side for this household. Nights that used it the old way plan again; the
// main of a dinner whose side became a main can come back with a different side.
export async function fixCourse(fix: CourseFixRef) {
  setState((s) => ({ courseFixes: [fix, ...s.courseFixes.filter((f) => f.recipeId !== fix.recipeId)] }))
  await replanNightsWith(fix.recipeId, () => true)
}

export function undoCourseFix(recipeId: RecipeId) {
  setState((s) => ({ courseFixes: s.courseFixes.filter((f) => f.recipeId !== recipeId) }))
}

export function recommendAgain(recipeId: RecipeId) {
  setState((s) => ({ blocked: s.blocked.filter((b) => b.recipeId !== recipeId) }))
}
