// Plans a week of dinners: hard filters, then greedy construction and seeded local search over
// one-dinner swaps. Pure: everything it needs is in the input.

import { fitsHealth, HEALTH, nutritionPoints, proteinKinds, weekTargets } from '../shared/health.ts'
import { plateOf } from '../shared/plate.ts'
import { countedName, formatAmount } from '../shared/quantity.ts'
import { BASICS } from './basics.ts'
import type {
  Aisle,
  CatalogItem,
  Cents,
  ItemId,
  Leftover,
  ListLine,
  PlannedDinner,
  PlanRequest,
  PriceQuote,
  PlanRecipe,
  Recipe,
  RecipeId,
  Settings,
  SwapOption,
  WeekPlan,
  Weekday,
} from '../shared/domain.ts'

export interface PlanInput {
  request: PlanRequest
  recipes: PlanRecipe[]
  catalog: Map<ItemId, CatalogItem>
  prices: Map<ItemId, PriceQuote>
  storeId: string
}

// ---------- Objective weights (cents-equivalent) ----------

const PRIOR_RATING = 4.0 // the corpus floor; few ratings pull a recipe toward it
const PRIOR_COUNT = 25
const CENTS_PER_STAR = 1500 // 0.1 adjusted star on one dinner is worth $1.50 of the score
const JITTER = 200 // per-recipe seeded noise so different weeks get different plans
const CUISINE_REPEAT = 300
// A main ingredient's nth dinner in a week, from the second on. Two dinners off one pack of chicken is good
// reuse and costs nothing; a third starts to feel samey, a fourth is too many.
const PROTEIN_REPEAT = [0, 800, 3000]
// Echoes of the weeks around this one, scaled by RECENT_DECAY[weeksAway - 1]: the same main ingredient, the
// same side, or the very same dish.
const HERO_RECENT = 450
const SIDE_RECENT = 350
const DISH_RECENT = 2500
const RECENT_DECAY = [1, 0.6, 0.35, 0.2]
// A whole dish is remembered longer than an ingredient.
const DISH_DECAY = [1, 1, 1, 0.7, 0.5, 0.3]
// Grams of protein food per serving (shared/plate.ts) that make an item the main ingredient: about one egg.
const HERO_MIN_PROTEIN = 40
// A dish format's (pasta, tacos, soup) 2nd, 3rd and later dinners in a week. Steep after two, so swaps that
// reuse the cart's spaghetti can't stack up a week of pasta.
const DISH_REPEAT = [400, 1500, 4000]
// Rice twice a week is normal; the same NYT side recipe or protein side twice is the same dish twice.
const BASIC_REPEAT = 250
const SIDE_REPEAT = 2500
// A plate with a protein, a vegetable and a starch beats a two-part one by up to this much ($3 of the score); every candidate is a full dinner already.
const ROUNDNESS_WEIGHT = 300

// Dish formats a week shouldn't repeat, matched against the title. Index = format id.
const DISHES: RegExp[] = [
  /\b(pasta|spaghetti|linguine|rigatoni|penne|orecchiette|fusilli|bucatini|fettuccine|pappardelle|ziti|macaroni|lasagna|gnocchi|pastina|orzo)\b/,
  /\brisotto\b/,
  /\b(noodles?|ramen|udon|soba|lo mein|pad thai)\b/,
  /\b(soup|stew|chowder|bisque)\b/,
  /\b(curry|dal|daal|dhal)\b/,
  /\b(tacos?|burritos?|enchiladas?|quesadillas?|fajitas?)\b/,
  /\bsalad\b/,
  /\b(bowls?|fried rice)\b/,
  /\b(frittata|omelet|shakshuka|eggs)\b/,
  /\bchili\b/,
  /\b(burgers?|sandwich(es)?)\b/,
  /\bmeatballs?\b/,
]
// Tofu and tempeh sit in the produce aisle but anchor a dinner like meat does.
/**
 * What you'd call the dinner's main ingredient: the item giving the most protein (chicken, eggs, white beans),
 * else the costliest fresh item (the cabbage in a cabbage pasta). Repeating it is what makes weeks feel samey.
 */
export function heroOf(r: Pick<PlanRecipe, 'ingredients'>, catalog: Map<ItemId, CatalogItem>): ItemId | null {
  let hero: ItemId | null = null
  let best = HERO_MIN_PROTEIN - 1e-9
  for (const ing of r.ingredients) {
    if (!ing.itemId || !catalog.has(ing.itemId)) continue
    const g = plateOf([ing], catalog).protein
    if (g > best) [hero, best] = [ing.itemId, g]
  }
  if (hero) return familyOf(hero)
  let value = 0
  for (const ing of r.ingredients) {
    const item = ing.itemId ? catalog.get(ing.itemId) : undefined
    const v = item && !item.staple ? (ing.qtyPerServing / item.packageSize) * item.basePrice : 0
    if (v > value) [hero, value] = [item!.id, v]
  }
  return hero && familyOf(hero)
}

