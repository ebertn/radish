// Package prices for one store: an estimate from the chain's price index, or live Kroger prices
// for Kroger banners when API credentials are configured.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CatalogItem, Cents, ItemId, PriceQuote, Store } from '../shared/domain.ts'
import { chainByKey, haversineKm, priceIndexFor } from './stores.ts'

// ---------- Estimate ----------

// A shelf price ending in 9 cents, nearest to `cents`: 453.7 -> 449, 1296 -> 1299.
export function shelfPrice(cents: number): Cents {
  return Math.max(29, Math.round((cents - 9) / 10) * 10 + 9)
}

export function estimateQuote(store: Store, item: CatalogItem): PriceQuote {
  return { itemId: item.id, price: shelfPrice(item.basePrice * priceIndexFor(store)), source: 'estimate' }
}

// ---------- Kroger product parsing and selection (pure) ----------

// Shapes from https://developer.kroger.com/api-products/api/product-api-public (fields we read).
export interface KrogerProduct {
  productId: string
  description?: string
  brand?: string
  items?: {
    itemId?: string
    size?: string
    soldBy?: string // "UNIT" | "WEIGHT"
    price?: { regular?: number; promo?: number } // dollars; promo is 0 when there is none
  }[]
}

export interface KrogerLocation {
  locationId: string
  chain?: string
  name?: string
  address?: { addressLine1?: string; city?: string; state?: string; zipCode?: string }
  geolocation?: { latitude?: number; longitude?: number }
}

const G_PER: Record<string, number> = { g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.3495, lb: 453.592, lbs: 453.592 }
const ML_PER: Record<string, number> = {
  ml: 1,
  l: 1000,
  lt: 1000,
  liter: 1000,
  'fl oz': 29.5735,
  floz: 29.5735,
  pt: 473.176,
  pint: 473.176,
  qt: 946.353,
  quart: 946.353,
  gal: 3785.41,
  gallon: 3785.41,
}
const COUNT_WORDS = new Set(['ct', 'count', 'each', 'ea', 'pk', 'pack', 'pc', 'pcs', 'bunch', 'head'])

export type Measure = { unit: 'g' | 'ml' | 'count'; amount: number }

const parseNumber = (s: string): number => {
  const frac = /^(\d+)\/(\d+)$/.exec(s)
  if (frac) return Number(frac[1]) / Number(frac[2])
  return Number(s)
}

// "16 oz", "1/2 gal", "64 fl oz", "12 ct", "2 lb", "1.5 L", "each". Multipacks like "6 ct / 12 fl oz" use the total.
export function parseSize(size: string | undefined): Measure | null {
  if (!size) return null
  const s = size.toLowerCase().replace(/\s+/g, ' ').trim()
  if (s === 'each' || s === 'ea') return { unit: 'count', amount: 1 }
  const multi = /^(\d+) ?(?:ct|pk|pack|count)\s*\/\s*(.+)$/.exec(s)
  if (multi) {
    const inner = parseSize(multi[2])
    return inner ? { unit: inner.unit, amount: inner.amount * Number(multi[1]) } : null
  }
  const m = /^(\d+(?:\.\d+)?|\d+\/\d+)\s*(fl\.? ?oz|[a-z]+)\.?$/.exec(s)
  if (!m) return null
  const n = parseNumber(m[1]!)
  const unit = m[2]!.replace(/\./g, '').replace(/^fl ?oz$/, 'fl oz')
  if (!Number.isFinite(n) || n <= 0) return null
  if (unit in G_PER) return { unit: 'g', amount: n * G_PER[unit]! }
  if (unit in ML_PER) return { unit: 'ml', amount: n * ML_PER[unit]! }
  if (COUNT_WORDS.has(unit)) return { unit: 'count', amount: n }
  return null
}

// Express a measured size in the catalog item's base unit, using its density/piece weight when needed.
function inItemUnit(m: Measure, item: CatalogItem): number | null {
  if (m.unit === item.unit) return m.amount
  if (item.unit === 'g' && m.unit === 'ml' && item.gPerMl) return m.amount * item.gPerMl
  // Kroger labels liquids in plain ounces ("32 oz" broth), so a weight reads as water-dense volume.
  if (item.unit === 'ml' && m.unit === 'g') return m.amount / (item.gPerMl ?? 1)
  if (item.unit === 'g' && m.unit === 'count' && item.gPerCount) return m.amount * item.gPerCount
  if (item.unit === 'count' && m.unit === 'g' && item.gPerCount) return m.amount / item.gPerCount
  return null
}

