import { describe, expect, it } from 'vitest'
import type { CatalogItem, PlanRequest, Recipe, SwapOption, WeekPlan } from '../shared/domain.ts'
import { accountsIn } from './accounts.ts'
import { createApp } from './app.ts'
import { sqlCache } from './db.ts'
import { quotePrices } from './prices.ts'
import { openSqlite } from './sqlite.ts'
import type { StoreRecord } from './stores.ts'

const pasta: CatalogItem = {
  id: 'pasta',
  name: 'Penne',
  aisle: 'Pantry',
  unit: 'g',
  packageSize: 454,
  packageLabel: '1 lb',
  basePrice: 200,
  diet: 'vegan',
  allergens: ['gluten'],
  avoid: [],
  keeping: 'shelf',
  shelfLifeDays: 365,
  staple: false,
  searchTerm: 'penne pasta',
}

const recipe = (id: string): Recipe => ({
  id,
  course: 'main',
  serveWith: [],
  sides: [],
  roundness: 1,
  url: '',
  title: `Pasta ${id}`,
  image: '',
  rating: 4.5,
  ratingCount: 100,
  published: '2025-06-01',
  totalMinutes: 30,
  prepMinutes: null,
  cookMinutes: null,
  cuisine: 'Italian',
  servings: 4,
  ingredients: [{ raw: '1 lb penne', name: 'Penne', amount: 113, unit: 'g', itemId: 'pasta', qtyPerServing: 113 }],
  phases: [],
  equipment: [],
  diet: 'vegan',
  allergens: ['gluten'],
  avoid: [],
  styles: [],
  difficulty: 'Easy',
  cleanup: 'Easy',
  kidFriendly: true,
  macros: null,
})

const store: StoreRecord = {
  id: 'osm:node/1',
  name: "Trader Joe's",
  chain: 'trader-joes',
  address: '1000 Glendon Avenue, Los Angeles, California 90024',
  distanceKm: 0.3,
  priceSource: 'estimate',
  priceIndex: 0.92,
  logo: null,
  lat: 34.06,
  lon: -118.44,
}

const sql = openSqlite(':memory:')
const recipes = [recipe('1'), recipe('2'), recipe('3')]
const app = createApp({
  catalog: async () => [pasta],
  recipes: async () => recipes,
  recipe: async (id) => recipes.find((r) => r.id === id),
  findStores: async (zip) => (zip === '90024' ? [{ ...store }] : []),
  quotePrices: (s, items, ref) => quotePrices({ cache: sqlCache(sql), fillLimit: Infinity }, s, items, ref),
  accounts: accountsIn(sql),
})

const body = (over: Partial<PlanRequest['settings']> = {}): PlanRequest => ({
  weekStart: '2026-10-26',
  owned: [],
  settings: {
    people: 1,
    kidFriendly: false,
    nights: [0, 1],
    maxMinutes: 'any',
    shoppingDay: 'auto',
    budget: 50_00,
    cheapestWeek: false,
    diet: 'anything',
    meatlessNights: 0,
    equipment: [],
    styles: [],
    health: 'any',
    allergies: [],
    wontEat: [],
    customAvoid: [],
    zip: '90024',
    storeId: 'osm:node/1',
    ...over,
  },
})

const post = (b: unknown) => app.request('/api/plan', { method: 'POST', body: JSON.stringify(b), headers: { 'Content-Type': 'application/json' } })

describe('api', () => {
  it('lists stores without coordinates', async () => {
    const res = await app.request('/api/stores?zip=90024')
    expect(res.status).toBe(200)
    const [s] = (await res.json()) as Record<string, unknown>[]
    expect(s).toMatchObject({ id: 'osm:node/1', chain: 'trader-joes' })
    expect(s).not.toHaveProperty('lat')
    expect((await app.request('/api/stores?zip=abc')).status).toBe(400)
  })

  it('plans a week priced at the chosen store', async () => {
    const res = await post(body())
    expect(res.status).toBe(200)
    const plan = (await res.json()) as WeekPlan
    expect(plan.dinners.map((d) => d.day)).toEqual([0, 1])
    // 2 × 113 g fits one 1 lb bag; Trader Joe's index 0.92 × $2.00 = $1.84 → $1.89
    expect(plan.list).toMatchObject([{ itemId: 'pasta', packages: 1, price: 189 }])
    expect(plan.total).toBe(189)
    expect(plan.storeId).toBe('osm:node/1')
  })

  it('uses the nearest store when none is chosen, and 404s for an unknown one', async () => {
    expect(((await (await post(body({ storeId: null }))).json()) as WeekPlan).storeId).toBe('osm:node/1')
    expect((await post(body({ storeId: 'osm:node/999' }))).status).toBe(404)
  })

  it('suggests swaps for one night, priced at the store, and requires the night and the dinner it replaces', async () => {
    const swap = (b: unknown) => app.request('/api/swap-options', { method: 'POST', body: JSON.stringify(b), headers: { 'Content-Type': 'application/json' } })
    const res = await swap({ ...body(), keep: [{ day: 0, recipeId: '1' }], exclude: ['2'], day: 1, replacing: '2' })
    expect(res.status).toBe(200)
    const options = (await res.json()) as SwapOption[]
    expect(options.map((o) => o.recipeId)).toEqual(['3'])
    expect(options[0]).toMatchObject({ kind: 'fit', adds: [], drops: [], totalDelta: 0 })
    expect((await swap({ ...body(), replacing: '2' })).status).toBe(400)
    expect((await swap({ ...body(), day: 1 })).status).toBe(400)
  })

  it('rejects malformed requests', async () => {
    expect((await post({ ...body(), weekStart: '2026-10-27' })).status).toBe(400) // a Tuesday
    expect((await post(body({ diet: 'carnivore' as never }))).status).toBe(400)
    expect((await post(body({ nights: [] }))).status).toBe(400)
    const res = await post(body({ budget: -5 }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'settings.budget must be an integer 0..1000000' })
  })

  it('serves recipes by id', async () => {
    expect(((await (await app.request('/api/recipes/2')).json()) as Recipe).title).toBe('Pasta 2')
    expect((await app.request('/api/recipes/42')).status).toBe(404)
  })
})
