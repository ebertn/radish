import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CatalogItem, Store } from '../shared/domain.ts'
import { sqlCache } from './db.ts'
import { type KrogerProduct, nearestLocation, parseSize, quotePrices, refreshPrices, searchTerms, selectKrogerPrice, shelfPrice } from './prices.ts'
import { openSqlite } from './sqlite.ts'

const env = () => ({ cache: sqlCache(openSqlite(':memory:')), fillLimit: Infinity })

const item = (over: Partial<CatalogItem>): CatalogItem => ({
  id: 'x',
  name: 'X',
  aisle: 'Pantry',
  unit: 'g',
  packageSize: 454,
  packageLabel: '1 lb',
  basePrice: 349,
  diet: 'vegan',
  allergens: [],
  avoid: [],
  keeping: 'shelf',
  shelfLifeDays: 365,
  staple: false,
  searchTerm: 'x',
  ...over,
})

const store = (chain: string): Store => ({
  id: 'osm:node/1',
  name: chain,
  chain,
  address: '10861 Weyburn Avenue, Los Angeles, California 90024',
  distanceKm: 0.3,
  priceSource: 'estimate',
  priceIndex: 1,
  logo: null,
})

describe('estimate', () => {
  it('rounds to a shelf price ending in 9', () => {
    expect(shelfPrice(453.7)).toBe(449)
    expect(shelfPrice(1296)).toBe(1299)
    expect(shelfPrice(349)).toBe(349)
  })

  it('applies the chain price index', async () => {
    const pasta = item({ id: 'pasta', basePrice: 200 })
    const wf = await quotePrices(env(), store('whole-foods'), [pasta]) // 200 × 1.30 = 260
    const tj = await quotePrices(env(), store('trader-joes'), [pasta]) // 200 × 0.92 = 184
    const indie = await quotePrices(env(), store(''), [pasta]) // 200 × 1.05 = 210
    expect(wf.get('pasta')).toEqual({ itemId: 'pasta', price: 259, source: 'estimate' })
    expect(tj.get('pasta')?.price).toBe(189)
    expect(indie.get('pasta')?.price).toBe(209)
  })
})

describe('Kroger parsing and selection', () => {
  it('parses package sizes into base units', () => {
    expect(parseSize('16 oz')).toEqual({ unit: 'g', amount: 16 * 28.3495 })
    expect(parseSize('1/2 gal')?.amount).toBeCloseTo(1892.7, 1)
    expect(parseSize('64 fl oz')).toEqual({ unit: 'ml', amount: 64 * 29.5735 })
    expect(parseSize('12 ct')).toEqual({ unit: 'count', amount: 12 })
    expect(parseSize('6 ct / 12 fl oz')?.amount).toBeCloseTo(6 * 12 * 29.5735)
    expect(parseSize('each')).toEqual({ unit: 'count', amount: 1 })
    expect(parseSize('family size')).toBeNull()
  })

  // Shape recorded from GET /v1/products (fields trimmed).
  const products: KrogerProduct[] = [
    {
      productId: '0001111060903',
      description: 'Kroger® Penne Rigate',
      brand: 'Kroger',
      items: [{ itemId: '0001111060903', size: '16 oz', soldBy: 'UNIT', price: { regular: 1.49, promo: 0 } }],
    },
    {
      productId: '0007680800563',
      description: 'Barilla® Penne Pasta',
      brand: 'Barilla',
      items: [{ itemId: '0007680800563', size: '16 oz', soldBy: 'UNIT', price: { regular: 2.29, promo: 1.25 } }],
    },
    {
      productId: '0001111085900',
      description: 'Kroger® Penne Family Size',
      brand: 'Kroger',
      items: [{ itemId: '0001111085900', size: '48 oz', soldBy: 'UNIT', price: { regular: 3.0, promo: 0 } }],
    },
    {
      productId: '0007680828008',
      description: 'Barilla® Protein+ Penne',
      brand: 'Barilla',
      items: [{ itemId: '0007680828008', size: '14.5 oz', soldBy: 'UNIT', price: { regular: 2.99, promo: 0 } }],
    },
    { productId: 'noprice', items: [{ size: '16 oz', price: { regular: 0, promo: 0 } }] },
  ]

  it('picks the cheapest product of a similar size, using promo prices', () => {
    // The 48 oz bag is cheaper per ounce but too far from a 1 lb package; Barilla on promo at $1.25 wins.
    // 1.25 × 454 g / 453.59 g = 125.1 cents
    expect(selectKrogerPrice(item({ packageSize: 454 }), products)).toBe(125)
  })

  it('scales the price to the catalog package size', () => {
    const only = [products[3]!] // 14.5 oz for $2.99, catalog package 1 lb
    expect(selectKrogerPrice(item({ packageSize: 454 }), only)).toBe(Math.round((299 * 454) / (14.5 * 28.3495)))
  })

  it('prices weighed items per pound', () => {
    const bananas = item({ unit: 'g', packageSize: 907, packageLabel: '2 lb' })
    const weighed: KrogerProduct[] = [{ productId: 'b', items: [{ size: '1 lb', soldBy: 'WEIGHT', price: { regular: 0.69, promo: 0 } }] }]
    expect(selectKrogerPrice(bananas, weighed)).toBe(Math.round((69 * 907) / 453.592))
  })

  it('converts volume sizes for gram items with a density, and rejects incompatible units', () => {
    const oil = item({ unit: 'ml', packageSize: 500 })
    const counted: KrogerProduct[] = [{ productId: 'c', items: [{ size: '12 ct', soldBy: 'UNIT', price: { regular: 3.0 } }] }]
    expect(selectKrogerPrice(oil, counted)).toBeNull()
    const rice = item({ unit: 'g', packageSize: 900, gPerMl: 0.85 })
    const byVolume: KrogerProduct[] = [{ productId: 'r', items: [{ size: '1 qt', soldBy: 'UNIT', price: { regular: 3.0, promo: 0 } }] }]
    expect(selectKrogerPrice(rice, byVolume)).toBe(Math.round((300 * 900) / (946.353 * 0.85)))
  })

  it('reads plain ounces on a liquid as fluid ounces', () => {
    const broth = item({ id: 'broth', unit: 'ml', packageSize: 946, packageLabel: '32 fl oz' })
    const products: KrogerProduct[] = [{ productId: 'b', items: [{ size: '32 oz', soldBy: 'UNIT', price: { regular: 2.49 } }] }]
    // 32 oz ≈ 907 ml, scaled to the 946 ml package: $2.49 × 946 / 907 = $2.60.
    expect(selectKrogerPrice(broth, products)).toBe(260)
  })

  it('searches the plain name when the specific term finds nothing', () => {
    expect(searchTerms(item({ name: 'Large eggs', searchTerm: 'large eggs dozen' }))).toEqual(['large eggs dozen', 'large eggs', 'eggs'])
  })

  it('chooses the Kroger location nearest the store', () => {
    const locs = [
      { locationId: '70300022', geolocation: { latitude: 34.05, longitude: -118.45 } },
      { locationId: '70300720', geolocation: { latitude: 34.062, longitude: -118.444 } },
    ]
    expect(nearestLocation(locs, 34.0635, -118.4441)?.locationId).toBe('70300720')
  })
})