// Catalog items a diner wouldn't tell apart at dinner: bone-in or boneless, red or brown lentils, black or pinto beans.
const FAMILIES: [RegExp, string][] = [
  [/^(chicken-(breast|thigh|thigh-bone-in|drumsticks|wings)|whole-chicken|ground-chicken|chicken-sausage)$/, 'chicken'],
  [/lentils$/, 'lentils'],
  [/^(cannellini|black|kidney|pinto|butter|refried)-beans$/, 'beans'],
  [/^(ground-beef|lean-ground-beef|.*-steak|beef-.*|short-ribs|brisket)$/, 'beef'],
  [/^(pork-.*|boneless-pork-chops|ground-pork)$/, 'pork'],
  [/^(extra-firm-tofu|silken-tofu)$/, 'tofu'],
  [/^(cod|halibut|tilapia|white-fish)$/, 'white-fish'],
]
const familyOf = (id: ItemId): ItemId => FAMILIES.find(([re]) => re.test(id))?.[1] ?? id
const dishOf = (title: string): number => DISHES.findIndex((re) => re.test(title.toLowerCase()))
// "Italian American Inspired" and "Italian" are one cuisine for variety.
const cuisineKey = (c: string): string => c.trim().toLowerCase().split(/\s+/)[0] ?? ''
// Tuned on 12 real-corpus weeks: shared fresh items per week 1.7 -> 8.4, spoiling leftovers 1.9 -> 3.5, ratings unchanged.
// Ratings barely separate top NYT recipes, so without a direct reuse reward the planner avoids waste by
// picking ingredient-light dinners instead of sharing ingredients.
const WASTE_WEIGHT = 4
const REUSE_BONUS = 150 // per extra dinner that uses a non-staple already in the cart
const OVER_BUDGET = 1e9
// Past the budget each cent over counts this much against the plan, but ratings and variety still count. Pure
// price made every swap in a nearly full week the cheapest pasta again, however many the week had.
const OVER_BUDGET_WEIGHT = 3
const MEATLESS_SHORT = 1e12
// The meatless count is the number of meatless nights, not a floor: each one past it costs this much. Below
// OVER_BUDGET, so when only cheaper meatless dinners fit the budget, the budget wins.
const MEATLESS_EXTRA = 1e8
// Each night a Health level's weekly target misses by (one fish night short, one red-meat night over). Below the
// meatless count and the budget, so asking for 0 meatless nights still gets 0, and the week still fits the budget.
const HEALTH_MISS = 1e6
const RESTARTS = 4
const PRICE_RESTARTS = 8
const MAX_PASSES = 25

export const LEFTOVER_MIN_FRACTION = 0.15

// Share of a leftover's value that is lost: fridge items with a short life spoil, the rest keeps.
export function spoilFactor(item: CatalogItem): number {
  if (item.keeping === 'fridge') return item.shelfLifeDays <= 7 ? 1 : item.shelfLifeDays <= 21 ? 0.5 : 0.2
  return item.keeping === 'freezer' ? 0.1 : 0.05
}

export function adjustedRating(r: Pick<Recipe, 'rating' | 'ratingCount'>): number {
  return (PRIOR_RATING * PRIOR_COUNT + r.rating * r.ratingCount) / (PRIOR_COUNT + r.ratingCount)
}

// ---------- Hard filters ----------

const DIET_OK: Record<Settings['diet'], Recipe['diet'][]> = {
  anything: ['meat', 'fish', 'vegetarian', 'vegan'],
  pescatarian: ['fish', 'vegetarian', 'vegan'],
  vegetarian: ['vegetarian', 'vegan'],
  vegan: ['vegan'],
}

export const isMeatless = (r: PlanRecipe) => r.diet === 'vegetarian' || r.diet === 'vegan'

// Only recipes NYT published within this many years of the week being planned. Measured per week, so a
// recipe ages out on its own without a re-crawl.
export const MAX_RECIPE_AGE_YEARS = 5
export const publishedSince = (weekStart: string) => `${Number(weekStart.slice(0, 4)) - MAX_RECIPE_AGE_YEARS}${weekStart.slice(4)}`

/** Catalog items the user left out by name ("Lemons" from the full ingredient list), so they match however a recipe words them. */
export const avoidedItems = (s: Settings, catalog: Map<ItemId, CatalogItem>): Set<ItemId> => {
  const names = new Set(s.customAvoid.map((t) => t.trim().toLowerCase()))
  return new Set([...catalog.values()].filter((c) => names.has(c.name.toLowerCase())).map((c) => c.id))
}

// Typed words match either number: \"anchovy\" leaves out \"Anchovies\", \"tomatoes\" leaves out \"tomato paste\".
const singular = (text: string) =>
  text.toLowerCase().replace(/\b(\w{2,}?)(ies|oes|s)\b/g, (w, stem: string, end: string) => (/(?:ss|us)$/.test(w) ? w : end === 'ies' ? `${stem}y` : end === 'oes' ? `${stem}o` : stem))

