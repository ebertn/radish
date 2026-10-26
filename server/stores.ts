// Nearby supermarkets for a ZIP: zippopotam.us for the ZIP centroid, Nominatim for the stores.
// Results are cached per ZIP on disk, so Nominatim sees at most a couple of requests per new ZIP.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Store } from '../shared/domain.ts'

export interface Chain {
  key: string
  match: RegExp // tested against the lowercased store name
  priceIndex: number // shelf prices relative to the national average
  domain: string | null // for the logo
  krogerBanner: string | null // the Kroger Locations API chain name, for Kroger-owned banners
}

const chain = (key: string, match: RegExp, priceIndex: number, domain: string | null, krogerBanner: string | null = null): Chain => ({
  key,
  match,
  priceIndex,
  domain,
  krogerBanner,
})

// Order matters: more specific names first ("smart & final" before "final", "food 4 less" before "food").
export const CHAINS: Chain[] = [
  chain('whole-foods', /whole foods/, 1.3, 'wholefoodsmarket.com'),
  chain('erewhon', /erewhon/, 1.8, 'erewhon.com'),
  chain('bristol-farms', /bristol farms/, 1.45, 'bristolfarms.com'),
  chain('gelsons', /gelson/, 1.5, 'gelsons.com'),
  chain('sprouts', /sprouts/, 1.12, 'sprouts.com'),
  chain('trader-joes', /trader joe/, 0.92, 'traderjoes.com'),
  chain('smart-and-final', /smart (&|and) final/, 0.88, 'smartandfinal.com'),
  chain('aldi', /\baldi\b/, 0.8, 'aldi.us'),
  chain('lidl', /\blidl\b/, 0.82, 'lidl.com'),
  chain('walmart', /walmart/, 0.85, 'walmart.com'),
  chain('target', /\btarget\b/, 0.95, 'target.com'),
  chain('costco', /costco/, 0.82, 'costco.com'),
  chain('99-ranch', /99 ranch/, 0.95, '99ranch.com'),
  chain('h-mart', /\bh ?mart\b/, 1.0, 'hmart.com'),
  chain('mitsuwa', /mitsuwa/, 1.2, 'mitsuwa.com'),
  chain('grocery-outlet', /grocery outlet/, 0.75, 'groceryoutlet.com'),
  chain('winco', /winco/, 0.82, 'wincofoods.com'),
  chain('save-a-lot', /save a lot/, 0.85, 'savealot.com'),
  chain('the-fresh-market', /the fresh market/, 1.3, 'thefreshmarket.com'),
  chain('natural-grocers', /natural grocers/, 1.2, 'naturalgrocers.com'),
  // Albertsons Companies
  chain('vons', /\bvons\b/, 1.08, 'vons.com'),
  chain('safeway', /safeway/, 1.08, 'safeway.com'),
  chain('albertsons', /albertsons/, 1.08, 'albertsons.com'),
  chain('pavilions', /pavilions/, 1.15, 'pavilions.com'),
  chain('jewel-osco', /jewel/, 1.08, 'jewelosco.com'),
  chain('acme', /\bacme\b/, 1.08, 'acmemarkets.com'),
  // Kroger banners
  chain('food-4-less', /food ?(4|for) ?less/, 0.88, 'food4less.com', 'FOOD 4 LESS'),
  chain('foods-co', /foods co\b/, 0.88, 'foodsco.net', 'FOODS CO'),
  chain('ralphs', /ralphs/, 1.0, 'ralphs.com', 'RALPHS'),
  chain('fred-meyer', /fred meyer/, 1.0, 'fredmeyer.com', 'FRED MEYER'),
  chain('king-soopers', /king soopers/, 1.0, 'kingsoopers.com', 'KING SOOPERS'),
  chain('smiths', /smith s\b/, 1.0, 'smithsfoodanddrug.com', 'SMITHS'),
  chain('frys', /fry s\b/, 0.98, 'frysfood.com', 'FRYS'),
  chain('qfc', /\bqfc\b/, 1.08, 'qfc.com', 'QFC'),
  chain('harris-teeter', /harris teeter/, 1.1, 'harristeeter.com', 'HARRIS TEETER'),
  chain('dillons', /dillons/, 0.98, 'dillons.com', 'DILLONS'),
  chain('marianos', /mariano/, 1.08, 'marianos.com', 'MARIANOS'),
  chain('pick-n-save', /pick n save/, 1.0, 'picknsave.com', 'PICK N SAVE'),
  chain('city-market', /city market/, 1.02, 'citymarket.com', 'CITY MARKET'),
  chain('kroger', /kroger/, 1.0, 'kroger.com', 'KROGER'),
  // Other regionals
  chain('publix', /publix/, 1.05, 'publix.com'),
  chain('heb', /\bh e b\b|\bheb\b/, 0.9, 'heb.com'),
  chain('meijer', /meijer/, 0.92, 'meijer.com'),
  chain('wegmans', /wegmans/, 1.05, 'wegmans.com'),
  chain('stop-and-shop', /stop (&|and) shop/, 1.08, 'stopandshop.com'),
  chain('food-lion', /food lion/, 0.95, 'foodlion.com'),
  chain('hy-vee', /hy ?vee/, 1.0, 'hy-vee.com'),
  chain('shoprite', /shop ?rite/, 1.0, 'shoprite.com'),
  chain('market-basket', /market basket/, 0.9, 'shopmarketbasket.com'),
  chain('giant', /^giant\b/, 1.05, 'giantfood.com'),
]

