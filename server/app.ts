import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import type {
  Allergen,
  Avoidable,
  CatalogItem,
  CourseFix,
  Diet,
  EatingStyle,
  Equipment,
  ItemId,
  PlanRecipe,
  PlanRequest,
  PriceQuote,
  Recipe,
  RecipeId,
  Settings,
  Store,
  SwapRequest,
  Weekday,
} from '../shared/domain.ts'
import { PLAN_RECIPE_FIELDS } from '../shared/domain.ts'
import { HEALTH_LEVELS } from '../shared/health.ts'
import { parseDocKey } from '../shared/sync.ts'
import type { Accounts } from './accounts.ts'
import { isPushEndpoint, type PushSubs, sendPush, unb64u, type Subscription, type Vapid } from './push.ts'
import { freezerNotice, localTime, mondayOf, weekPlan } from './reminders.ts'
import type { Sql } from './db.ts'
import { type PlanInput, planWeek, publishedSince, swapOptions } from './planner.ts'
import { publicStore, StoreLookupError, type StoreRecord } from './stores.ts'

export interface Deps {
  catalog: () => Promise<CatalogItem[]>
  recipes: (courses?: CourseFix[]) => Promise<Recipe[]>
  recipe: (id: RecipeId) => Promise<Recipe | undefined>
  findStores: (zip: string) => Promise<StoreRecord[]>
  quotePrices: (store: StoreRecord, items: CatalogItem[], reference?: StoreRecord) => Promise<Map<ItemId, PriceQuote>>
  canQuoteLive?: (store: Store) => boolean
  saveStore?: (zip: string, store: StoreRecord) => Promise<void>
  accounts: Accounts
  // Freezer reminders. vapid is null until VAPID_PRIVATE_KEY is set; then the routes answer 503.
  push?: { sql: Sql; subs: PushSubs; vapid: Vapid | null }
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
    // Missing from clients older than the Health card.
    health: v.health === undefined ? 'any' : oneOf(v.health, HEALTH_LEVELS, 'settings.health'),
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
  if (v.servings !== undefined) {
    req.servings = arr(v.servings, 'servings').map((k) => {
      if (!isObj(k)) return fail('servings entries must be objects')
      return { day: weekday(k.day, 'servings.day'), servings: int(k.servings, 'servings.servings', 1, 20) }
    })
  }
  if (v.exclude !== undefined) req.exclude = arr(v.exclude, 'exclude').map((x) => str(x, 'exclude'))
  if (v.recent !== undefined) {
    req.recent = arr(v.recent, 'recent').map((k) => {
      if (!isObj(k)) return fail('recent entries must be objects')
      return { recipeId: str(k.recipeId, 'recent.recipeId'), weeksAway: int(k.weeksAway, 'recent.weeksAway', 1, 52) }
    })
  }
  if (v.courses !== undefined) {
    req.courses = arr(v.courses, 'courses').map((k) => {
      if (!isObj(k)) return fail('courses entries must be objects')
      return { recipeId: str(k.recipeId, 'courses.recipeId'), course: oneOf(k.course, ['main', 'side'] as const, 'courses.course') }
    })
  }
  return req
}

export function parseSwapRequest(v: unknown): SwapRequest {
  const req = parsePlanRequest(v)
  const body = v as Record<string, unknown>
  return { ...req, day: weekday(body.day, 'day'), replacing: str(body.replacing, 'replacing') }
}

const MAX_DOC_BYTES = 512 * 1024

function docKey(v: unknown): string {
  const key = str(v, 'key')
  return parseDocKey(key) ? key : fail(`unknown doc key ${key}`)
}

function docValue(v: unknown, key: string): unknown {
  if (v === undefined) return fail(`${key}: value is required`)
  if (new TextEncoder().encode(JSON.stringify(v)).length > MAX_DOC_BYTES) fail(`${key}: value is over ${MAX_DOC_BYTES / 1024} KB`)
  return v
}