// Sizes within this factor of the catalog package count as "close".
const SIZE_TOLERANCE = 2

// Cheapest product whose size is close to the catalog package, priced per catalog package.
export function selectKrogerPrice(item: CatalogItem, products: KrogerProduct[]): Cents | null {
  let best: number | null = null
  for (const p of products) {
    for (const it of p.items ?? []) {
      const dollars = it.price?.promo && it.price.promo > 0 ? Math.min(it.price.promo, it.price.regular ?? Infinity) : it.price?.regular
      if (!dollars || dollars <= 0) continue
      // Weighed produce/meat is priced per pound.
      const measure = it.soldBy === 'WEIGHT' ? { unit: 'g' as const, amount: G_PER.lb! } : parseSize(it.size)
      if (!measure) continue
      const amount = inItemUnit(measure, item)
      if (!amount) continue
      const ratio = amount / item.packageSize
      // A per-pound price scales to any amount; a packaged product has to be about the right size.
      if (it.soldBy !== 'WEIGHT' && (ratio < 1 / SIZE_TOLERANCE || ratio > SIZE_TOLERANCE)) continue
      const cents = (dollars * 100 * item.packageSize) / amount
      if (best === null || cents < best) best = cents
    }
  }
  return best === null ? null : Math.round(best)
}

export function nearestLocation(locations: KrogerLocation[], lat: number | undefined, lon: number | undefined): KrogerLocation | null {
  if (!locations.length) return null
  if (lat === undefined || lon === undefined) return locations[0]!
  let best: KrogerLocation | null = null
  let bestKm = Infinity
  for (const l of locations) {
    const la = l.geolocation?.latitude
    const lo = l.geolocation?.longitude
    if (la === undefined || lo === undefined) continue
    const km = haversineKm(lat, lon, la, lo)
    if (km < bestKm) {
      best = l
      bestKm = km
    }
  }
  return best ?? locations[0]!
}

// ---------- Kroger API client ----------

const KROGER = 'https://api.kroger.com/v1'
const CACHE_DIR = join(process.cwd(), 'data', 'cache', 'prices')
const DAY_MS = 24 * 3600 * 1000

let token: { value: string; expiresAt: number } | null = null

async function krogerToken(id: string, secret: string): Promise<string> {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value
  const res = await fetch(`${KROGER}/connect/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials&scope=product.compact',
  })
  if (!res.ok) throw new Error(`Kroger token ${res.status}`)
  const body = (await res.json()) as { access_token: string; expires_in: number }
  token = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 }
  return token.value
}

async function krogerGet<T>(path: string, params: Record<string, string>, bearer: string): Promise<T> {
  const res = await fetch(`${KROGER}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`Kroger ${path} ${res.status}`)
  return (await res.json()) as T
}

type LiveStore = Store & { lat?: number; lon?: number }

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T
  } catch {
    return null
  }
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(CACHE_DIR, { recursive: true })
  await writeFile(file, JSON.stringify(value))
}

async function krogerLocationId(store: LiveStore, banner: string, bearer: string): Promise<string | null> {
  const file = join(CACHE_DIR, `location-${store.id.replace(/[^a-z0-9]+/gi, '_')}.json`)
  const cached = await readJson<{ locationId: string | null; at: number }>(file)
  if (cached && Date.now() - cached.at < 30 * DAY_MS) return cached.locationId
  const zip = /\b(\d{5})\b(?!.*\d{5})/.exec(store.address)?.[1]
  const near: Record<string, string> = zip
    ? { 'filter.zipCode.near': zip }
    : store.lat !== undefined && store.lon !== undefined
      ? { 'filter.latLong.near': `${store.lat},${store.lon}` }
      : {}
  if (!Object.keys(near).length) return null
  let { data } = await krogerGet<{ data: KrogerLocation[] }>('/locations', { ...near, 'filter.chain': banner, 'filter.limit': '10' }, bearer)
  if (!data.length) ({ data } = await krogerGet<{ data: KrogerLocation[] }>('/locations', { ...near, 'filter.limit': '10' }, bearer))
  const locationId = nearestLocation(data, store.lat, store.lon)?.locationId ?? null
  await writeJson(file, { locationId, at: Date.now() })
  return locationId
}

type PriceCache = Record<ItemId, { price: Cents | null; at: number }>

// Kroger search matches every word, so "large eggs dozen" finds nothing while "eggs" works.
// Try the specific term first, then the shopping-list name, then its last word.
export function searchTerms(item: CatalogItem): string[] {
  const name = item.name.toLowerCase().replace(/\(.*?\)/g, '').replace(/,.*$/, '').trim()
  const last = name.split(/\s+/).at(-1) ?? ''
  return [...new Set([item.searchTerm, ...[name, last].filter((t) => t.length > 2)])]
}