export function passesFilters(r: PlanRecipe, s: Settings, avoided: Set<ItemId> = new Set()): boolean {
  if (s.maxMinutes !== 'any' && r.totalMinutes > s.maxMinutes) return false
  if (!r.equipment.every((e) => s.equipment.includes(e))) return false
  if (!DIET_OK[s.diet].includes(r.diet)) return false
  if (r.allergens.some((a) => s.allergies.includes(a))) return false
  if (r.avoid.some((a) => s.wontEat.includes(a))) return false
  if (!s.styles.every((st) => r.styles.includes(st))) return false
  if (s.kidFriendly && !r.kidFriendly) return false
  if (!fitsHealth(r.macros, s.health)) return false
  const custom = s.customAvoid.map((t) => singular(t.trim())).filter(Boolean)
  if (custom.length && r.ingredients.some((ing) => (ing.itemId && avoided.has(ing.itemId)) || ing.also?.some((id) => avoided.has(id)) || custom.some((t) => singular(ing.name).includes(t)))) return false
  return true
}

// ---------- Seeded randomness ----------

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------- Prepared problem ----------

interface Prepared {
  recipe: PlanRecipe
  items: number[] // indices into the item tables, one entry per distinct item
  qtys: number[] // week quantity for `people`, in the item's base unit
  quality: number
  meatless: boolean
  meatNight: boolean // meat or fish is a real portion, not broth or anchovies in a dressing
  cuisine: number // -1 when unknown
  dish: number // index into DISHES, -1 when none
  hero: string | null // main ingredient family (heroOf): 'chicken', 'beans', 'eggs'
  protein: number // index of `hero` in heroIndex, -1 when none
  main: number // one index per main recipe: a main plans at most once a week, whatever its sides
  sides: number[] // one index per side recipe, so the week doesn't serve rice four nights
  // A real portion of each, for the Health level's weekly targets (shared/health.ts).
  fish: boolean
  red: boolean
  processed: boolean
  legume: boolean
}