export const DEFAULT_PRICE_INDEX = 1.05

// "Trader Joe's" -> "trader joe s", "Smart & Final Extra!" -> "smart & final extra"
const simplify = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9&]+/g, ' ')
    .trim()

export function chainForName(name: string): Chain | null {
  const s = simplify(name)
  return CHAINS.find((c) => c.match.test(s)) ?? null
}

export function chainByKey(key: string): Chain | null {
  return CHAINS.find((c) => c.key === key) ?? null
}

export const priceIndexFor = (store: Store) => chainByKey(store.chain)?.priceIndex ?? DEFAULT_PRICE_INDEX

const logoFor = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=128`

// ---------- Geometry ----------

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

// ---------- Nominatim → Store ----------

// The fields we read from a Nominatim jsonv2 result with addressdetails=1.
export interface NominatimPlace {
  osm_type: string
  osm_id: number
  lat: string
  lon: string
  name?: string
  category?: string
  type?: string
  display_name?: string
  address?: Record<string, string | undefined>
}

// A store as cached: the public Store plus its coordinates, which live price lookups need.
export interface StoreRecord extends Store {
  lat: number
  lon: number
}

export const MAX_STORES = 10

function addressOf(p: NominatimPlace): string {
  const a = p.address ?? {}
  const street = [a.house_number, a.road].filter(Boolean).join(' ')
  const city = a.city ?? a.town ?? a.village ?? a.suburb ?? ''
  const parts = [street, city, [a.state, a.postcode].filter(Boolean).join(' ')].filter(Boolean)
  if (parts.length) return parts.join(', ')
  return (p.display_name ?? '').split(', ').slice(1, 4).join(', ')
}

// Pure: distance, nearest first, one location per chain, independents deduped by name.
export function storesFromPlaces(places: NominatimPlace[], lat: number, lon: number, limit = MAX_STORES): StoreRecord[] {
  const all: StoreRecord[] = []
  for (const p of places) {
    const name = p.name?.trim()
    if (!name) continue
    if (p.category && p.category !== 'shop') continue
    if (p.type && !['supermarket', 'grocery', 'greengrocer'].includes(p.type)) continue
    const plat = Number(p.lat)
    const plon = Number(p.lon)
    if (!Number.isFinite(plat) || !Number.isFinite(plon)) continue
    const c = chainForName(name)
    all.push({
      id: `osm:${p.osm_type}/${p.osm_id}`,
      name,
      chain: c?.key ?? '',
      address: addressOf(p),
      distanceKm: Math.round(haversineKm(lat, lon, plat, plon) * 10) / 10,
      priceSource: 'estimate',
      logo: c?.domain ? logoFor(c.domain) : null,
      lat: plat,
      lon: plon,
    })
  }
  all.sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name))
  const seen = new Set<string>()
  const out: StoreRecord[] = []
  for (const s of all) {
    const key = s.chain || `name:${simplify(s.name)}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
    if (out.length >= limit) break
  }
  return out
}

// ---------- Network ----------

const USER_AGENT = 'TapCook/0.1 (weekly dinner planner; https://github.com/tapcook; dev@tapcook.app)'
const CACHE_DIR = join(process.cwd(), 'data', 'cache', 'stores')
const CACHE_TTL_MS = 30 * 24 * 3600 * 1000