// A device's push subscription and time zone, as the browser reports them.
export function parsePushSub(v: unknown): { sub: Subscription; tz: string } {
  if (!isObj(v)) return fail('body must be a JSON object')
  const { endpoint, p256dh, auth, tz } = v
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !isPushEndpoint(endpoint)) fail('endpoint must be a push service URL')
  const bytes = (k: unknown, n: number) => {
    try {
      return typeof k === 'string' && unb64u(k).length === n
    } catch {
      return false
    }
  }
  if (!bytes(p256dh, 65) || !bytes(auth, 16)) fail('p256dh and auth must be the subscription keys')
  if (typeof tz !== 'string' || tz.length > 64) fail('tz must be a time zone')
  try {
    localTime(tz as string, 0)
  } catch {
    fail(`Unknown time zone ${tz as string}`)
  }
  return { sub: { endpoint: endpoint as string, p256dh: p256dh as string, auth: auth as string }, tz: tz as string }
}

export function parsePutDoc(key: string, v: unknown): { key: string; value: unknown; baseVersion: number } {
  if (!isObj(v)) return fail('body must be a JSON object')
  return { key: docKey(key), value: docValue(v.value, key), baseVersion: int(v.baseVersion, 'baseVersion', 0, Number.MAX_SAFE_INTEGER) }
}

/**
 * The fields and recipes a browser needs to plan. A month of slack covers planning the current and previous
 * weeks, whose cutoff is a little earlier than `now`'s; the planner applies the exact cutoff.
 */