const AISLES: Aisle[] = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery', 'Frozen', 'Pantry', 'Oils, sauces & staples', 'Spices']

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// Everything planWeek and swapOptions share: the candidate pool, kept nights, item tables and the objective.
function setupWeek(input: PlanInput) {
  const { request, recipes, catalog, prices } = input
  const { settings, weekStart } = request
  const people = Math.max(1, settings.people)
  const owned = new Set(request.owned)
  const exclude = new Set(request.exclude ?? [])
  const rng = mulberry32(hashString(weekStart))

  const nights = [...new Set(settings.nights)].sort((a, b) => a - b) as Weekday[]
  const byId = new Map(recipes.map((r) => [r.id, r]))
  const kept = new Map<Weekday, PlanRecipe>()
  for (const k of request.keep ?? []) {
    const r = byId.get(k.recipeId)
    if (r && nights.includes(k.day) && ![...kept.values()].includes(r)) kept.set(k.day, r)
  }
  // A dinner's main is the first id in "<main>+<side>": keeping or excluding a dinner covers every pairing of its main.
  const mainOf = (id: RecipeId) => id.split('+')[0]!
  const keptMains = new Set([...kept.values()].map((r) => mainOf(r.id)))
  const excludedMains = new Set([...exclude].map(mainOf))

  // Item tables, indexed densely for the hot loop.
  const itemIndex = new Map<ItemId, number>()
  const items: CatalogItem[] = []
  const indexOf = (id: ItemId): number => {
    let i = itemIndex.get(id)
    if (i === undefined) {
      i = items.length
      itemIndex.set(id, i)
      items.push(catalog.get(id)!)
    }
    return i
  }

  const cuisineIndex = new Map<string, number>()
  const mainIndex = new Map<RecipeId, number>()
  const heroIndex = new Map<string, number>()
  const sideIndex = new Map<RecipeId, number>()
  const sideRepeat: number[] = []
  // White beans or a fried egg twice a week is the same protein twice; only rice and bread repeat cheaply.
  const plainBasics = new Set(BASICS.filter((b) => plateOf(b.recipe.ingredients, catalog).protein < HERO_MIN_PROTEIN).map((b) => b.recipe.id))
  const indexIn = (m: Map<RecipeId, number>, id: RecipeId) => {
    if (!m.has(id)) m.set(id, m.size)
    return m.get(id)!
  }
  const jitter = new Map<RecipeId, number>()
  const healthWeight = HEALTH[settings.health].weight

  // How much the weeks around this one already served each main ingredient, side and dish.
  const heroRecent = new Map<ItemId, number>()
  const sideRecent = new Map<RecipeId, number>()
  const dishRecent = new Map<RecipeId, number>()
  const bump = <K>(m: Map<K, number>, k: K, w: number) => m.set(k, (m.get(k) ?? 0) + w)
  for (const { recipeId, weeksAway } of request.recent ?? []) {
    const r = byId.get(recipeId)
    if (!r) continue
    const w = RECENT_DECAY[Math.abs(weeksAway) - 1] ?? 0
    const hero = heroOf(r, catalog)
    if (hero && w) bump(heroRecent, hero, w)
    for (const sd of r.sides) if (w) bump(sideRecent, sd.id, w)
    bump(dishRecent, mainOf(r.id), DISH_DECAY[Math.abs(weeksAway) - 1] ?? 0)
  }
  const echo = (r: PlanRecipe, hero: ItemId | null) =>
    (hero ? (heroRecent.get(hero) ?? 0) * HERO_RECENT : 0) +
    r.sides.reduce((a, sd) => a + (sideRecent.get(sd.id) ?? 0) * SIDE_RECENT, 0) +
    (dishRecent.get(mainOf(r.id)) ?? 0) * DISH_RECENT

  const prepare = (r: PlanRecipe): Prepared => {
    const qty = new Map<number, number>()
    for (const ing of r.ingredients) {
      if (!ing.itemId || !catalog.has(ing.itemId)) continue
      const i = indexOf(ing.itemId)
      qty.set(i, (qty.get(i) ?? 0) + ing.qtyPerServing * people)
    }
    const hero = heroOf(r, catalog)
    const protein = hero ? indexIn(heroIndex, hero) : -1
    const c = cuisineKey(r.cuisine)
    if (c && !cuisineIndex.has(c)) cuisineIndex.set(c, cuisineIndex.size)
    if (!jitter.has(r.id)) jitter.set(r.id, rng() * JITTER)
    const kinds = proteinKinds(r.ingredients, catalog)
    const health = healthWeight && nutritionPoints(r.macros, plateOf(r.ingredients, catalog).veg) * healthWeight
    return {
      recipe: r,
      items: [...qty.keys()],
      qtys: [...qty.values()],
      quality: (adjustedRating(r) - PRIOR_RATING) * CENTS_PER_STAR + r.roundness * ROUNDNESS_WEIGHT + health + jitter.get(r.id)! - echo(r, hero),
      meatless: isMeatless(r),
      meatNight: r.ingredients.reduce((g, ing) => {
        const item = ing.itemId ? catalog.get(ing.itemId) : undefined
        return item && (item.diet === 'meat' || item.diet === 'fish') ? g + plateOf([ing], catalog).protein : g
      }, 0) >= HERO_MIN_PROTEIN,
      cuisine: c ? cuisineIndex.get(c)! : -1,
      dish: dishOf(r.title),
      hero,
      protein,
      main: indexIn(mainIndex, mainOf(r.id)),
      sides: r.sides.map((sd) => {
        const i = indexIn(sideIndex, sd.id)
        sideRepeat[i] = plainBasics.has(sd.id) ? BASIC_REPEAT : SIDE_REPEAT
        return i
      }),
      fish: kinds.has('fish'),
      red: kinds.has('red'),
      processed: kinds.has('processed'),
      legume: kinds.has('legume'),
    }
  }

  // Shuffle with the seed before preparing so jitter and tie order both depend on the week.
  const since = publishedSince(weekStart)
  const avoided = avoidedItems(settings, catalog)
  // Excluding a side id ("don't recommend crispy fried eggs") drops every pairing that uses it.
  const pool = recipes.filter(
    (r) => r.published >= since && !excludedMains.has(mainOf(r.id)) && !keptMains.has(mainOf(r.id)) && !r.sides.some((sd) => exclude.has(sd.id)) && passesFilters(r, settings, avoided),
  )
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  const cands: Prepared[] = pool.map(prepare)
  const keptPrepared = new Map([...kept].map(([day, r]) => [day, prepare(r)]))

  const nItems = items.length
  const unitPrice = items.map((it) => prices.get(it.id)?.price ?? it.basePrice)
  const pkg = items.map((it) => it.packageSize)
  const staple = items.map((it) => it.staple)
  const isOwned = items.map((it) => owned.has(it.id))
  const spoil = items.map(spoilFactor)

  // Slots: every selected night; kept nights are fixed.
  const freeSlots = nights.map((_, s) => s).filter((s) => !keptPrepared.has(nights[s]!))
  const need = Math.min(settings.meatlessNights, nights.length)
  const targets = weekTargets(settings, nights.length)

  // ---------- Evaluation ----------

  const qtyBuf = new Float64Array(nItems)
  const seen = new Uint8Array(nItems)
  const touched = new Int32Array(nItems)
  const cuisineCount = new Int32Array(Math.max(1, cuisineIndex.size))
  const proteinCount = new Int32Array(Math.max(1, heroIndex.size))
  const dishCount = new Int32Array(DISHES.length)
  const sideCount = new Int32Array(Math.max(1, sideIndex.size))

  const slotRecipe = (plan: Int32Array, s: number): Prepared | null => {
    const fixed = keptPrepared.get(nights[s]!)
    if (fixed) return fixed
    const c = plan[s]!
    return c < 0 ? null : cands[c]!
  }

  function totals(plan: Int32Array): { total: number; waste: number; shared: number } {
    let n = 0
    let shared = 0
    for (let s = 0; s < plan.length; s++) {
      const p = slotRecipe(plan, s)
      if (!p) continue
      for (let k = 0; k < p.items.length; k++) {
        const i = p.items[k]!
        if (!seen[i]) {
          seen[i] = 1
          touched[n++] = i
        } else if (!staple[i]) shared++
        qtyBuf[i]! += p.qtys[k]!
      }
    }
    let total = 0
    let waste = 0
    for (let t = 0; t < n; t++) {
      const i = touched[t]!
      if (staple[i]) {
        if (!isOwned[i]) total += unitPrice[i]!
      } else {
        const packages = packagesFor(qtyBuf[i]!, pkg[i]!)
        total += packages * unitPrice[i]!
        waste += (packages - qtyBuf[i]! / pkg[i]!) * unitPrice[i]! * spoil[i]!
      }
      qtyBuf[i] = 0
      seen[i] = 0
    }
    return { total, waste, shared }
  }

  // priceFirst scores as a cheapest-week plan does: how the search finds its way under the budget.
  function score(plan: Int32Array, priceFirst = false): number {
    const { total, waste, shared } = totals(plan)
    let quality = 0
    let meatless = 0
    let meatNights = 0
    let empty = 0
    let variety = 0
    let fish = 0
    let red = 0
    let processed = 0
    let legume = 0
    for (let s = 0; s < plan.length; s++) {
      const p = slotRecipe(plan, s)
      if (!p) {
        empty++
        continue
      }
      quality += p.quality
      if (p.meatless) meatless++
      if (p.meatNight) meatNights++
      if (p.fish) fish++
      if (p.red) red++
      if (p.processed) processed++
      if (p.legume) legume++
      if (p.cuisine >= 0 && cuisineCount[p.cuisine]!++ > 0) variety += CUISINE_REPEAT
      if (p.protein >= 0) {
        const prior = proteinCount[p.protein]!++
        if (prior > 0) variety += PROTEIN_REPEAT[Math.min(prior, PROTEIN_REPEAT.length) - 1]!
      }
      if (p.dish >= 0) {
        const prior = dishCount[p.dish]!++
        if (prior > 0) variety += DISH_REPEAT[Math.min(prior, DISH_REPEAT.length) - 1]!
      }
      for (const sd of p.sides) {
        // A second night is fine for rice; a third of anything is too many.
        const prior = sideCount[sd]!++
        if (prior > 0) variety += sideRepeat[sd]! * (prior === 1 ? 1 : 6)
      }
    }
    for (let s = 0; s < plan.length; s++) {
      const p = slotRecipe(plan, s)
      if (!p) continue
      if (p.cuisine >= 0) cuisineCount[p.cuisine] = 0
      if (p.protein >= 0) proteinCount[p.protein] = 0
      if (p.dish >= 0) dishCount[p.dish] = 0
      for (const sd of p.sides) sideCount[sd] = 0
    }
    // Empty slots during greedy construction could still be filled with meatless dinners.
    const short = Math.max(0, need - meatless - empty)
    // Asking for the number, not a floor: dinners without a portion of meat or fish past it count against the plan.
    const filled = plan.length - empty
    const extra = settings.diet === 'anything' || settings.diet === 'pescatarian' ? Math.max(0, filled - meatNights - need) : 0
    let sc = -short * MEATLESS_SHORT - extra * MEATLESS_EXTRA
    if (targets) {
      const misses =
        Math.max(0, targets.minFish - fish - empty) +
        Math.max(0, targets.minLegume - legume - empty) +
        Math.max(0, red - targets.maxRed) +
        Math.max(0, processed - targets.maxProcessed)
      sc -= misses * HEALTH_MISS
    }
    const liking = quality - variety - waste * WASTE_WEIGHT + shared * REUSE_BONUS
    if (total > settings.budget) sc += -OVER_BUDGET - (total - settings.budget) * OVER_BUDGET_WEIGHT + (priceFirst ? -total : liking)
    else if (settings.cheapestWeek || priceFirst) sc += -total - waste + quality * 0.01
    else sc += liking
    return sc
  }

  return { settings, weekStart, people, owned, nights, rng, byId, items, isOwned, cands, keptPrepared, freeSlots, prepare, score, slotRecipe, mainCount: mainIndex.size }
}

