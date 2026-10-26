import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import type {
  Allergen,
  Avoidable,
  CatalogItem,
  Diet,
  EatingStyle,
  Equipment,
  ItemId,
  PlanRequest,
  PriceQuote,
  Recipe,
  RecipeId,
  Settings,
  Store,
  Weekday,
} from '../shared/domain.ts'
import { planWeek } from './planner.ts'
import { quotePrices } from './prices.ts'
import { findStores, publicStore, StoreLookupError, type StoreRecord, updateCachedStore } from './stores.ts'

export interface Deps {
  catalog: () => Promise<CatalogItem[]>
  recipes: () => Promise<Recipe[]>
  recipe: (id: RecipeId) => Promise<Recipe | undefined>
  findStores: (zip: string) => Promise<StoreRecord[]>
  quotePrices: (store: StoreRecord, items: CatalogItem[]) => Promise<Map<ItemId, PriceQuote>>
  saveStore?: (zip: string, store: StoreRecord) => Promise<void>
}

// ---------- Request validation (the only place request bodies are checked) ----------

const DIETS: Diet[] = ['anything', 'pescatarian', 'vegetarian', 'vegan']
const EQUIPMENT: Equipment[] = ['oven', 'slowCooker', 'airFryer']
const STYLES: EatingStyle[] = ['paleo', 'keto', 'highProtein', 'lowerCarb', 'mediterranean']
const ALLERGENS: Allergen[] = ['dairy', 'eggs', 'gluten', 'peanuts', 'treeNuts', 'soy', 'sesame', 'shellfish', 'fish']
const AVOIDABLE: Avoidable[] = ['pork', 'beef', 'mushrooms', 'seafood', 'olives', 'spicy', 'tofu', 'eggplant', 'coconut', 'cilantro', 'fetaGoat']

class BadRequest extends Error {}

const fail = (msg: string): never => {
  throw new BadRequest(msg)
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const int = (v: unknown, name: string, min: number, max: number): number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : fail(`${name} must be an integer ${min}..${max}`)
const bool = (v: unknown, name: string): boolean => (typeof v === 'boolean' ? v : fail(`${name} must be a boolean`))
const str = (v: unknown, name: string): string => (typeof v === 'string' ? v : fail(`${name} must be a string`))
const arr = (v: unknown, name: string): unknown[] => (Array.isArray(v) ? v : fail(`${name} must be an array`))
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], name: string): T =>
  allowed.includes(v as T) ? (v as T) : fail(`${name} must be one of ${allowed.join(', ')}`)
const listOf = <T extends string>(v: unknown, allowed: readonly T[], name: string): T[] => arr(v, name).map((x) => oneOf(x, allowed, name))
const weekday = (v: unknown, name: string) => int(v, name, 0, 6) as Weekday

export function parseSettings(v: unknown): Settings {
  if (!isObj(v)) return fail('settings must be an object')
  const zip = str(v.zip, 'settings.zip')
  if (!/^\d{5}$/.test(zip)) fail('settings.zip must be 5 digits')
  const maxMinutes = v.maxMinutes === 'any' ? 'any' : (int(v.maxMinutes, 'settings.maxMinutes', 1, 1440) as 30 | 45 | 60)
  if (maxMinutes !== 'any' && ![30, 45, 60].includes(maxMinutes)) fail('settings.maxMinutes must be 30, 45, 60 or "any"')
  const nights = arr(v.nights, 'settings.nights').map((d) => weekday(d, 'settings.nights'))
  if (!nights.length) fail('settings.nights must not be empty')
  return {
    people: int(v.people, 'settings.people', 1, 20),
    kidFriendly: bool(v.kidFriendly, 'settings.kidFriendly'),
    nights,
    maxMinutes,
    shoppingDay: v.shoppingDay === 'auto' ? 'auto' : weekday(v.shoppingDay, 'settings.shoppingDay'),
    budget: int(v.budget, 'settings.budget', 0, 10_000_00),
    cheapestWeek: bool(v.cheapestWeek, 'settings.cheapestWeek'),
    diet: oneOf(v.diet, DIETS, 'settings.diet'),
    meatlessNights: int(v.meatlessNights, 'settings.meatlessNights', 0, 7),
    equipment: listOf(v.equipment, EQUIPMENT, 'settings.equipment'),
    styles: listOf(v.styles, STYLES, 'settings.styles'),
    allergies: listOf(v.allergies, ALLERGENS, 'settings.allergies'),
    wontEat: listOf(v.wontEat, AVOIDABLE, 'settings.wontEat'),
    customAvoid: arr(v.customAvoid, 'settings.customAvoid').map((x) => str(x, 'settings.customAvoid')),
    zip,
    storeId: v.storeId === null ? null : str(v.storeId, 'settings.storeId'),
  }
}