async function mapLimit<T>(xs: T[], limit: number, fn: (x: T) => Promise<void>): Promise<void> {
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, xs.length) }, async () => {
      while (next < xs.length) await fn(xs[next++]!)
    }),
  )
}

async function liveQuotes(store: LiveStore, banner: string, items: CatalogItem[], id: string, secret: string): Promise<Map<ItemId, Cents>> {
  const out = new Map<ItemId, Cents>()
  const bearer = await krogerToken(id, secret)
  const locationId = await krogerLocationId(store, banner, bearer)
  if (!locationId) return out
  const file = join(CACHE_DIR, `kroger-${locationId}.json`)
  const cache = (await readJson<PriceCache>(file)) ?? {}
  const now = Date.now()
  const stale = items.filter((it) => !(cache[it.id] && now - cache[it.id]!.at < DAY_MS))
  await mapLimit(stale, 8, async (item) => {
    try {
      let price: Cents | null = null
      for (const term of searchTerms(item)) {
        const { data } = await krogerGet<{ data: KrogerProduct[] }>(
          '/products',
          { 'filter.term': term, 'filter.locationId': locationId, 'filter.limit': '10' },
          bearer,
        )
        price = selectKrogerPrice(item, data)
        if (price !== null) break
      }
      cache[item.id] = { price, at: Date.now() }
    } catch {
      // Not cached: retried on the next plan; this item falls back to the estimate.
    }
  })
  if (stale.length) await writeJson(file, cache)
  for (const it of items) {
    const c = cache[it.id]
    if (c?.price != null && now - c.at < DAY_MS) out.set(it.id, c.price)
  }
  return out
}

// ---------- Entry point ----------

const krogerCredentials = () => {
  const id = process.env.KROGER_CLIENT_ID
  const secret = process.env.KROGER_CLIENT_SECRET
  return id && secret ? { id, secret } : null
}

export const canQuoteLive = (store: Store): boolean => Boolean(krogerCredentials() && chainByKey(store.chain)?.krogerBanner)

async function tryLiveQuotes(store: LiveStore, items: CatalogItem[]): Promise<Map<ItemId, Cents>> {
  const banner = chainByKey(store.chain)?.krogerBanner
  const creds = krogerCredentials()
  if (!banner || !creds) return new Map()
  // A cold cache takes about a minute to fill. Wait briefly, then plan with estimates while the fill finishes
  // in the background; the next plan gets live prices. One fill per store at a time.
  let fill = inFlight.get(store.id)
  if (!fill) {
    fill = liveQuotes(store, banner, items, creds.id, creds.secret)
      .catch((err) => {
        console.warn(`live prices unavailable for ${store.name}: ${(err as Error).message}`)
        return new Map<ItemId, Cents>()
      })
      .finally(() => inFlight.delete(store.id))
    inFlight.set(store.id, fill)
  }
  const timeout = new Promise<Map<ItemId, Cents>>((resolve) => setTimeout(() => resolve(new Map()), LIVE_WAIT_MS).unref())
  return Promise.race([fill, timeout])
}

const LIVE_WAIT_MS = Number(process.env.LIVE_WAIT_MS ?? 5000)
const inFlight = new Map<string, Promise<Map<ItemId, Cents>>>()

// Sets store.priceSource to 'live' when at least one quote came from the live API.
// For a store without live prices, `reference` (a nearby Kroger banner) anchors the estimate to today's
// shelf prices: its live price scaled by the ratio of the two chains' price indexes.
export async function quotePrices(store: LiveStore, items: CatalogItem[], reference?: LiveStore): Promise<Map<ItemId, PriceQuote>> {
  const quotes = new Map<ItemId, PriceQuote>()
  for (const item of items) quotes.set(item.id, estimateQuote(store, item))

  const live = await tryLiveQuotes(store, items)
  for (const [itemId, price] of live) quotes.set(itemId, { itemId, price, source: 'live' })
  store.priceSource = live.size > 0 ? 'live' : 'estimate'

  if (live.size === 0 && reference && reference.id !== store.id) {
    const ratio = priceIndexFor(store) / priceIndexFor(reference)
    for (const [itemId, price] of await tryLiveQuotes(reference, items)) {
      quotes.set(itemId, { itemId, price: shelfPrice(price * ratio), source: 'estimate' })
    }
  }
  return quotes
}