export function planWeek(input: PlanInput): WeekPlan {
  const { catalog, prices, storeId } = input
  const { settings, weekStart, people, owned, nights, rng, cands, freeSlots, score, slotRecipe, mainCount } = setupWeek(input)

  // ---------- Search ----------

  // Indexed by main recipe, so one main never fills two nights with different sides.
  const used = new Uint8Array(Math.max(1, mainCount))
  const inPlan = { has: (c: number) => used[cands[c]!.main] === 1, set: (c: number, v: 0 | 1) => (used[cands[c]!.main] = v), clear: () => used.fill(0) }

  function localSearch(plan: Int32Array, priceFirst = false): number {
    // Restarts reuse `used`, so claim this plan's mains before moving anything.
    inPlan.clear()
    for (const c of plan) if (c >= 0) inPlan.set(c, 1)
    let best = score(plan, priceFirst)
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      let improved = false
      const order = [...freeSlots].sort(() => rng() - 0.5)
      for (const s of order) {
        const cur = plan[s]!
        let bestC = cur
        for (let c = 0; c < cands.length; c++) {
          if (inPlan.has(c)) continue
          plan[s] = c
          const sc = score(plan, priceFirst)
          if (sc > best + 1e-6) {
            best = sc
            bestC = c
          }
        }
        plan[s] = bestC
        if (bestC !== cur) {
          if (cur >= 0) inPlan.set(cur, 0)
          inPlan.set(bestC, 1)
          improved = true
        }
      }
      if (!improved) break
    }
    return best
  }

  function greedy(priceFirst = false): Int32Array {
    const plan = new Int32Array(nights.length).fill(-1)
    inPlan.clear()
    for (const s of freeSlots) {
      let best = -Infinity
      let bestC = -1
      for (let c = 0; c < cands.length; c++) {
        if (inPlan.has(c)) continue
        plan[s] = c
        const sc = score(plan, priceFirst)
        if (sc > best) {
          best = sc
          bestC = c
        }
      }
      plan[s] = bestC
      if (bestC >= 0) inPlan.set(bestC, 1)
    }
    return plan
  }

  function randomStart(): Int32Array {
    const plan = new Int32Array(nights.length).fill(-1)
    inPlan.clear()
    for (const [n, s] of freeSlots.entries()) {
      if (n >= cands.length) break
      let c = Math.floor(rng() * cands.length)
      for (let tries = 0; inPlan.has(c) && tries < cands.length; tries++) c = (c + 1) % cands.length
      if (inPlan.has(c)) break
      plan[s] = c
      inPlan.set(c, 1)
    }
    return plan
  }

  let bestPlan = greedy()
  let bestScore = localSearch(bestPlan)
  for (let r = 0; r < RESTARTS && cands.length > freeSlots.length; r++) {
    const plan = randomStart()
    const sc = localSearch(plan)
    if (sc > bestScore) {
      bestScore = sc
      bestPlan = plan
    }
  }

  // One-dinner moves can't climb back under the budget once every week they reach is over it: each move on
  // its own still leaves the week over. So when the best week is over, find the cheapest week, then improve it
  // with the full objective; moves that would leave the budget lose, so it stays under when it starts there.
  if (bestScore <= -OVER_BUDGET / 2 || settings.cheapestWeek) {
    // Cheap weeks share packages, so price has many local minima: restart from random weeks too.
    let cheap = greedy(true)
    let cheapScore = localSearch(cheap, true)
    for (let r = 0; r < PRICE_RESTARTS && cands.length > freeSlots.length; r++) {
      const plan = randomStart()
      const sc = localSearch(plan, true)
      if (sc > cheapScore) [cheap, cheapScore] = [plan, sc]
    }
    const sc = localSearch(cheap)
    if (sc > bestScore) {
      bestScore = sc
      bestPlan = cheap
    }
  }

  // ---------- Output ----------

  const chosen: { day: Weekday; p: Prepared }[] = []
  nights.forEach((day, s) => {
    const p = slotRecipe(bestPlan, s)
    if (p) chosen.push({ day, p })
  })
  return buildPlan(chosen.map(({ day, p }) => ({ day, recipe: p.recipe, servings: nightServings(input.request, day) })), { weekStart, storeId, people, owned, catalog, prices })
}