describe('live prices', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('falls back to estimates when the API fails, and keeps priceSource estimate', async () => {
    vi.stubEnv('KROGER_CLIENT_ID', 'id')
    vi.stubEnv('KROGER_CLIENT_SECRET', 'secret')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const s = store('ralphs')
    const quotes = await quotePrices(env(), s, [item({ id: 'pasta', basePrice: 200 })])
    expect(quotes.get('pasta')).toEqual({ itemId: 'pasta', price: 199, source: 'estimate' })
    expect(s.priceSource).toBe('estimate')
  })

  it('anchors estimates for other chains to the live price at a nearby Kroger banner', async () => {
    vi.stubEnv('KROGER_CLIENT_ID', 'id')
    vi.stubEnv('KROGER_CLIENT_SECRET', 'secret')
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/oauth2/token')) return json({ access_token: 't', expires_in: 1800 })
        if (url.includes('/locations')) return json({ data: [{ locationId: 'TEST-CALIBRATE' }] })
        return json({ data: [{ productId: 'p', items: [{ size: '16 oz', price: { regular: 2.99, promo: 0 } }] }] })
      }),
    )
    const ralphs = { ...store('ralphs'), id: 'test:calibrate-ralphs' }
    const wholeFoods = { ...store('whole-foods'), id: 'test:calibrate-wf' }
    // basePrice 200 alone would estimate $2.59 at Whole Foods; Ralphs' live $2.99 × 1.30 = $3.887 wins.
    const quotes = await quotePrices(env(), wholeFoods, [item({ id: 'pasta', basePrice: 200 })], ralphs)
    expect(quotes.get('pasta')).toEqual({ itemId: 'pasta', price: 389, source: 'estimate' })
    expect(wholeFoods.priceSource).toBe('estimate')
  })

  it('on Workers, quotes only cached prices and leaves fetching them to refreshPrices', async () => {
    vi.stubEnv('KROGER_CLIENT_ID', 'id')
    vi.stubEnv('KROGER_CLIENT_SECRET', 'secret')
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
    const products = vi.fn(() => json({ data: [{ productId: 'p', items: [{ size: '16 oz', price: { regular: 2.99, promo: 0 } }] }] }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/oauth2/token')) return json({ access_token: 't', expires_in: 1800 })
        if (url.includes('/locations')) return json({ data: [{ locationId: 'TEST-WORKER' }] })
        return products()
      }),
    )
    const worker = { cache: sqlCache(openSqlite(':memory:')), fillLimit: 0 }
    const items = ['a', 'b', 'c'].map((id) => item({ id, basePrice: 200 }))
    const s = { ...store('ralphs'), id: 'test:worker-ralphs' }

    expect((await quotePrices(worker, s, items)).get('a')?.source).toBe('estimate')
    expect(products).not.toHaveBeenCalled()

    // Two items per run: the first run takes two, the next the last one, and a third finds nothing due.
    expect(await refreshPrices(worker.cache, items, 2)).toBe(2)
    expect(await refreshPrices(worker.cache, items, 2)).toBe(1)
    expect(await refreshPrices(worker.cache, items, 2)).toBe(0)
    expect(products).toHaveBeenCalledTimes(3)

    const quotes = await quotePrices(worker, s, items)
    expect([...quotes.values()].map((q) => [q.itemId, q.price, q.source])).toEqual([
      ['a', 299, 'live'],
      ['b', 299, 'live'],
      ['c', 299, 'live'],
    ])
    expect(s.priceSource).toBe('live')
  })

  it('does not call the API for non-Kroger stores', async () => {
    vi.stubEnv('KROGER_CLIENT_ID', 'id')
    vi.stubEnv('KROGER_CLIENT_SECRET', 'secret')
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    await quotePrices(env(), store('vons'), [item({})])
    expect(f).not.toHaveBeenCalled()
  })
})
