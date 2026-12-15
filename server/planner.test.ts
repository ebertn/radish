import { describe, expect, it } from 'vitest'
import type { CatalogItem, ItemId, PlanRequest, PriceQuote, Recipe, Settings } from '../shared/domain.ts'
import { planWeek, swapOptions } from './planner.ts'

const item = (id: string, over: Partial<CatalogItem> = {}): CatalogItem => ({
  id,
  name: id,
  aisle: 'Pantry',
  unit: 'g',
  packageSize: 100,
  packageLabel: '100 g',
  basePrice: 500,
  diet: 'vegan',
  allergens: [],
  avoid: [],
  keeping: 'shelf',
  shelfLifeDays: 365,
  staple: false,
  searchTerm: id,
  ...over,
})

// One serving uses `qty` of each listed item.
const recipe = (id: string, uses: Record<ItemId, number>, over: Partial<Recipe> = {}): Recipe => ({
  id,
  course: 'main',
  serveWith: [],
  sides: [],
  roundness: 1,
  url: `https://cooking.nytimes.com/recipes/${id}`,
  title: `Recipe ${id}`,
  image: '',
  rating: 4.5,
  ratingCount: 1000,
  published: '2025-06-01',
  totalMinutes: 30,
  prepMinutes: null,
  cookMinutes: null,
  cuisine: '',
  servings: 4,
  ingredients: Object.entries(uses).map(([itemId, qty]) => ({
    raw: itemId,
    name: itemId,
    amount: qty,
    unit: 'g',
    itemId,
    qtyPerServing: qty,
  })),
  phases: [],
  equipment: [],
  diet: 'vegan',
  allergens: [],
  avoid: [],
  styles: [],
  difficulty: 'Easy',
  cleanup: 'Easy',
  kidFriendly: true,
  macros: null,
  ...over,
})

const settings = (over: Partial<Settings> = {}): Settings => ({
  people: 1,
  kidFriendly: false,
  nights: [0, 1],
  maxMinutes: 'any',
  shoppingDay: 'auto',
  budget: 100_00,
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
})

function run(items: CatalogItem[], recipes: Recipe[], req: Partial<PlanRequest> & { settings: Settings }) {
  const catalog = new Map(items.map((i) => [i.id, i]))
  const prices = new Map<ItemId, PriceQuote>(items.map((i) => [i.id, { itemId: i.id, price: i.basePrice, source: 'estimate' }]))
  return planWeek({ request: { weekStart: '2026-10-26', owned: [], ...req }, recipes, catalog, prices, storeId: 'osm:node/1' })
}

const ids = (plan: { dinners: { recipeId: string }[] }) => plan.dinners.map((d) => d.recipeId).sort()