// ---------- Swap options ----------

const FIT_OPTIONS = 3
const DIFFERENT_OPTIONS = 2
const CHURN_COST = 300 // cents-equivalent per grocery line a swap adds or drops
const DIFFERENT_MIN_ADDS = 3 // a "different" idea brings at least this many new lines to the list

// Ranks replacements for one night with the planner's own objective. 'fit' options trade a little score
// for keeping the grocery list as it is; 'different' ones leave the current dinner's cuisine and main
// ingredient behind, even when that reshapes the list.
export function swapOptions(input: PlanInput, day: Weekday, replacing: RecipeId): SwapOption[] {
  const w = setupWeek(input)
  const slot = w.nights.indexOf(day)
  if (slot < 0 || w.keptPrepared.has(day)) return []
  const old = w.byId.get(replacing)
  const oldP = old ? w.prepare(old) : null

  // A recipe's lines on the list: every item except staples the user already owns.
  const lines = (p: Prepared) => p.items.filter((i) => !(w.items[i]!.staple && w.owned.has(w.items[i]!.id)))
  const others = new Set([...w.keptPrepared.values()].flatMap(lines))
  const before = new Set([...others, ...(oldP ? lines(oldP) : [])])
  const plan = new Int32Array(w.nights.length).fill(-1)
  const ranked = w.cands.map((p, c) => {
    plan[slot] = c
    const after = new Set([...others, ...lines(p)])
    let adds = 0
    let drops = 0
    for (const i of after) if (!before.has(i)) adds++
    for (const i of before) if (!after.has(i)) drops++
    return { p, score: w.score(plan), churn: adds + drops, adds }
  })

  const fit = [...ranked].sort((a, b) => b.score - CHURN_COST * b.churn - (a.score - CHURN_COST * a.churn)).slice(0, FIT_OPTIONS)
  const proteinId = (p: Prepared | null) => p?.hero ?? null
  const differs = (p: Prepared) =>
    (!oldP || oldP.cuisine < 0 || p.cuisine !== oldP.cuisine) && (proteinId(p) === null || proteinId(p) !== proteinId(oldP))
  const rest = ranked.filter((r) => !fit.includes(r)).sort((a, b) => b.score - a.score)
  const different: typeof ranked = []
  for (const r of rest) {
    if (different.length >= DIFFERENT_OPTIONS) break
    if (r.adds < DIFFERENT_MIN_ADDS || !differs(r.p)) continue
    // Two "different" ideas should differ from each other too.
    if (different.some((d) => d.p.cuisine === r.p.cuisine || proteinId(d.p) === proteinId(r.p))) continue
    different.push(r)
  }

  const ctx = { weekStart: w.weekStart, storeId: input.storeId, people: w.people, owned: w.owned, catalog: input.catalog, prices: input.prices }
  const kept = [...w.keptPrepared].map(([d, p]) => ({ day: d, recipe: p.recipe, servings: nightServings(input.request, d) }))
  const here = nightServings(input.request, day)
  const base = buildPlan(old ? [...kept, { day, recipe: old, servings: here }] : kept, ctx)
  const baseLines = new Set(base.list.map((l) => l.itemId))
  const option = (kind: SwapOption['kind'], recipe: PlanRecipe): SwapOption => {
    const next = buildPlan([...kept, { day, recipe, servings: here }], ctx)
    const nextLines = new Set(next.list.map((l) => l.itemId))
    return {
      kind,
      recipeId: recipe.id,
      title: recipe.title,
      image: recipe.image,
      cuisine: recipe.cuisine,
      totalMinutes: recipe.totalMinutes,
      rating: recipe.rating,
      costPerServing: next.dinners.find((d) => d.day === day)!.costPerServing,
      totalDelta: next.total - base.total,
      adds: next.list.filter((l) => !baseLines.has(l.itemId)).map((l) => l.name),
      drops: base.list.filter((l) => !nextLines.has(l.itemId)).map((l) => l.name),
    }
  }
  return [...fit.map((r) => option('fit', r.p.recipe)), ...different.map((r) => option('different', r.p.recipe))]
}

