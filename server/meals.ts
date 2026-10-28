// Turns mains into dinners. A main that's a dinner on its own plans as is; one that isn't (a salmon fillet,
// a bowl of pasta) is paired with the sides that best round out the plate and suit its flavors. A pairing
// is one recipe to the rest of the app: merged ingredients, one timeline, one id ("<main>+<side>[+<side>]").
import type { CatalogItem, CourseFix, DietLevel, EatingStyle, RecipeId, ItemId, Level, Macros, Phase, Recipe, RecipeIngredient, SideRef } from '../shared/domain.ts'
import { balance, coverage, isRounded, PARTS, type Plate, plateOf } from '../shared/plate.ts'
import { BASICS } from './basics.ts'

export type Family = 'eastAsian' | 'southeastAsian' | 'southAsian' | 'middleEastern' | 'mediterranean' | 'italian' | 'latin' | 'american'
type Flavor = Record<Family, number>
const FAMILIES: Family[] = ['eastAsian', 'southeastAsian', 'southAsian', 'middleEastern', 'mediterranean', 'italian', 'latin', 'american']

// A cuisine names its family outright; otherwise its signature ingredients vote.
const CUISINE: [Family, RegExp][] = [
  ['eastAsian', /chinese|japanese|korean|taiwanese|tibetan|^asian/i],
  ['southeastAsian', /thai|vietnamese|filipino|indonesian|malaysian|southeast asian/i],
  ['southAsian', /indian|pakistani|south asian|sri lankan|bangladeshi|afghan/i],
  ['middleEastern', /middle eastern|lebanese|israeli|iranian|turkish|moroccan|north african|algerian|armenian|jewish|somali|ethiopian|east african/i],
  ['mediterranean', /mediterranean|greek|spanish|portuguese|french/i],
  ['italian', /italian/i],
  ['latin', /mexican|latin|caribbean|cuban|tex mex|southwestern|brazilian|peruvian|puerto rican|jamaican|salvadoran|central american|south american|argentin|venezuelan|chilean|ecuadorian|haitian|trinidadian/i],
  ['american', /american|southern|cajun|creole|soul food|new england|british|irish|german|eastern european|nordic|polish|hungarian|scottish/i],
]
const SIGNATURE: Record<Family, ItemId[]> = {
  eastAsian: ['soy-sauce', 'sesame-oil', 'miso', 'gochujang', 'gochugaru', 'mirin', 'rice-vinegar', 'oyster-sauce', 'hoisin-sauce', 'shaoxing-wine', 'five-spice', 'sichuan-peppercorns', 'kimchi', 'bok-choy', 'napa-cabbage', 'shiitake-mushrooms', 'sake', 'chili-crisp', 'udon-noodles', 'soba-noodles', 'ramen-noodles', 'sushi-rice'],
  southeastAsian: ['fish-sauce', 'lemongrass', 'makrut-lime-leaves', 'coconut-milk', 'red-curry-paste', 'green-curry-paste', 'thai-chile', 'rice-noodles', 'rice-vermicelli', 'rice-paper', 'tamarind-paste'],
  southAsian: ['garam-masala', 'turmeric', 'curry-powder', 'cumin-seeds', 'mustard-seeds', 'fenugreek-seeds', 'curry-leaves', 'ghee', 'ground-cardamom', 'paneer', 'basmati-rice', 'naan', 'red-lentils'],
  middleEastern: ['tahini', 'zaatar', 'sumac', 'harissa', 'pomegranate-molasses', 'ras-el-hanout', 'pita', 'bulgur', 'pearl-couscous', 'couscous', 'dates', 'pistachios', 'hummus'],
  mediterranean: ['feta', 'kalamata-olives', 'green-olives', 'dried-oregano', 'smoked-paprika', 'chorizo', 'saffron', 'artichoke-hearts', 'roasted-red-peppers', 'halloumi', 'sherry-vinegar'],
  italian: ['parmesan', 'grated-parmesan', 'pecorino', 'basil', 'balsamic-vinegar', 'fresh-mozzarella', 'mozzarella', 'ricotta', 'capers', 'prosciutto', 'pancetta', 'italian-sausage', 'marinara', 'passata', 'arborio-rice', 'polenta', 'spaghetti', 'rigatoni', 'penne', 'pappardelle', 'gnocchi', 'italian-seasoning', 'pine-nuts'],
  latin: ['corn-tortillas', 'flour-tortillas', 'large-flour-tortillas', 'taco-shells', 'chipotles-in-adobo', 'cotija', 'queso-fresco', 'poblano', 'jalapeno', 'serrano-chile', 'black-beans', 'pinto-beans', 'refried-beans', 'tomatillo', 'mexican-chorizo', 'chili-powder', 'salsa', 'green-chiles', 'mexican-cheese-blend', 'monterey-jack'],
  american: ['bbq-sauce', 'cheddar', 'ketchup', 'hamburger-buns', 'brioche-buns', 'cajun-seasoning', 'buttermilk', 'bacon', 'yellow-mustard', 'sandwich-bread', 'russet-potato', 'elbow-macaroni', 'egg-noodles'],
}
const FAMILY_OF = new Map<ItemId, Family>(FAMILIES.flatMap((f) => SIGNATURE[f].map((id) => [id, f] as const)))