export function planSlice(recipes: Recipe[], now: number): PlanRecipe[] {
  const since = publishedSince(new Date(now - 31 * 86_400_000).toISOString().slice(0, 10))
  return recipes
    .filter((r) => r.published >= since)
    .map((r): PlanRecipe => {
      const out = Object.fromEntries(PLAN_RECIPE_FIELDS.map((f) => [f, r[f]])) as Omit<PlanRecipe, 'ingredients'>
      return { ...out, ingredients: r.ingredients.filter((i) => i.itemId || i.also).map(({ name, itemId, qtyPerServing, also }) => ({ name, itemId, qtyPerServing, ...(also ? { also } : {}) })) }
    })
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
    // A store we can price live is labeled live up front, so the UI can default to it.
    const stores: Store[] = (await deps.findStores(zip)).map((s) => ({
      ...publicStore(s),
      priceSource: deps.canQuoteLive?.(s) ? 'live' : s.priceSource,
    }))
    return c.json(stores)
  })

  app.get('/api/catalog', async (c) => c.json(await deps.catalog()))

  app.get('/api/recipes/:id', async (c) => {
    const id: RecipeId = c.req.param('id')
    const recipe = await deps.recipe(id)
    return recipe ? c.json(recipe) : c.json({ error: `No recipe ${id}` }, 404)
  })

  // The chosen store (nearest when none) and its prices; null when the store isn't near the ZIP.
  const storePrices = async (zip: string, storeId: string | null) => {
    const stores = await deps.findStores(zip)
    const store = storeId === null ? stores[0] : stores.find((s) => s.id === storeId)
    if (!store) return null
    const items = await deps.catalog()
    const before = store.priceSource
    const reference = deps.canQuoteLive ? stores.find(deps.canQuoteLive) : undefined
    const prices = await deps.quotePrices(store, items, reference)
    if (store.priceSource !== before) await deps.saveStore?.(zip, store)
    return { storeId: store.id, items, prices }
  }
  // The store, its prices and the corpus a plan request needs; null when the store isn't near the ZIP.
  const planInput = async (request: PlanRequest): Promise<PlanInput | null> => {
    const [priced, recipes] = await Promise.all([storePrices(request.settings.zip, request.settings.storeId), deps.recipes(request.courses)])
    if (!priced) return null
    return { request, recipes, catalog: new Map(priced.items.map((i) => [i.id, i])), prices: priced.prices, storeId: priced.storeId }
  }
  const noStore = (s: Settings) => (s.storeId ? `Store ${s.storeId} is not near ${s.zip}` : `No stores near ${s.zip}`)

  app.post('/api/plan', async (c) => {
    const request = parsePlanRequest(await c.req.json().catch(() => fail('body must be JSON')))
    const input = await planInput(request)
    return input ? c.json(planWeek(input)) : c.json({ error: noStore(request.settings) }, 404)
  })

  // Browsers that plan locally fetch the store's prices and the planner's slice of the corpus, then run planner.ts themselves.
  app.get('/api/prices', async (c) => {
    const zip = c.req.query('zip') ?? ''
    if (!/^\d{5}$/.test(zip)) fail('zip must be 5 digits')
    const storeId = c.req.query('storeId') || null
    const priced = await storePrices(zip, storeId)
    if (!priced) return c.json({ error: noStore({ zip, storeId } as Settings) }, 404)
    return c.json({ storeId: priced.storeId, quotes: [...priced.prices.values()] })
  })

  app.get('/api/plan-recipes', compress(), async (c) => c.json(planSlice(await deps.recipes(), Date.now())))

  app.post('/api/swap-options', async (c) => {
    const request = parseSwapRequest(await c.req.json().catch(() => fail('body must be JSON')))
    const input = await planInput(request)
    return input ? c.json(swapOptions(input, request.day, request.replacing)) : c.json({ error: noStore(request.settings) }, 404)
  })

  // One household account shared by every browser that can reach the app; its bearer token stands in for
  // sign-in. The client keeps the token and syncs its state docs.
  const accountOf = async (c: Context): Promise<string | null> => {
    const m = /^Bearer (\S+)$/.exec(c.req.header('authorization') ?? '')
    return m ? deps.accounts.accountFor(m[1]!) : null
  }
  const unauthorized = (c: Context) => c.json({ error: 'Missing or unknown account token' }, 401)
  const tooLarge = (c: Context) => c.json({ error: 'Request body is too large' }, 413)

  app.post('/api/account', async (c) => c.json({ token: await deps.accounts.household() }))

  app.get('/api/state', async (c) => {
    const account = await accountOf(c)
    return account ? c.json({ docs: await deps.accounts.docs(account) }) : unauthorized(c)
  })

  app.put('/api/state/:key', bodyLimit({ maxSize: MAX_DOC_BYTES + 1024, onError: tooLarge }), async (c) => {
    const account = await accountOf(c)
    if (!account) return unauthorized(c)
    const { key, value, baseVersion } = parsePutDoc(c.req.param('key'), await c.req.json().catch(() => fail('body must be JSON')))
    const result = await deps.accounts.put(account, key, value, baseVersion)
    return result.ok ? c.json({ version: result.version }) : c.json(result.doc, 409)
  })

  // ---------- Freezer reminders ----------

  const noPush = (c: Context) => c.json({ error: 'Notifications aren’t set up on this server' }, 503)
  const endpointOf = async (c: Context) => {
    const v: unknown = await c.req.json().catch(() => null)
    return isObj(v) && typeof v.endpoint === 'string' ? v.endpoint : fail('endpoint is required')
  }

  app.get('/api/push/key', (c) => (deps.push?.vapid ? c.json({ key: deps.push.vapid.publicKey }) : noPush(c)))

  app.put('/api/push', bodyLimit({ maxSize: 4096, onError: tooLarge }), async (c) => {
    const account = await accountOf(c)
    if (!account) return unauthorized(c)
    if (!deps.push?.vapid) return noPush(c)
    const { sub, tz } = parsePushSub(await c.req.json().catch(() => fail('body must be JSON')))
    await deps.push.subs.save(account, sub, tz)
    return c.json({ ok: true })
  })

  app.delete('/api/push', async (c) => {
    const account = await accountOf(c)
    if (!account) return unauthorized(c)
    if (!deps.push) return noPush(c)
    await deps.push.subs.remove(account, await endpointOf(c))
    return c.json({ ok: true })
  })

  // Sends this device the reminder it would get for the current week, so a phone can check it works.
  app.post('/api/push/test', async (c) => {
    const account = await accountOf(c)
    if (!account) return unauthorized(c)
    if (!deps.push?.vapid) return noPush(c)
    const sub = await deps.push.subs.get(account, await endpointOf(c))
    if (!sub) return c.json({ error: 'This device isn’t signed up for reminders' }, 404)
    const week = mondayOf(localTime(sub.tz, Date.now()).date)
    const plan = await weekPlan(deps.push.sql, account, week)
    const notice = (plan && freezerNotice(week, plan)) ?? {
      title: 'Reminders are on',
      body: 'On the night of each week’s last dinner, at 8 pm, Radish lists what to put in the freezer.',
      url: '/?tab=grocery',
    }
    const result = await sendPush(sub, notice, deps.push.vapid)
    if (result === 'gone') await deps.push.subs.drop(sub.endpoint)
    return result === 'sent' ? c.json({ ok: true }) : c.json({ error: 'This device’s subscription expired. Turn reminders off and on again.' }, 410)
  })

  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

  return app
}