// A night's own servings count, when the household set one for it; whichever dinner lands there cooks for it.
const nightServings = (request: PlanRequest, day: Weekday) => request.servings?.find((k) => k.day === day)?.servings

// Counters and loose bins sell any amount: the butcher and fish counters, and produce priced by the pound.
// Some produce-aisle items come sealed (tofu, clamshells of greens, a pint of cherry tomatoes), and nobody
// sells part of a head, bunch, or squash.
const SEALED_PRODUCE = new Set(['extra-firm-tofu', 'silken-tofu', 'tempeh', 'curry-leaves', 'spinach', 'arugula', 'mixed-greens', 'cherry-tomatoes', 'bean-sprouts', 'radish', 'shiitake-mushrooms', 'thai-chile'])
const soldLoose = (item: CatalogItem) =>
  item.unit === 'g' &&
  (item.aisle === 'Meat & seafood' || (item.aisle === 'Produce' && !SEALED_PRODUCE.has(item.id) && !/head|bunch|squash/.test(item.packageLabel)))

// "1 lb (4 links)" or "12 oz (2 yellow onions)": the weight to ask for, plus a piece count when we know
// what one piece weighs and what to call it.
function needLabel(item: CatalogItem, grams: number): string {
  const weight = formatAmount(grams / 453.592, 'lb')
  if (!item.gPerCount) return weight
  // Round up unless it's barely over: 4.2 links is 4, 4.5 is 5.
  const n = Math.max(1, Math.ceil(grams / item.gPerCount - 0.25))
  const packaged = item.packageLabel.match(/\(\d+ (\w+)\)/)?.[1]
  if (packaged) return `${weight} (${n} ${n === 1 ? packaged.replace(/s$/, '') : packaged})`
  // Produce counts only for things you pick one by one (onions, potatoes), not ginger or a pile of sprouts.
  return item.aisle === 'Produce' && /s$/.test(item.name) && n <= 12 ? `${weight} (${n} ${countedName(item.name.toLowerCase(), n, '')})` : weight
}