function flavorOf(r: Recipe): Flavor {
  const v = Object.fromEntries(FAMILIES.map((f) => [f, 0])) as Flavor
  for (const [f, re] of CUISINE) if (r.cuisine && re.test(r.cuisine)) v[f] += 3
  for (const ing of r.ingredients) {
    const f = ing.itemId ? FAMILY_OF.get(ing.itemId) : undefined
    if (f) v[f] += 1
  }
  return v
}

const norm = (v: Flavor) => Math.sqrt(FAMILIES.reduce((a, f) => a + v[f] ** 2, 0))
/** 0..1 how alike two flavor profiles are; 0.5 when either is too plain to say. */
function cohesion(a: Flavor, b: Flavor): number {
  const na = norm(a)
  const nb = norm(b)
  if (na < 1.5 || nb < 0.5) return 0.5
  return FAMILIES.reduce((s, f) => s + a[f] * b[f], 0) / (na * nb)
}

// Words NYT uses for what to serve alongside, found in "serve with" advice and in "for serving" lines.
const VOCAB = ['rice', 'potatoes', 'potato', 'salad', 'greens', 'bread', 'baguette', 'tortillas', 'noodles', 'polenta', 'couscous', 'pita', 'naan', 'flatbread', 'slaw', 'cabbage', 'broccoli', 'green beans', 'spinach', 'cucumber', 'egg', 'tofu', 'chickpeas', 'beans', 'vegetables', 'arugula', 'bok choy', 'roti']
const wordsIn = (text: string) => VOCAB.filter((w) => new RegExp(`\\b${w}\\b`).test(text))

export interface Side {
  recipe: Recipe
  short: string
  flavor: Flavor
  answers: string[]
  plate: Plate
}

const DIET_RANK: DietLevel[] = ['meat', 'fish', 'vegetarian', 'vegan']
const LEVEL_RANK: Level[] = ['Easy', 'Moderate', 'Involved']
// The looser diet of two: a vegan main with shrimp is a fish dinner.
const looser = (a: DietLevel, b: DietLevel) => DIET_RANK[Math.min(DIET_RANK.indexOf(a), DIET_RANK.indexOf(b))]!
const harder = (a: Level, b: Level): Level => LEVEL_RANK[Math.max(LEVEL_RANK.indexOf(a), LEVEL_RANK.indexOf(b))]!
const addPlates = (a: Plate, b: Plate): Plate => ({ protein: a.protein + b.protein, veg: a.veg + b.veg, starch: a.starch + b.starch })

/** "Sesame Broccoli With Chile Oil" -> "Sesame Broccoli": the label on a side's steps. */
const shortTitle = (t: string) => t.split(/\s+(?:with|and|in|on)\s+/i)[0]!.replace(/\(.*?\)/g, '').trim()