export function parsePlanRequest(v: unknown): PlanRequest {
  if (!isObj(v)) return fail('body must be a JSON object')
  const weekStart = str(v.weekStart, 'weekStart')
  const d = new Date(`${weekStart}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || Number.isNaN(d.getTime())) fail('weekStart must be YYYY-MM-DD')
  if (d.getUTCDay() !== 1) fail('weekStart must be a Monday')
  const req: PlanRequest = {
    settings: parseSettings(v.settings),
    weekStart,
    owned: arr(v.owned ?? [], 'owned').map((x) => str(x, 'owned')),
  }
  if (v.keep !== undefined) {
    req.keep = arr(v.keep, 'keep').map((k) => {
      if (!isObj(k)) return fail('keep entries must be objects')
      return { day: weekday(k.day, 'keep.day'), recipeId: str(k.recipeId, 'keep.recipeId') }
    })
  }
  if (v.exclude !== undefined) req.exclude = arr(v.exclude, 'exclude').map((x) => str(x, 'exclude'))
  return req
}

// ---------- Routes ----------

export function createApp(deps: Deps): Hono {
  const app = new Hono()

  app.onError((err, c) => {
    if (err instanceof BadRequest) return c.json({ error: err.message }, 400)
    if (err instanceof StoreLookupError) return c.json({ error: err.message }, err.status)
    const code = (err as { code?: string }).code
    if (code === 'ENOENT' || code === 'ERR_MODULE_NOT_FOUND') return c.json({ error: 'Recipe catalog is not built yet' }, 503)
    console.error(err)
    return c.json({ error: 'Internal error' }, 500)
  })

  app.get('/api/health', (c) => c.json({ ok: true }))

  app.get('/api/stores', async (c) => {
    const zip = c.req.query('zip') ?? ''
    if (!/^\d{5}$/.test(zip)) return c.json({ error: 'zip must be 5 digits' }, 400)
    const stores: Store[] = (await deps.findStores(zip)).map(publicStore)
    return c.json(stores)
  })

  app.get('/api/catalog', async (c) => c.json(await deps.catalog()))

  app.get('/api/recipes/:id', async (c) => {
    const id: RecipeId = c.req.param('id')
    const recipe = await deps.recipe(id)
    return recipe ? c.json(recipe) : c.json({ error: `No recipe ${id}` }, 404)
  })

  app.post('/api/plan', async (c) => {
    const body = await c.req.json().catch(() => fail('body must be JSON'))
    const request = parsePlanRequest(body)
    const { zip, storeId } = request.settings
    const stores = await deps.findStores(zip)
    const store = storeId === null ? stores[0] : stores.find((s) => s.id === storeId)
    if (!store) return c.json({ error: storeId ? `Store ${storeId} is not near ${zip}` : `No stores near ${zip}` }, 404)
    const [items, recipes] = await Promise.all([deps.catalog(), deps.recipes()])
    const before = store.priceSource
    const prices = await deps.quotePrices(store, items)
    if (store.priceSource !== before) await deps.saveStore?.(zip, store)
    const catalog = new Map(items.map((i) => [i.id, i]))
    return c.json(planWeek({ request, recipes, catalog, prices, storeId: store.id }))
  })

  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

  if (process.env.NODE_ENV === 'production') {
    app.use('*', serveStatic({ root: './dist' }))
    app.get('*', serveStatic({ root: './dist', path: 'index.html' }))
  }
  return app
}

// ---------- Real dependencies ----------

// server/catalog.ts and the crawled corpus are produced by the recipe pipeline; load them lazily so the
// API still starts (and /api/stores still works) before they exist.
const CATALOG_MODULE = './catalog.ts'
let catalogItems: Promise<CatalogItem[]> | null = null
const loadCatalog = (): Promise<CatalogItem[]> =>
  (catalogItems ??= import(CATALOG_MODULE).then((m: { catalog: CatalogItem[] | Record<ItemId, CatalogItem> }) =>
    Array.isArray(m.catalog) ? m.catalog : Object.values(m.catalog),
  )).catch((err) => {
    catalogItems = null
    throw err
  })

const corpus = () => import('./recipes/index.ts')

export const app = createApp({
  catalog: loadCatalog,
  recipes: async () => (await corpus()).loadRecipes(),
  recipe: async (id) => (await corpus()).getRecipe(id),
  findStores,
  quotePrices,
  saveStore: updateCachedStore,
})
