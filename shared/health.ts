// What each Health level asks of a dinner and of a week, from NYT's per-serving nutrition and the plate.
//
// Sources, scaled to one dinner (about a third of a 2,000-calorie day):
// - Sodium: FDA Daily Value 2,300 mg a day; the AHA's ideal is 1,500 mg.
// - Saturated fat: under 10% of calories (2020–2025 Dietary Guidelines); FDA Daily Value 20 g a day.
// - Fiber: 14 g per 1,000 calories (Dietary Guidelines), about 9 g for a 650-calorie dinner.
// - Fish twice a week (AHA). Red meat at most three portions a week, processed meat little if any (WCRF).
// - Legumes as the protein several times a week (Harvard Healthy Eating Plate, EAT-Lancet).
// NYT's sugar figure is total sugar, not added sugar, so it says little about a savory dinner and isn't used.
import type { CatalogItem, HealthLevel, ItemId, Macros, Settings } from './domain.ts'
import { type PlateIngredient, plateOf } from './plate.ts'

export interface DinnerLimits {
  maxSodium: number // mg per serving
  maxSatFatShare: number // of calories
  maxCalories: number
  minCalories: number
  minFiber: number // g per serving
}

export interface WeekTargets {
  minFish: number
  maxRed: number
  maxProcessed: number
  minLegume: number
}

export interface HealthRules {
  label: string
  dinner: DinnerLimits | null // null: no limits, and dinners without NYT nutrition still plan
  week: WeekTargets | null
  weight: number // cents-equivalent of one point of nutritionPoints in the planner's objective
}

export const HEALTH: Record<HealthLevel, HealthRules> = {
  any: { label: 'Any', dinner: null, week: null, weight: 0 },
  balanced: {
    label: 'Balanced',
    dinner: { maxSodium: 1500, maxSatFatShare: 0.15, maxCalories: 1100, minCalories: 0, minFiber: 0 },
    week: { minFish: 0, maxRed: 3, maxProcessed: 2, minLegume: 0 },
    weight: 300,
  },
  heart: {
    label: 'Heart-healthy',
    dinner: { maxSodium: 1000, maxSatFatShare: 0.1, maxCalories: 850, minCalories: 0, minFiber: 0 },
    week: { minFish: 2, maxRed: 2, maxProcessed: 0, minLegume: 0 },
    weight: 600,
  },
  dense: {
    label: 'Nutrient-dense',
    dinner: { maxSodium: 900, maxSatFatShare: 0.1, maxCalories: 800, minCalories: 350, minFiber: 6 },
    week: { minFish: 2, maxRed: 1, maxProcessed: 0, minLegume: 2 },
    weight: 900,
  },
}

export const HEALTH_LEVELS = Object.keys(HEALTH) as HealthLevel[]

const satFatShare = (m: Macros) => (m.calories ? (m.satFat * 9) / m.calories : 0)

/** Whether one dinner stays inside its level's per-serving limits. Without NYT's nutrition, nothing vouches for it. */
export function fitsHealth(m: Macros | null, level: HealthLevel): boolean {
  const lim = HEALTH[level].dinner
  if (!lim) return true
  if (!m) return false
  return m.sodium <= lim.maxSodium && satFatShare(m) <= lim.maxSatFatShare && m.calories <= lim.maxCalories && m.calories >= lim.minCalories && m.fiber >= lim.minFiber
}

/**
 * How good a dinner is for you, roughly -6..2.5: fiber and vegetables count for it; sodium past 600 mg,
 * saturated fat past 10% of calories, and calories past 750 count against it.
 */
export function nutritionPoints(m: Macros | null, vegGrams: number): number {
  if (!m) return 0
  const fiber = Math.min(m.fiber / 9, 1.25)
  const veg = Math.min(vegGrams / 150, 1)
  const sodium = Math.min(Math.max(0, m.sodium - 600) / 600, 2)
  const satFat = Math.min(Math.max(0, satFatShare(m) - 0.1) / 0.05, 2)
  const calories = Math.min(Math.max(0, m.calories - 750) / 300, 1)
  return fiber + veg - sodium - satFat - calories
}

// ---------- What a dinner's protein is, for the weekly targets ----------

export type ProteinKind = 'fish' | 'red' | 'processed' | 'legume'

const PROCESSED = /^(bacon|pancetta|prosciutto|ham|italian-sausage|chorizo|mexican-chorizo|kielbasa|chicken-sausage|salami|pepperoni|hot-dogs|andouille|guanciale|mortadella)$/
const RED = /^(ground-beef|lean-ground-beef|.*-steak|beef-.*|short-ribs|brisket|pork-.*|boneless-pork-chops|ground-pork|ground-lamb|lamb-.*|veal-.*|ground-bison)$/
const LEGUME = /^(chickpeas|(cannellini|black|kidney|pinto|butter|refried|navy|great-northern)-beans|.*lentils|split-peas|edamame)$/

/** Grams of the plate's protein part that make a night count: a real portion, or for cured meats about two slices of bacon. */
const COUNTS: Record<ProteinKind, number> = { fish: 40, red: 40, legume: 40, processed: 15 }

function kindOf(item: CatalogItem): ProteinKind | null {
  if (PROCESSED.test(item.id)) return 'processed'
  if (RED.test(item.id)) return 'red'
  if (LEGUME.test(item.id)) return 'legume'
  // Anchovies and fish sauce season a dish; the plate gives them no protein, so they never reach COUNTS.
  if (item.diet === 'fish') return 'fish'
  return null
}

/** Which kinds of protein a dinner serves a real portion of. */
export function proteinKinds(ingredients: PlateIngredient[], catalog: Map<ItemId, CatalogItem>): Set<ProteinKind> {
  const grams = new Map<ProteinKind, number>()
  for (const ing of ingredients) {
    const item = ing.itemId ? catalog.get(ing.itemId) : undefined
    const kind = item && kindOf(item)
    if (kind) grams.set(kind, (grams.get(kind) ?? 0) + plateOf([ing], catalog).protein)
  }
  return new Set([...grams].filter(([k, g]) => g >= COUNTS[k]).map(([k]) => k))
}

/** The week's targets, minus the ones the user's other settings rule out (no fish for a vegetarian). */
export function weekTargets(s: Settings, nights: number): WeekTargets | null {
  const t = HEALTH[s.health].week
  if (!t) return null
  const fishOk = (s.diet === 'anything' || s.diet === 'pescatarian') && !s.allergies.includes('fish') && !s.wontEat.includes('seafood')
  const legumeOk = !s.styles.some((st) => st === 'paleo' || st === 'keto')
  return {
    minFish: fishOk ? Math.min(t.minFish, nights) : 0,
    maxRed: t.maxRed,
    maxProcessed: t.maxProcessed,
    minLegume: legumeOk ? Math.min(t.minLegume, nights) : 0,
  }
}