const sumMacros = (rs: Recipe[]): Macros | null => {
  const all = rs.map((r) => r.macros)
  if (!all.every((m) => m)) return null
  const sum = (k: keyof Macros) => all.reduce((a, m) => a + m![k], 0)
  return { calories: sum('calories'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'), fiber: sum('fiber'), satFat: sum('satFat'), sodium: sum('sodium') }
}

// One recipe from a main and its sides. Whatever takes longest starts first, so everything lands together.
export function combine(main: Recipe, sides: Side[], roundness: number): Recipe {
  const parts = [{ recipe: main, short: shortTitle(main.title) }, ...sides.map((s) => ({ recipe: s.recipe, short: s.short }))]
  const lead = Math.max(...parts.map((p) => p.recipe.totalMinutes))
  const byStart = [...parts].sort((a, b) => b.recipe.totalMinutes - a.recipe.totalMinutes)
  const plan: Phase = {
    title: 'Game plan',
    minutes: 0,
    steps: byStart.map((p, n) => {
      const at = lead - p.recipe.totalMinutes
      return n === 0
        ? { verb: 'Start', text: `the ${p.short.toLowerCase()} first. It takes the longest, about ${p.recipe.totalMinutes} minutes.`, timer: null }
        : at <= 2
          ? { verb: 'Start', text: `the ${p.short.toLowerCase()} right alongside it.`, timer: null }
          : { verb: 'Start', text: `the ${p.short.toLowerCase()} about ${at} minutes in, so it's ready at the same time.`, timer: null }
    }),
  }
  // Each recipe keeps its own phase order; across recipes, phases sort by when they need to start.
  const timeline = (r: Recipe, prefix: string | null) => {
    let t = lead - r.totalMinutes
    return r.phases.map((ph) => {
      const at = t
      t += ph.minutes
      return { at, phase: prefix === null ? ph : { ...ph, title: ph.title === prefix ? prefix : `${prefix} · ${ph.title}` } }
    })
  }
  const phases = [...timeline(main, null), ...sides.flatMap((s) => timeline(s.recipe, s.short))].sort((a, b) => a.at - b.at).map((x) => x.phase)
  const all = parts.map((p) => p.recipe)
  const union = <T>(f: (r: Recipe) => T[]) => [...new Set(all.flatMap(f))]
  return {
    ...main,
    id: [main.id, ...sides.map((s) => s.recipe.id)].join('+'),
    totalMinutes: lead + (sides.length > 0 && all.filter((r) => r.totalMinutes > 10).length > 1 ? 5 : 0),
    prepMinutes: null,
    cookMinutes: null,
    ingredients: parts.flatMap((p) => p.recipe.ingredients.map((i) => ({ ...i, part: p.short }))),
    phases: [plan, ...phases],
    equipment: union((r) => r.equipment),
    diet: all.map((r) => r.diet).reduce(looser),
    allergens: union((r) => r.allergens),
    avoid: union((r) => r.avoid),
    styles: plateStyles(main, sides),
    difficulty: all.map((r) => r.difficulty).reduce(harder),
    cleanup: all.map((r) => r.cleanup).reduce(harder),
    kidFriendly: all.every((r) => r.kidFriendly),
    macros: sumMacros(all),
    sides: sides.map((s): SideRef => ({ id: s.recipe.id, title: s.recipe.title, short: s.short, image: s.recipe.image, course: s.recipe.course, url: s.recipe.url, totalMinutes: s.recipe.totalMinutes })),
    roundness,
  }
}

// Carb styles hold for the plate, not each part: a lower-carb main with a lower-carb side can add up past the line.
const CARB_LIMIT: Partial<Record<EatingStyle, number>> = { lowerCarb: 30, keto: 12 }
function plateStyles(main: Recipe, sides: Side[]): EatingStyle[] {
  const carbs = sumMacros([main, ...sides.map((s) => s.recipe)])?.carbs
  return main.styles.filter((st) => sides.every((s) => s.recipe.styles.includes(st)) && (carbs === undefined || carbs <= (CARB_LIMIT[st] ?? Infinity)))
}

export interface Pairing {
  sides: Side[]
  score: number
  roundness: number
  why: string[] // for the report: "adds veg", "NYT suggests it", "same flavors"
}

const PAIRINGS_PER_MAIN = 3
// Score a side loses per doubling of the mains it would otherwise pair with, past CROWD_FREE of them.
const CROWDING = 10
const CROWD_FREE = 25
const MIN_MERIT = 12
const EASY_STARCH = (s: Side) => s.recipe.course === 'basic' && coverage(s.plate).starch >= 0.7 && coverage(s.plate).veg < 0.3

/** The sides that could round out `main`, best first. Empty when it's a dinner already with some vegetables. */
export function pairingsFor(main: Recipe, sides: Side[], catalog: Map<ItemId, CatalogItem>, overused: Map<RecipeId, number> = new Map()): Pairing[] {
  const plate = plateOf(main.ingredients, catalog, main.macros)
  const rounded = isRounded(plate)
  const before = balance(plate)
  const cov = coverage(plate)
  // A complete dinner still gets a vegetable side offered when it has almost none.
  if (rounded && cov.veg >= 0.5) return []
  const flavor = flavorOf(main)
  const unquantified = main.ingredients.filter((i) => i.amount === null && i.itemId).map((i) => catalog.get(i.itemId!)!.name.toLowerCase())
  const wants = new Set(wordsIn([...main.serveWith, ...unquantified].join(' | ')))
  const mainItems = new Set(main.ingredients.map((i) => i.itemId).filter((id): id is ItemId => !!id && !catalog.get(id)!.staple))

  // One side, or for a bare protein (a salmon fillet) a vegetable side plus an easy starch: rice, bread, tortillas.
  const sets: Side[][] = sides.map((s) => [s])
  if (cov.protein >= 0.7 && cov.veg < 0.7 && cov.starch < 0.7) {
    const veg = sides.filter((s) => coverage(s.plate).veg >= 0.7 && coverage(s.plate).starch < 0.5)
    for (const st of sides.filter(EASY_STARCH)) for (const v of veg) sets.push([v, st])
  }

  const out: Pairing[] = []
  for (const set of sets) {
    const merged = set.reduce((p, s) => addPlates(p, s.plate), plate)
    if (!isRounded(merged)) continue
    const gain = balance(merged) - before
    if (gain < (rounded ? 0.15 : 0.05)) continue
    // A protein on a plate that has one already ("salmon with shrimp") isn't a pairing, nor is more of the
    // main's own protein ("broccoli rice with eggs" with fried eggs).
    if (cov.protein >= 0.7 && set.some((s) => coverage(s.plate).protein >= 0.5)) continue
    // Rice cakes beside pasta is two starches, not a dinner.
    if (cov.starch >= 0.7 && set.some((s) => coverage(s.plate).starch >= 0.5)) continue
    if (set.some((s) => s.recipe.ingredients.some((i) => i.itemId && mainItems.has(i.itemId) && plateOf([{ itemId: i.itemId, qtyPerServing: 100 }], catalog).protein > 0))) continue
    const why: string[] = PARTS.filter((p) => cov[p] < 0.7 && coverage(merged)[p] >= 0.7).map((p) => `adds ${p}`)
    const fits = set.map((s) => cohesion(flavor, s.flavor))
    const fit = Math.min(...fits)
    const suggested = set.filter((s) => s.answers.some((a) => wants.has(a))).length
    if (suggested) why.push('NYT suggests it')
    const shared = set.flatMap((s) => s.recipe.ingredients).filter((i) => i.itemId && mainItems.has(i.itemId)).length
    const ovens = [main, ...set.map((s) => s.recipe)].filter((r) => r.equipment.includes('oven')).length
    const effort = set.reduce((e, s) => e + s.recipe.ingredients.length * 1.2 + Math.max(0, s.recipe.totalMinutes - main.totalMinutes) * 0.6, 0) + (set.length - 1) * 6
    const keepsDiet = set.every((s) => DIET_RANK.indexOf(s.recipe.diet) >= DIET_RANK.indexOf(main.diet))
    const merit = 60 * gain + 40 * fit + 30 * Math.min(1, suggested) + 8 * Math.max(0, suggested - 1) + 4 * shared - 6 * Math.max(0, ovens - 1) - effort - (keepsDiet ? 0 : 12)
    // A weak side is worse than none: the main then just isn't planned.
    if (merit < MIN_MERIT) continue
    const score = merit - set.reduce((a, s) => a + (overused.get(s.recipe.id) ?? 0), 0)
    if (fit >= 0.7) why.push('same flavors')
    else if (fit < 0.25) why.push('flavor clash')
    out.push({ sides: set, score, roundness: balance(merged), why })
  }
  out.sort((a, b) => b.score - a.score)
  // Different kinds of side (rice, a salad, a vegetable), not three rices.
  const picked: Pairing[] = []
  const kind = (p: Pairing) => p.sides.map((s) => s.short).join('+')
  for (const p of out) {
    if (picked.length >= (rounded ? 1 : PAIRINGS_PER_MAIN)) break
    if (p.why.includes('flavor clash') || picked.some((q) => kind(q) === kind(p) || q.sides[0]!.recipe.id === p.sides[0]!.recipe.id)) continue
    picked.push(p)
  }
  return picked
}

export const sideOf = (r: Recipe, catalog: Map<ItemId, CatalogItem>): Side => ({
  recipe: r,
  short: shortTitle(r.title),
  flavor: flavorOf(r),
  answers: wordsIn(r.title.toLowerCase()),
  plate: plateOf(r.ingredients, catalog, r.macros),
})

export function sidesFrom(recipes: Recipe[], catalog: Map<ItemId, CatalogItem>, since: string): Side[] {
  // A side that's a dinner by itself (a lentil and orzo salad) would make two mains on one plate.
  const nyt = recipes
    .filter((r) => r.course === 'side' && r.published >= since && r.totalMinutes <= 60 && r.equipment.every((e) => e === 'oven'))
    .map((r) => sideOf(r, catalog))
    .filter((s) => !isRounded(s.plate))
  const basics = BASICS.map((b) => {
    const flavor = Object.fromEntries(FAMILIES.map((f) => [f, (b.families[f] ?? 0) * 3])) as Flavor
    return { recipe: b.recipe, short: b.short, flavor, answers: b.answers, plate: plateOf(b.recipe.ingredients, catalog, null) }
  })
  return [...basics, ...nyt]
}

/**
 * The dinners the planner chooses from: every main that's a dinner by itself, and the best pairings for
 * every main. Side recipes and basics are never planned alone, but they stay addressable by id.
 */
/** The score each side gives up for how many mains it would win unpenalized. */
export function crowding(mains: Recipe[], sides: Side[], catalog: Map<ItemId, CatalogItem>): Map<RecipeId, number> {
  const wins = new Map<RecipeId, number>()
  for (const main of mains) for (const p of pairingsFor(main, sides, catalog)) for (const s of p.sides) wins.set(s.recipe.id, (wins.get(s.recipe.id) ?? 0) + 1)
  return new Map([...wins].map(([id, n]) => [id, CROWDING * Math.log2(1 + n / CROWD_FREE)]))
}

export interface Composed {
  meals: Recipe[]
  mains: Recipe[]
  sides: Side[]
  overused: Map<RecipeId, number>
}

export function composeMeals(recipes: Recipe[], catalog: Map<ItemId, CatalogItem>, since: string): Composed {
  const sides = sidesFrom(recipes, catalog, since)
  const mains = recipes.filter((r) => r.course === 'main')
  // Left alone, the cheapest way to add protein (beans, a fried egg) becomes the side for hundreds of mains,
  // and every week tastes the same. A first pass counts how often each side wins; the second pass charges the
  // popular ones for it, so the best side wins only where it's clearly best.
  const overused = crowding(mains, sides, catalog)
  const meals: Recipe[] = []
  for (const main of mains) meals.push(...dinnersFor(main, sides, catalog, overused))
  return { meals, mains, sides, overused }
}

function dinnersFor(main: Recipe, sides: Side[], catalog: Map<ItemId, CatalogItem>, overused: Map<RecipeId, number>): Recipe[] {
  const plate = plateOf(main.ingredients, catalog, main.macros)
  const out = isRounded(plate) ? [{ ...main, roundness: balance(plate) }] : []
  for (const p of pairingsFor(main, sides, catalog, overused)) out.push(combine(main, p.sides, p.roundness))
  return out
}

/**
 * One household's corrections on top of the shared composition, without composing all of it again (5 s):
 * a main they call a side stops planning and pairs with the other mains instead; a side they call a main
 * stops appearing beside other mains and plans as a dinner of its own, with sides if it needs them.
 */
export function withCourses(base: Composed, fixes: CourseFix[], byId: Map<RecipeId, Recipe>, catalog: Map<ItemId, CatalogItem>): Recipe[] {
  const asSide = new Set(fixes.filter((f) => f.course === 'side').map((f) => f.recipeId))
  const asMain = fixes.filter((f) => f.course === 'main').map((f) => byId.get(f.recipeId)).filter((r): r is Recipe => !!r)
  const asMainIds = new Set(asMain.map((r) => r.id))
  // The user says it's a side, so it's one even when its plate looks like a dinner.
  const newSides = [...asSide].map((id) => byId.get(id)).filter((r): r is Recipe => !!r).map((r) => sideOf(r, catalog))
  const sides = [...base.sides.filter((s) => !asMainIds.has(s.recipe.id)), ...newSides]
  const mains = base.mains.filter((m) => !asSide.has(m.id))
  // The same crowding charge every shared side pays.
  const overused = newSides.length ? new Map([...base.overused, ...crowding(mains, newSides, catalog)]) : base.overused
  // A new side has to beat a main's current sides for one of its few pairings, so only mains it could join pair again.
  const repair = new Set(newSides.length ? mains.filter((m) => pairingsFor(m, newSides, catalog, overused).length).map((m) => m.id) : [])
  const meals = base.meals.filter((m) => {
    const [mainId, ...sideIds] = m.id.split('+')
    if (asSide.has(mainId!) || sideIds.some((id) => asMainIds.has(id))) return false
    return !(sideIds.length && repair.has(mainId!))
  })
  for (const main of mains) {
    if (!repair.has(main.id)) continue
    for (const p of pairingsFor(main, sides, catalog, overused)) meals.push(combine(main, p.sides, p.roundness))
  }
  for (const main of asMain) meals.push(...dinnersFor({ ...main, course: 'main' }, sides, catalog, overused))
  return meals
}