// Nominatim's usage policy: at most one request per second, from the whole process.
let nominatimQueue: Promise<unknown> = Promise.resolve()
let lastNominatimAt = 0
function throttledNominatim<T>(fn: () => Promise<T>): Promise<T> {
  const run = nominatimQueue.then(async () => {
    const wait = lastNominatimAt + 1100 - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    try {
      return await fn()
    } finally {
      lastNominatimAt = Date.now()
    }
  })
  nominatimQueue = run.catch(() => undefined)
  return run
}

export class StoreLookupError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 502,
  ) {
    super(message)
  }
}

async function geocodeZip(zip: string): Promise<{ lat: number; lon: number }> {
  const res = await fetch(`https://api.zippopotam.us/us/${zip}`, { headers: { 'User-Agent': USER_AGENT } })
  if (res.status === 404) throw new StoreLookupError(`Unknown ZIP ${zip}`, 404)
  if (!res.ok) throw new StoreLookupError(`ZIP lookup failed (${res.status})`, 502)
  const body = (await res.json()) as { places?: { latitude: string; longitude: string }[] }
  const place = body.places?.[0]
  if (!place) throw new StoreLookupError(`Unknown ZIP ${zip}`, 404)
  return { lat: Number(place.latitude), lon: Number(place.longitude) }
}

async function searchSupermarkets(lat: number, lon: number, d: number): Promise<NominatimPlace[]> {
  const viewbox = [lon - d, lat + d, lon + d, lat - d].map((n) => n.toFixed(4)).join(',')
  const url =
    'https://nominatim.openstreetmap.org/search?q=supermarket&format=jsonv2&limit=40&bounded=1&addressdetails=1' +
    `&viewbox=${viewbox}`
  return throttledNominatim(async () => {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' } })
    if (!res.ok) throw new StoreLookupError(`Store search failed (${res.status})`, 502)
    return (await res.json()) as NominatimPlace[]
  })
}

const cachePath = (zip: string) => join(CACHE_DIR, `${zip}.json`)

interface CacheFile {
  fetchedAt: number
  stores: StoreRecord[]
}

async function readCache(zip: string): Promise<CacheFile | null> {
  try {
    return JSON.parse(await readFile(cachePath(zip), 'utf8')) as CacheFile
  } catch {
    return null
  }
}

async function writeCache(zip: string, stores: StoreRecord[]): Promise<void> {
  await mkdir(CACHE_DIR, { recursive: true })
  const file: CacheFile = { fetchedAt: Date.now(), stores }
  await writeFile(cachePath(zip), JSON.stringify(file, null, 2))
}

const inflight = new Map<string, Promise<StoreRecord[]>>()

export async function findStores(zip: string): Promise<StoreRecord[]> {
  if (!/^\d{5}$/.test(zip)) throw new StoreLookupError('ZIP must be 5 digits', 400)
  const cached = await readCache(zip)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.stores
  const pending = inflight.get(zip)
  if (pending) return pending
  const task = (async () => {
    const { lat, lon } = await geocodeZip(zip)
    // ~6 km box first; widen once for sparse areas.
    let places = await searchSupermarkets(lat, lon, 0.06)
    let stores = storesFromPlaces(places, lat, lon)
    if (stores.length < 6) {
      places = places.concat(await searchSupermarkets(lat, lon, 0.2))
      stores = storesFromPlaces(places, lat, lon)
    }
    await writeCache(zip, stores)
    return stores
  })()
  inflight.set(zip, task)
  try {
    return await task
  } finally {
    inflight.delete(zip)
  }
}

export async function findStore(zip: string, storeId: string): Promise<StoreRecord | null> {
  const stores = await findStores(zip)
  return stores.find((s) => s.id === storeId) ?? null
}

// Persist a change to one store (e.g. priceSource turning 'live') in the ZIP's cached list.
export async function updateCachedStore(zip: string, store: StoreRecord): Promise<void> {
  const cached = await readCache(zip)
  if (!cached) return
  const i = cached.stores.findIndex((s) => s.id === store.id)
  if (i < 0) return
  cached.stores[i] = store
  await mkdir(CACHE_DIR, { recursive: true })
  await writeFile(cachePath(zip), JSON.stringify(cached, null, 2))
}

export const publicStore = ({ lat: _lat, lon: _lon, ...store }: StoreRecord): Store => store
