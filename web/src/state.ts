import { DEFAULT_APP_ICON, type AppIcon } from './appIcon'
import { useSyncExternalStore } from 'react'
import type { CatalogItem, IsoDate, ItemId, Recipe, RecipeId, Settings, Store, WeekPlan, Weekday } from '../../shared/domain'

export const DEFAULT_SETTINGS: Settings = {
  people: 1,
  kidFriendly: false,
  nights: [0, 1, 2, 3, 4],
  maxMinutes: 'any',
  shoppingDay: 'auto',
  budget: 10500,
  cheapestWeek: false,
  diet: 'anything',
  meatlessNights: 1,
  equipment: ['oven', 'airFryer'],
  styles: [],
  health: 'any',
  allergies: [],
  wontEat: [],
  customAvoid: [],
  zip: '90024',
  storeId: null,
}

export interface PlanRecord {
  plan: WeekPlan
  settingsKey: string // settings the plan was built with
  ownedKey: string // pantry the list was priced against
  listVersion?: number // LIST_VERSION the list was built with; absent on lists from before it existed
}

export interface FreezerItem {
  itemId: ItemId
  name: string
  fraction: number
  frozenOn: IsoDate
}

export interface RecipeRef {
  recipeId: RecipeId
  title: string
  image: string
  cuisine: string
}

/** "This is a side, not a main" (or the reverse) for one recipe, for this household only. */
export interface CourseFixRef extends RecipeRef {
  course: 'main' | 'side'
}

export interface CookedEntry extends RecipeRef {
  date: IsoDate
}

export interface Thumbs {
  up: number
  down: number
  mine: 1 | -1 | 0
}

export type Theme = 'halloween' | 'light' | 'dark'

export interface Persisted {
  settings: Settings
  theme: Theme
  weekStartsOn: 'sunday' | 'monday' // when "This week" rolls over to the coming Monday's week
  appIcon: AppIcon // home-screen and tab icon
  plans: Record<IsoDate, PlanRecord>
  removedDays: Record<IsoDate, Weekday[]> // nights dropped from one week with "Remove"
  excluded: Record<IsoDate, RecipeId[]> // recipes swapped out of a week
  owned: ItemId[] // pantry staples ticked in Kitchen
  checked: Record<IsoDate, ItemId[]> // grocery lines ticked off
  thumbs: Record<RecipeId, Thumbs>
  cooked: CookedEntry[]
  favorites: RecipeRef[]
  blocked: RecipeRef[] // "Don't recommend this": mains and sides the planner never picks
  courseFixes: CourseFixRef[]
  freezer: FreezerItem[]
  recipeServings: Record<RecipeId, number> // "1 serv. ✎" override per recipe
  creatorCode: string
}

export interface Transient {
  catalog: CatalogItem[] | null
  stores: Record<string, Store[]> // by ZIP
  recipes: Record<RecipeId, Recipe>
  planning: Record<IsoDate, boolean>
  planErrors: Record<IsoDate, string>
  synced: boolean // account state has been loaded from the server at least once (see sync.ts)
  // The answer to "Re-plan with your new settings?", for the settings key it was asked about.
  replan: { key: string; choice: 'replan' | 'keep' } | null
}

export interface State extends Persisted, Transient {}

const KEY = 'tapcook:v1'

export function emptyPersisted(): Persisted {
  return {
    settings: DEFAULT_SETTINGS,
    theme: 'halloween',
    weekStartsOn: 'sunday',
    appIcon: DEFAULT_APP_ICON,
    plans: {},
    removedDays: {},
    excluded: {},
    owned: [],
    checked: {},
    thumbs: {},
    cooked: [],
    favorites: [],
    blocked: [],
    courseFixes: [],
    freezer: [],
    recipeServings: {},
    creatorCode: '',
  }
}

function load(): Persisted {
  const base = emptyPersisted()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return base
    const saved = JSON.parse(raw) as Partial<Persisted>
    return { ...base, ...saved, settings: { ...DEFAULT_SETTINGS, ...saved.settings } }
  } catch {
    return base
  }
}

let state: State = { ...load(), catalog: null, stores: {}, recipes: {}, planning: {}, planErrors: {}, synced: false, replan: null }
const listeners = new Set<() => void>()
let saveQueued = false

export function getPersisted(): Persisted {
  const { catalog: _c, stores: _s, recipes: _r, planning: _p, planErrors: _e, synced: _y, replan: _q, ...persisted } = state
  return persisted
}

function save() {
  saveQueued = false
  try {
    localStorage.setItem(KEY, JSON.stringify(getPersisted()))
  } catch {
    // Storage full or disabled: the session still works, it just won't survive a reload.
  }
}

export function getState(): State {
  return state
}

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const next = typeof patch === 'function' ? patch(state) : patch
  state = { ...state, ...next }
  if (!saveQueued) {
    saveQueued = true
    queueMicrotask(save)
  }
  for (const l of listeners) l()
}

// Seed state the first time the app runs (fixtures mode uses this to mirror the mockups).
export function seedIfFresh(seed: Partial<Persisted>) {
  if (localStorage.getItem(KEY)) return
  setState(seed)
}

export function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useApp<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state))
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ settings: { ...s.settings, ...patch } }))
}

const THEME_COLOR: Record<Theme, string> = { halloween: '#eae2f4', light: '#f2f2f7', dark: '#000000' }

// Colors live in styles.css under html[data-theme]; the browser chrome follows via theme-color.
export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.style.colorScheme = theme === 'dark' ? 'dark' : 'light'
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.append(meta)
  }
  meta.content = THEME_COLOR[theme]
}

export function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}