describe('planWeek', () => {
  // Each recipe uses a whole package of its own item, so a dinner costs exactly that item's price.
  const pricey = [item('steak', { basePrice: 30_00 }), item('lobster', { basePrice: 30_00 })]
  const cheap = [item('beans', { basePrice: 3_00 }), item('rice', { basePrice: 3_00 })]
  const items = [...pricey, ...cheap]
  const recipes = [
    recipe('steak', { steak: 100 }, { rating: 5, ratingCount: 2000 }),
    recipe('lobster', { lobster: 100 }, { rating: 5, ratingCount: 2000 }),
    recipe('beans', { beans: 100 }, { rating: 4, ratingCount: 2000 }),
    recipe('rice', { rice: 100 }, { rating: 4, ratingCount: 2000 }),
  ]

  it('never plans a side the user blocked, nor the same main twice with different sides', () => {
    const side = (id: string) => ({ id, title: id, short: id, image: '', course: 'basic' as const, url: '', totalMinutes: 10 })
    const paired = [
      recipe('steak+basic-eggs', { steak: 100 }, { rating: 5, ratingCount: 2000, sides: [side('basic-eggs')] }),
      recipe('steak+basic-salad', { steak: 100 }, { rating: 4.5, ratingCount: 2000, sides: [side('basic-salad')] }),
      ...recipes.slice(2),
    ]
    // Unblocked, the 5-star steak with eggs wins a night; steak never fills both.
    const open = run(items, paired, { settings: settings({ budget: 1000_00 }) })
    expect(ids(open)).toContain('steak+basic-eggs')
    expect(ids(open).filter((id) => id.startsWith('steak')).length).toBe(1)
    const blocked = run(items, paired, { settings: settings({ budget: 1000_00 }), exclude: ['basic-eggs'] })
    expect(ids(blocked)).toContain('steak+basic-salad')
    expect(ids(blocked).some((id) => id.includes('basic-eggs'))).toBe(false)
  })

  it('stays within the budget', () => {
    // Any pair with a $30 dinner costs at least $33; only beans + rice ($6) fits $20.
    const plan = run(items, recipes, { settings: settings({ budget: 20_00 }) })
    expect(ids(plan)).toEqual(['beans', 'rice'])
    expect(plan.total).toBe(6_00)
  })

  it('spends budget headroom on higher-rated dinners instead of the cheapest ones', () => {
    // $60 for steak + lobster fits $100; 5-star beats 4-star even though it costs 10x.
    const plan = run(items, recipes, { settings: settings({ budget: 100_00 }) })
    expect(ids(plan)).toEqual(['lobster', 'steak'])
    expect(plan.total).toBe(60_00)
    expect(plan.dinners.map((d) => d.costPerServing).sort()).toEqual([30_00, 30_00])
  })

  it('cheapestWeek minimizes the bill', () => {
    const plan = run(items, recipes, { settings: settings({ budget: 100_00, cheapestWeek: true }) })
    expect(ids(plan)).toEqual(['beans', 'rice'])
  })

  it('returns the cheapest week when nothing fits the budget', () => {
    const plan = run(items, recipes, { settings: settings({ budget: 1_00 }) })
    expect(ids(plan)).toEqual(['beans', 'rice'])
    expect(plan.total).toBeGreaterThan(1_00)
  })

  it('finds the week under budget even when every one-dinner change from the best-rated week stays over', () => {
    const pricey = 'abcdefghijklmnopqrst'.split('').map((id) => item(id, { basePrice: 7_00 }))
    const cheap = ['w', 'x', 'y', 'z'].map((id) => item(id, { basePrice: 5_00 }))
    const rs = [
      ...pricey.map((i) => recipe(`top-${i.id}`, { [i.id]: 100 }, { rating: 5, ratingCount: 2000 })),
      ...cheap.map((i) => recipe(`ok-${i.id}`, { [i.id]: 100 }, { rating: 4, ratingCount: 2000 })),
    ]
    // Any week with a $7 dinner is $22 or more. Only the four $5 dinners fit $20, and a random start
    // rarely holds three of them, the most one change can fix.
    const plan = run([...pricey, ...cheap], rs, { settings: settings({ nights: [0, 1, 2, 3], budget: 20_00 }) })
    expect(ids(plan)).toEqual(['ok-w', 'ok-x', 'ok-y', 'ok-z'])
  })

  it('over budget, still avoids a repeat that saves only a little', () => {
    const items = [item('a', { basePrice: 3_00 }), item('b', { basePrice: 3_00 }), item('c', { basePrice: 3_50 })]
    const rs = [
      recipe('pasta-a', { a: 100 }, { title: 'Lemon Pasta' }),
      recipe('pasta-b', { b: 100 }, { title: 'Garlic Pasta' }),
      recipe('stew', { c: 100 }, { title: 'Bean Stew' }),
    ]
    // Nothing fits $1. Two pastas are 50 cents cheaper than pasta and stew, which isn't worth a week of pasta.
    const plan = run(items, rs, { settings: settings({ budget: 1_00 }) })
    expect(ids(plan).filter((id) => id.startsWith('pasta'))).toHaveLength(1)
    expect(ids(plan)).toContain('stew')
  })

  it('prefers a pair that shares a perishable package over a pair that wastes it', () => {
    // Every recipe uses half a $6 package of a 5-day fridge green. Arugula A + arugula B buys one
    // package with nothing left; any other pair leaves two half packages ($6 of spoilage) behind.
    const fridge = { keeping: 'fridge' as const, shelfLifeDays: 5, basePrice: 6_00, aisle: 'Produce' as const }
    const greens = [item('arugula', fridge), item('spinach', fridge), item('kale', fridge)]
    const rs = [
      recipe('arugula-a', { arugula: 50 }),
      recipe('spinach', { spinach: 50 }),
      recipe('arugula-b', { arugula: 50 }),
      recipe('kale', { kale: 50 }),
    ]
    const plan = run(greens, rs, { settings: settings() })
    expect(ids(plan)).toEqual(['arugula-a', 'arugula-b'])
    expect(plan.total).toBe(6_00)
    expect(plan.leftovers).toEqual([])
    expect(plan.reuse).toEqual([{ itemId: 'arugula', recipeIds: plan.dinners.map((d) => d.recipeId) }])
    expect(plan.dinners.map((d) => d.costPerServing)).toEqual([3_00, 3_00])
  })

  it('lists a half-used package as a leftover with its use-by date', () => {
    const basil = item('basil', { keeping: 'fridge', shelfLifeDays: 5, aisle: 'Produce' })
    const plan = run([basil], [recipe('pesto', { basil: 50 })], { settings: settings({ nights: [2] }) })
    expect(plan.leftovers).toEqual([{ itemId: 'basil', name: 'basil', fraction: 0.5, keeping: 'fridge', useBy: '2026-10-31' }])
  })

  it('prices a dinner by what it uses, not by the whole staple jar', () => {
    const oil = item('olive-oil', { staple: true, basePrice: 9_00, packageSize: 500, aisle: 'Oils, sauces & staples' })
    const pasta = item('pasta', { basePrice: 2_00 })
    const plan = run([oil, pasta], [recipe('a', { pasta: 100, 'olive-oil': 25 })], { settings: settings({ nights: [0] }) })
    // 100 g of a $2 / 100 g package + 25 ml of a $9 / 500 ml bottle = $2.00 + $0.45. The bill still buys the bottle.
    expect(plan.dinners[0]!.costPerServing).toBe(2_45)
    expect(plan.total).toBe(11_00)
  })

  it('charges one package per staple, and nothing for staples the user owns', () => {
    const oil = item('olive-oil', { staple: true, basePrice: 9_00, packageSize: 500, aisle: 'Oils, sauces & staples' })
    const pasta = item('pasta', { basePrice: 2_00 })
    const rs = [recipe('a', { pasta: 100, 'olive-oil': 30 }), recipe('b', { pasta: 100, 'olive-oil': 600 })]
    // 600 + 30 ml is more than one 500 ml bottle, but a staple costs one package regardless.
    const notOwned = run([oil, pasta], rs, { settings: settings() })
    expect(notOwned.total).toBe(2 * 2_00 + 9_00)
    expect(notOwned.list.map((l) => l.itemId)).toEqual(['pasta', 'olive-oil']) // Pantry before Oils
    const owned = run([oil, pasta], rs, { settings: settings(), owned: ['olive-oil'] })
    expect(owned.total).toBe(2 * 2_00)
    expect(owned.list.map((l) => l.itemId)).toEqual(['pasta'])
  })

  it('excludes allergens, missing equipment, avoided ingredients and long recipes', () => {
    const it1 = item('x')
    const rs = [
      recipe('peanut', { x: 10 }, { rating: 5, allergens: ['peanuts'] }),
      recipe('airfry', { x: 10 }, { rating: 5, equipment: ['airFryer'] }),
      recipe('cilantro', { x: 10 }, { rating: 5, ingredients: [{ raw: '', name: 'Fresh Cilantro leaves', amount: 1, unit: '', itemId: 'x', qtyPerServing: 10 }] }),
      recipe('slow', { x: 10 }, { rating: 5, totalMinutes: 90 }),
      recipe('ok-oven', { x: 10 }, { rating: 4, equipment: ['oven'] }),
      recipe('ok', { x: 10 }, { rating: 4 }),
    ]
    const plan = run([it1], rs, {
      settings: settings({ allergies: ['peanuts'], equipment: ['oven'], customAvoid: ['cilantro'], maxMinutes: 45 }),
    })
    expect(ids(plan)).toEqual(['ok', 'ok-oven'])
  })

  it('leaves out an ingredient picked from the full list, however the recipe words it', () => {
    const items = [item('lemon', { name: 'Lemons' }), item('rice')]
    // The recipe's line reads "lemon"; the user picked "Lemons" from the catalog list.
    const rs = [recipe('lemony', { lemon: 50 }, { rating: 5, ratingCount: 2000 }), recipe('plain', { rice: 50 })]
    const plan = run(items, rs, { settings: settings({ nights: [0], customAvoid: ['Lemons'] }) })
    expect(ids(plan)).toEqual(['plain'])
    // Typed text matches singular and plural: \"anchovy\" leaves out a line named \"Anchovies\".
    const salty = [recipe('salty', { rice: 50 }, { rating: 5, ratingCount: 2000, ingredients: [{ raw: '6 anchovies', name: 'Anchovies', amount: 6, unit: '', itemId: null, qtyPerServing: 0 }] }), recipe('plain', { rice: 50 })]
    expect(ids(run(items, salty, { settings: settings({ nights: [0], customAvoid: ['anchovy'] }) }))).toEqual(['plain'])
  })

  it('honors the meatless-night count even when meat dinners rate higher', () => {
    const it1 = item('x')
    const meat = (id: string) => recipe(id, { x: 10 }, { rating: 5, diet: 'meat' })
    const veg = (id: string) => recipe(id, { x: 10 }, { rating: 4, diet: 'vegetarian' })
    const rs = [meat('m1'), meat('m2'), meat('m3'), veg('v1'), veg('v2'), veg('v3')]
    const plan = run([it1], rs, { settings: settings({ nights: [0, 1, 2], meatlessNights: 2 }) })
    const chosen = ids(plan)
    expect(chosen.filter((id) => id.startsWith('v'))).toHaveLength(2)
    expect(chosen.filter((id) => id.startsWith('m'))).toHaveLength(1)
  })

  it('Heart-healthy drops dinners over its sodium limit and serves fish twice, even when red meat rates higher', () => {
    const meat = { aisle: 'Meat & seafood' as const, diet: 'meat' as const }
    const fish = { aisle: 'Meat & seafood' as const, diet: 'fish' as const }
    const cuts = [item('flank-steak', meat), item('skirt-steak', meat), item('beef-chuck-roast', meat), item('salmon', fish), item('cod', fish)]
    const macros = { calories: 600, protein: 40, carbs: 30, fat: 20, fiber: 5, satFat: 4, sodium: 700 }
    const dinners = [
      recipe('flank', { 'flank-steak': 100 }, { rating: 4.5, ratingCount: 2000, diet: 'meat', macros }),
      recipe('skirt', { 'skirt-steak': 100 }, { rating: 4.5, ratingCount: 2000, diet: 'meat', macros }),
      // Just over Heart-healthy's 1,000 mg: only the limit keeps the best-rated dinner out.
      recipe('salty-roast', { 'beef-chuck-roast': 100 }, { rating: 5, ratingCount: 2000, diet: 'meat', macros: { ...macros, sodium: 1100 } }),
      recipe('salmon', { salmon: 100 }, { rating: 4, ratingCount: 2000, diet: 'fish', macros }),
      recipe('cod', { cod: 100 }, { rating: 4, ratingCount: 2000, diet: 'fish', macros }),
    ]
    const at = (health: Settings['health']) => ids(run(cuts, dinners, { settings: settings({ budget: 1000_00, nights: [0, 1, 2], health }) }))
    expect(at('any')).toContain('salty-roast')
    const heart = at('heart')
    expect(heart).not.toContain('salty-roast')
    expect(heart.filter((id) => id === 'salmon' || id === 'cod')).toHaveLength(2)
  })

  it('plans no more meatless nights than asked, even when they are cheaper and rate higher', () => {
    const items = [item('beef', { basePrice: 8_00, diet: 'meat', aisle: 'Meat & seafood' }), item('beans', { basePrice: 2_00 })]
    const rs = [
      recipe('m1', { beef: 100 }, { diet: 'meat' }),
      recipe('m2', { beef: 100 }, { diet: 'meat' }),
      recipe('v1', { beans: 100 }, { diet: 'vegetarian', rating: 5, ratingCount: 2000 }),
      recipe('v2', { beans: 100 }, { diet: 'vegetarian', rating: 5, ratingCount: 2000 }),
    ]
    const zero = run(items, rs, { settings: settings({ nights: [0, 1], meatlessNights: 0 }) })
    expect(ids(zero)).toEqual(['m1', 'm2'])
    const one = run(items, rs, { settings: settings({ nights: [0, 1], meatlessNights: 1 }) })
    expect(ids(one).filter((id) => id.startsWith('v'))).toHaveLength(1)
    // When only meatless dinners fit the budget, the budget still comes first.
    const tight = run(items, rs, { settings: settings({ nights: [0, 1], meatlessNights: 0, budget: 5_00 }) })
    expect(ids(tight)).toEqual(['v1', 'v2'])
  })

  it('a swap (keep the other nights, exclude the current dinner) changes exactly one night', () => {
    const it1 = item('x')
    const rs = Array.from({ length: 12 }, (_, i) => recipe(`r${i}`, { x: 10 }, { rating: 4 + i / 12 }))
    const s = settings({ nights: [0, 1, 2, 3, 4] })
    const first = run([it1], rs, { settings: s })
    expect(first.dinners).toHaveLength(5)
    const swapped = first.dinners[2]!
    const keep = first.dinners.filter((d) => d !== swapped).map((d) => ({ day: d.day, recipeId: d.recipeId }))
    const second = run([it1], rs, { settings: s, keep, exclude: [swapped.recipeId] })
    const changed = second.dinners.filter((d, i) => d.recipeId !== first.dinners[i]!.recipeId)
    expect(changed.map((d) => d.day)).toEqual([swapped.day])
    expect(new Set(second.dinners.map((d) => d.recipeId)).size).toBe(5)
  })

  it('only plans recipes NYT published within five years of the week', () => {
    const items = [item('a'), item('b')]
    // The week starts 2026-10-26, so the cutoff is 2021-10-26.
    const recent = recipe('recent', { a: 100 }, { published: '2021-10-26', rating: 4 })
    const old = recipe('old', { b: 100 }, { published: '2021-10-25', rating: 5, ratingCount: 5000 })
    expect(ids(run(items, [recent, old], { settings: settings({ nights: [0] }) }))).toEqual(['recent'])
  })

  it('steers away from the main ingredient of last week, not just the same dish', () => {
    const items = [item('extra-firm-tofu'), item('tempeh')]
    const rs = [
      recipe('tofu-new', { 'extra-firm-tofu': 100 }, { rating: 4.7, ratingCount: 2000 }),
      recipe('tempeh', { tempeh: 100 }, { rating: 4.5, ratingCount: 2000 }),
      recipe('tofu-last-week', { 'extra-firm-tofu': 100 }),
    ]
    const s = settings({ nights: [0] })
    expect(ids(run(items, rs, { settings: s, exclude: ['tofu-last-week'] }))).toEqual(['tofu-new'])
    const after = run(items, rs, { settings: s, exclude: ['tofu-last-week'], recent: [{ recipeId: 'tofu-last-week', weeksAway: 1 }] })
    expect(ids(after)).toEqual(['tempeh'])
  })

  it('is deterministic per week and varies across weeks', () => {
    const it1 = item('x')
    const rs = Array.from({ length: 40 }, (_, i) => recipe(`r${i}`, { x: 10 }, { rating: 4.5 }))
    const s = settings({ nights: [0, 1, 2] })
    const a = run([it1], rs, { settings: s, weekStart: '2026-10-26' })
    const b = run([it1], rs, { settings: s, weekStart: '2026-10-26' })
    expect(b).toEqual(a)
    const weeks = ['2026-11-02', '2026-11-09', '2026-11-16'].map((w) => ids(run([it1], rs, { settings: s, weekStart: w })).join())
    expect(new Set([ids(a).join(), ...weeks]).size).toBeGreaterThan(1)
  })
})

