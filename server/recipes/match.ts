// Ingredient name -> catalog item, and recipe amount -> the item's base unit.
import type { CatalogItem, ItemId } from '../../shared/domain.ts'
import { ALIASES } from './aliases.ts'
import { unitInfo } from './ingredient.ts'

// Words dropped before matching: prep, sizes, and qualifiers that never pick a different product.
const NOISE = new Set(
  `a an the of for to and or with into in about plus more as needed taste serving garnish optional fresh freshly
  chopped minced diced sliced thinly finely coarsely roughly grated shredded crumbled torn cubed halved
  quartered peeled trimmed toasted beaten softened melted packed rinsed drained picked smashed cut lightly very
  large medium small big extra good quality best organic homemade store bought store-bought preferably such
  like ripe firm room temperature cold warm hot-water bite size bite-size inch pieces piece divided
  separated plain about scant heaping generous little few handful`.split(/\s+/),
)

function singular(w: string): string {
  if (w.length <= 3 || /(?:ss|us|is|ous)$/.test(w)) return w
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`
  if (w.endsWith('oes')) return w.slice(0, -2)
  if (w.endsWith('ves') && !/(?:olives|chives|cloves)$/.test(w)) return `${w.slice(0, -3)}f`
  if (/(?:ches|shes|xes)$/.test(w)) return w.slice(0, -2)
  return w.endsWith('s') ? w.slice(0, -1) : w
}

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    // How it's packed, not what it is: \"oil-packed anchovies\" and \"tuna in olive oil\" are fish, not oil.
    .replace(/\boil[- ]packed\b|\b(?:packed )?in (?:olive )?oil\b/g, ' ')
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !NOISE.has(w))
    .map(singular)
}

// Matched on purpose to no item: water, ice. Not bought, not counted as a miss.
export const NOTHING = 'nothing' as const

export interface Matcher {
  match(name: string): CatalogItem | typeof NOTHING | null
  unknownAliasTargets: string[]
}

// Explicit aliases win over phrases generated from the catalog (id, name, search term).
// A null alias claims its words for "no item" (water, ice). Longest phrase wins; ties go to the earliest.
export function buildMatcher(catalog: CatalogItem[]): Matcher {
  const byId = new Map(catalog.map((i) => [i.id, i]))
  const phrases = new Map<string, ItemId | null>()
  const add = (phrase: string, id: ItemId | null, override: boolean) => {
    const key = tokens(phrase).join(' ')
    if (key && (override || !phrases.has(key))) phrases.set(key, id)
  }
  for (const item of catalog) add(item.id.replace(/-/g, ' '), item.id, false)
  for (const item of catalog) add(item.name.split(',')[0]!, item.id, false)
  for (const item of catalog) add(item.searchTerm, item.id, false)
  const unknownAliasTargets: string[] = []
  for (const [phrase, id] of Object.entries(ALIASES)) {
    if (id !== null && !byId.has(id)) {
      unknownAliasTargets.push(id)
      continue
    }
    add(phrase, id, true)
  }
  const maxLen = Math.max(...[...phrases.keys()].map((k) => k.split(' ').length))

  return {
    unknownAliasTargets: [...new Set(unknownAliasTargets)],
    match(name) {
      const t = tokens(name)
      for (let len = Math.min(maxLen, t.length); len > 0; len--) {
        for (let i = 0; i + len <= t.length; i++) {
          const key = t.slice(i, i + len).join(' ')
          if (!phrases.has(key)) continue
          const id = phrases.get(key)
          return id ? byId.get(id)! : NOTHING
        }
      }
      return null
    },
  }
}

// ---------- Amount -> base unit ----------

// Juice or chopped volume one counted item yields, when the catalog gives no density (ml per count).
const ML_PER_COUNT: Record<string, number> = {
  lemon: 45, lime: 30, orange: 80, cilantro: 240, parsley: 240, dill: 120, mint: 120, basil: 120, chives: 60,
  thyme: 30, rosemary: 30, sage: 30, scallions: 30, kale: 1400, 'lacinato-kale': 1400, 'swiss-chard': 1200,
  romaine: 1400, cucumber: 300, 'persian-cucumber': 120, avocado: 200, corn: 150, leek: 240, fennel: 480,
  'red-bell-pepper': 240, 'yellow-bell-pepper': 240, 'green-bell-pepper': 240, jalapeno: 30, poblano: 180,
  apple: 240, mango: 250, broccolini: 400, lemongrass: 30, 'serrano-chile': 15,
  oregano: 30, tarragon: 30, radicchio: 1000, 'iceberg-lettuce': 1400, watercress: 500, 'collard-greens': 1400,
  pineapple: 700, peach: 240,
}
// Fraction of one counted item ("4 sprigs thyme" of a bunch, "1 wedge lemon").
const PART_OF_COUNT: Record<string, number> = { sprig: 0.06, leaf: 0.04, wedge: 0.125, slice: 0.1, stalk: 0.1, strip: 0.1 }
const CAN_G = 425
const CAN_ML = 400
const STICK_G = 113
const DEFAULT_G_PER_ML = 0.6
const DEFAULT_G_PER_COUNT = 100

export interface Converted {
  qty: number
  fallback: boolean // used a default density or piece weight, not the item's own
}

// `amount` is per serving in `unit`; returns the same amount in item.unit.
export function toBaseQty(item: CatalogItem, amount: number | null, unit: string): Converted {
  if (amount === null) return { qty: 0, fallback: false }
  const { dim, base } = unitInfo(unit)
  const q = amount * base // ml, g, or pieces
  const gPerMl = item.gPerMl
  if (item.unit === 'g') {
    if (dim === 'weight') return { qty: q, fallback: false }
    if (dim === 'volume') return { qty: q * (gPerMl ?? DEFAULT_G_PER_ML), fallback: gPerMl === undefined }
    if (unit === 'can') return { qty: q * CAN_G, fallback: false }
    if (unit === 'stick') return { qty: q * STICK_G, fallback: false }
    if (unit === 'package' || unit === 'bag' || unit === 'box') return { qty: q * item.packageSize, fallback: false }
    if (item.gPerCount !== undefined) {
      // A slice of bacon, ham, cheese, or sandwich bread is one piece: gPerCount already weighs one slice.
      // A slice of a lemon, onion, or loaf is a part of one.
      const onePiece = (unit === 'slice' || unit === 'strip') && item.aisle !== 'Produce' && item.gPerCount < 100
      return { qty: q * item.gPerCount * (onePiece ? 1 : (PART_OF_COUNT[unit] ?? 1)), fallback: false }
    }
    return { qty: q * Math.min(item.packageSize, DEFAULT_G_PER_COUNT), fallback: true }
  }
  if (item.unit === 'ml') {
    if (dim === 'volume') return { qty: q, fallback: false }
    if (dim === 'weight') return { qty: q / (gPerMl ?? 1), fallback: gPerMl === undefined }
    if (unit === 'can') return { qty: q * CAN_ML, fallback: false }
    if (unit === 'stick') return { qty: q * (STICK_G / (gPerMl ?? 0.91)), fallback: false }
    return { qty: q * item.packageSize, fallback: unit === '' }
  }
  // Counted items.
  if (dim === 'count') return { qty: q * (PART_OF_COUNT[unit] ?? 1), fallback: false }
  const mlPer = ML_PER_COUNT[item.id] ?? (item.gPerCount && gPerMl ? item.gPerCount / gPerMl : undefined)
  if (dim === 'volume') return { qty: q / (mlPer ?? 240), fallback: mlPer === undefined }
  const gPer = item.gPerCount ?? (mlPer && gPerMl ? mlPer * gPerMl : undefined)
  return { qty: q / (gPer ?? DEFAULT_G_PER_COUNT), fallback: gPer === undefined }
}