function packagesFor(qty: number, packageSize: number): number {
  // Anything referenced (even "to taste") needs one package on the list.
  return Math.max(1, Math.ceil(qty / packageSize - 1e-9))
}

interface BuildContext {
  weekStart: string
  storeId: string
  people: number
  owned: Set<ItemId>
  catalog: Map<ItemId, CatalogItem>
  prices: Map<ItemId, PriceQuote>
}

// Turns chosen dinners into the list, totals, per-serving costs, leftovers, and reuse.
export function buildPlan(chosen: { day: Weekday; recipe: PlanRecipe; servings?: number }[], ctx: BuildContext): WeekPlan {
  const { weekStart, storeId, people, owned, catalog, prices } = ctx
  const servingsFor = new Map(chosen.map(({ recipe, servings }) => [recipe.id, servings ?? people]))
  // itemId -> recipeId -> week quantity
  const use = new Map<ItemId, Map<RecipeId, number>>()
  for (const { recipe } of chosen) {
    for (const ing of recipe.ingredients) {
      if (!ing.itemId || !catalog.has(ing.itemId)) continue
      let m = use.get(ing.itemId)
      if (!m) use.set(ing.itemId, (m = new Map()))
      m.set(recipe.id, (m.get(recipe.id) ?? 0) + ing.qtyPerServing * servingsFor.get(recipe.id)!)
    }
  }

  const list: ListLine[] = []
  const leftovers: Leftover[] = []
  const reuse: WeekPlan['reuse'] = []
  const recipeCost = new Map<RecipeId, number>()
  const dayOrder = new Map(chosen.map(({ day, recipe }) => [recipe.id, day]))

  for (const [itemId, byRecipe] of use) {
    const item = catalog.get(itemId)!
    const quote = prices.get(itemId)
    const unit = quote?.price ?? item.basePrice
    const qty = [...byRecipe.values()].reduce((a, b) => a + b, 0)
    const usedBy = [...byRecipe.keys()].sort((a, b) => dayOrder.get(a)! - dayOrder.get(b)!)
    if (!item.staple && usedBy.length >= 2) reuse.push({ itemId, recipeIds: usedBy })
    // A dinner's cost is the value of what it uses, so a pinch of cumin costs cents, not the jar.
    for (const [rid, q] of byRecipe) recipeCost.set(rid, (recipeCost.get(rid) ?? 0) + (unit * q) / item.packageSize)
    if (item.staple && owned.has(itemId)) continue
    const packages = item.staple ? 1 : packagesFor(qty, item.packageSize)
    const price = packages * unit
    list.push({
      itemId,
      name: item.name,
      aisle: item.aisle,
      packages,
      packageLabel: item.packageLabel,
      price,
      source: quote?.source ?? 'estimate',
      usedBy,
      ...(soldLoose(item) && packages - qty / item.packageSize >= LEFTOVER_MIN_FRACTION - 1e-9
        ? { need: { label: needLabel(item, qty), price: Math.round((unit * qty) / item.packageSize) } }
        : {}),
    })
    if (!item.staple) {
      const left = packages - qty / item.packageSize
      if (left >= LEFTOVER_MIN_FRACTION - 1e-9) {
        leftovers.push({
          itemId,
          name: item.name,
          fraction: Math.round(Math.min(1, left) * 100) / 100,
          keeping: item.keeping,
          useBy: addDays(weekStart, item.shelfLifeDays),
        })
      }
    }
  }

  const aisleRank = (a: Aisle) => AISLES.indexOf(a)
  list.sort((a, b) => aisleRank(a.aisle) - aisleRank(b.aisle) || a.name.localeCompare(b.name))
  leftovers.sort((a, b) => a.useBy.localeCompare(b.useBy) || a.name.localeCompare(b.name))
  reuse.sort((a, b) => b.recipeIds.length - a.recipeIds.length || a.itemId.localeCompare(b.itemId))

  const dinners: PlannedDinner[] = chosen
    .map(({ day, recipe, servings }) => ({
      day,
      recipeId: recipe.id,
      title: recipe.title,
      image: recipe.image,
      cuisine: recipe.cuisine,
      totalMinutes: recipe.totalMinutes,
      sides: recipe.sides,
      costPerServing: Math.round((recipeCost.get(recipe.id) ?? 0) / servingsFor.get(recipe.id)!) as Cents,
      calories: recipe.macros?.calories ?? null,
      ...(servings !== undefined && servings !== people ? { servings } : {}),
    }))
    .sort((a, b) => a.day - b.day)

  return {
    weekStart,
    storeId,
    dinners,
    list,
    total: list.reduce((a, l) => a + l.price, 0),
    leftovers,
    reuse,
  }
}