describe('grocery list', () => {
  it('says how much a counter or loose bin needs to sell when the package is more than the week uses', () => {
    const sausage = item('sausage', { aisle: 'Meat & seafood', diet: 'meat', packageSize: 539, packageLabel: '19 oz (5 links)', basePrice: 6_49, gPerCount: 108 })
    const onion = item('onion', { name: 'Yellow onions', aisle: 'Produce', packageSize: 1361, packageLabel: '3 lb bag', basePrice: 4_00, gPerCount: 225 })
    const tofu = item('extra-firm-tofu', { aisle: 'Produce', packageSize: 397, packageLabel: '14 oz' })
    const spinach = item('spinach', { aisle: 'Produce', packageSize: 142, packageLabel: '5 oz' })
    const cabbage = item('cabbage', { aisle: 'Produce', packageSize: 1361, packageLabel: '1 head (3 lb)' })
    const rs = [recipe('a', { sausage: 113, onion: 100, 'extra-firm-tofu': 50, spinach: 10, cabbage: 100 }, { diet: 'meat' })]
    const plan = run([sausage, onion, tofu, spinach, cabbage], rs, { settings: settings({ people: 4, nights: [0] }) })
    const need = Object.fromEntries(plan.list.map((l) => [l.itemId, l.need]))
    // 4 × 113 g = 452 g of a 539 g pack: a pound, about four 108 g links, worth $6.49 × 452 / 539.
    expect(need.sausage).toEqual({ label: '1 lb (4 links)', price: 5_44 })
    // 400 g of a 3 lb bag: 14 oz, about two 225 g onions, worth $4 × 400 / 1361.
    expect(need.onion).toEqual({ label: '14 oz (2 yellow onions)', price: 1_18 })
    // Sealed packages, and a head nobody sells part of, buy the package.
    expect([need['extra-firm-tofu'], need.spinach, need.cabbage]).toEqual([undefined, undefined, undefined])
  })

  it('leaves out the counter amount when the package is about what the week uses', () => {
    const sausage = item('sausage', { aisle: 'Meat & seafood', diet: 'meat', packageSize: 539, packageLabel: '19 oz (5 links)', gPerCount: 108 })
    const plan = run([sausage], [recipe('a', { sausage: 130 }, { diet: 'meat' })], { settings: settings({ people: 4, nights: [0] }) })
    expect(plan.list[0]!.need).toBeUndefined()
  })
})

describe('servings per night', () => {
  it('buys and prices a night for its own count while the other nights follow people', () => {
    const items = [item('rice'), item('beans')] // 100 g packages at $5
    const rs = [recipe('mon', { rice: 40 }), recipe('tue', { beans: 40 })]
    const plan = run(items, rs, {
      settings: settings({ people: 2 }),
      keep: [{ day: 0, recipeId: 'mon' }, { day: 1, recipeId: 'tue' }],
      servings: [{ day: 0, servings: 3 }],
    })
    // Monday: 3 × 40 g = 120 g, two packages. Tuesday: 2 × 40 g = 80 g, one.
    expect(plan.list.map((l) => [l.itemId, l.packages])).toEqual([['beans', 1], ['rice', 2]])
    const [mon, tue] = plan.dinners
    expect(mon).toMatchObject({ day: 0, servings: 3, costPerServing: 200 }) // $5 × 1.2 packages' worth ÷ 3
    expect(tue!.servings).toBeUndefined()
    expect(tue!.costPerServing).toBe(200)
  })
})

describe('swapOptions', () => {
  // Mon and Tue are kept and buy rice, chicken and lemon; Wed's current dinner uses only those, so a fit swap can too.
  const items = [item('rice'), item('chicken', { aisle: 'Meat & seafood', diet: 'meat' }), ...['beans', 'corn', 'tortillas', 'cotija', 'lentils', 'ghee', 'spinach', 'naan', 'lemon'].map((id) => item(id))]
  const recipes = [
    recipe('mon', { rice: 25, chicken: 25 }, { cuisine: 'Chinese' }),
    recipe('tue', { rice: 25, lemon: 25 }, { cuisine: 'Thai' }),
    recipe('wed', { rice: 25, chicken: 25 }, { cuisine: 'Korean' }),
    recipe('reuse', { rice: 25, chicken: 25 }, { cuisine: 'Korean', rating: 4.7 }),
    recipe('reuse2', { rice: 25, chicken: 25 }, { cuisine: 'Korean', rating: 4.5 }),
    recipe('reuse3', { rice: 25, chicken: 25 }, { cuisine: 'Korean', rating: 4.5 }),
    recipe('tacos', { beans: 25, corn: 25, tortillas: 25, cotija: 25 }, { cuisine: 'Mexican', rating: 5 }),
    recipe('dal', { lentils: 25, ghee: 25, spinach: 25, naan: 25 }, { cuisine: 'Indian', rating: 5 }),
    recipe('lemony', { rice: 25, lemon: 25 }, { cuisine: 'Korean', rating: 4.2 }),
  ]
  const options = swapOptions(
    {
      request: { weekStart: '2026-10-26', owned: [], settings: settings({ nights: [0, 1, 2] }), keep: [{ day: 0, recipeId: 'mon' }, { day: 1, recipeId: 'tue' }], exclude: ['wed'] },
      recipes,
      catalog: new Map(items.map((i) => [i.id, i])),
      prices: new Map(items.map((i) => [i.id, { itemId: i.id, price: i.basePrice, source: 'estimate' as const }])),
      storeId: 'osm:node/1',
    },
    2,
    'wed',
  )
  const byKind = (k: string) => options.filter((o) => o.kind === k)

  it('leads with the option that keeps the grocery list unchanged, even over higher-rated dinners', () => {
    expect(byKind('fit')[0]).toMatchObject({ recipeId: 'reuse', adds: [], drops: [], totalDelta: 0 })
  })

  it('offers different ideas that bring new groceries and differ from each other', () => {
    const different = byKind('different')
    expect(different.map((o) => o.recipeId).sort()).toEqual(['dal', 'tacos'])
    expect(different.every((o) => o.adds.length >= 3 && o.totalDelta > 0)).toBe(true)
  })

  it('never suggests the dinner being replaced or a night already kept', () => {
    expect(options.map((o) => o.recipeId)).not.toContain('wed')
    expect(options.map((o) => o.recipeId)).not.toContain('mon')
  })
})

