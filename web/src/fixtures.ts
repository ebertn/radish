// Typed stand-ins for the API, used only when VITE_FIXTURES=1. Content mirrors the design mockups.
import type {
  Aisle,
  CatalogItem,
  DietLevel,
  Equipment,
  ItemId,
  Leftover,
  ListLine,
  Phase,
  PlanRequest,
  SwapOption,
  SwapRequest,
  PlannedDinner,
  Recipe,
  RecipeId,
  RecipeIngredient,
  Store,
  WeekPlan,
} from '../../shared/domain'
import { addDays } from './dates'
import type { Persisted } from './state'

const IMAGE = 'https://static01.nyt.com/images/2025/07/02/multimedia/MC-Panzanella-jhfm/MC-Panzanella-jhfm-mediumSquareAt3X.jpg'

// ---------- Catalog ----------

type ItemOpts = Partial<Pick<CatalogItem, 'diet' | 'keeping' | 'shelfLifeDays' | 'staple' | 'gPerMl' | 'gPerCount'>>

function item(
  id: ItemId,
  name: string,
  aisle: Aisle,
  unit: CatalogItem['unit'],
  packageSize: number,
  packageLabel: string,
  price: number,
  opts: ItemOpts = {},
): CatalogItem {
  const staple = opts.staple ?? (aisle === 'Oils, sauces & staples' || aisle === 'Spices')
  return {
    id,
    name,
    aisle,
    unit,
    packageSize,
    packageLabel,
    basePrice: Math.round(price * 100),
    diet: opts.diet ?? 'vegan',
    allergens: [],
    avoid: [],
    keeping: opts.keeping ?? (staple ? 'shelf' : 'fridge'),
    shelfLifeDays: opts.shelfLifeDays ?? (staple ? 365 : 5),
    staple,
    searchTerm: name.toLowerCase(),
    gPerMl: opts.gPerMl,
    gPerCount: opts.gPerCount,
  }
}

const P: Aisle = 'Produce'
const M: Aisle = 'Meat & seafood'
const D: Aisle = 'Dairy & eggs'
const O: Aisle = 'Oils, sauces & staples'
const S: Aisle = 'Spices'
const PA: Aisle = 'Pantry'

export const CATALOG: CatalogItem[] = [
  item('arugula', 'Arugula', P, 'g', 142, '5 oz', 4.71),
  item('avocado', 'Avocado', P, 'count', 1, '1 count', 2.01),
  item('bell-pepper', 'Bell pepper', P, 'count', 1, '1 count', 1.31),
  item('broccoli', 'Broccoli', P, 'g', 454, '1 lb', 2.66),
  item('carrots', 'Carrots', P, 'g', 907, '2 lb', 3.36, { shelfLifeDays: 21 }),
  item('cherry-tomatoes', 'Cherry tomatoes', P, 'g', 284, '10 oz', 5.16),
  item('cilantro', 'Cilantro', P, 'count', 1, '1 bunch', 1.29),
  item('english-cucumber', 'English cucumber', P, 'count', 1, '1 count', 1.99),
  item('garlic', 'Garlic', P, 'count', 10, '1 head', 0.89, { shelfLifeDays: 30 }),
  item('lemon', 'Lemon', P, 'count', 1, '1 count', 0.99),
  item('lime', 'Lime', P, 'count', 1, '1 count', 0.59),
  item('red-onion', 'Red onion', P, 'count', 1, '1 count', 1.49),
  item('yellow-onion', 'Yellow onion', P, 'count', 1, '1 count', 1.19),
  item('chicken-breast', 'Chicken breasts, boneless', M, 'g', 340, '12 oz', 10.49, { diet: 'meat', keeping: 'freezer', shelfLifeDays: 2 }),
  item('shrimp', 'Shrimp, frozen', 'Frozen', 'g', 340, '12 oz', 12.49, { diet: 'fish', keeping: 'freezer', shelfLifeDays: 90 }),
  item('feta', 'Feta', D, 'g', 170, '6 oz', 4.99, { diet: 'vegetarian', shelfLifeDays: 7 }),
  item('parmesan', 'Parmesan', D, 'g', 142, '5 oz', 6.49, { diet: 'vegetarian', shelfLifeDays: 28 }),
  item('greek-yogurt', 'Greek yogurt', D, 'g', 454, '16 oz', 4.29, { diet: 'vegetarian', shelfLifeDays: 7 }),
  item('pita', 'Pita bread', 'Bakery', 'count', 2, '2 count', 3.49, { keeping: 'freezer', shelfLifeDays: 60 }),
  item('quinoa', 'Quinoa', PA, 'g', 340, '12 oz', 6.75, { gPerMl: 0.72, keeping: 'shelf', shelfLifeDays: 365 }),
  item('tomato-sauce', 'Tomato sauce', PA, 'ml', 444, '15 oz', 1.79, { keeping: 'freezer', shelfLifeDays: 90 }),
  item('vegetable-broth', 'Vegetable broth', PA, 'ml', 946, '32 oz', 3.29, { keeping: 'freezer', shelfLifeDays: 90 }),
  item('cannellini', 'Cannellini beans', PA, 'g', 425, '15 oz', 1.59, { keeping: 'fridge', shelfLifeDays: 4 }),
  item('olives', 'Kalamata olives', PA, 'g', 170, '6 oz', 4.49, { keeping: 'fridge', shelfLifeDays: 21 }),
  item('tahini', 'Tahini', PA, 'g', 454, '16 oz', 6.99, { keeping: 'shelf', shelfLifeDays: 180 }),
  // Pantry staples (Kitchen)
  item('apple-cider-vinegar', 'Apple cider vinegar', O, 'ml', 473, '16 oz', 4.04),
  item('bbq-sauce', 'BBQ sauce', O, 'ml', 510, '18 oz', 4.04),
  item('baking-powder', 'Baking powder', O, 'g', 227, '8 oz', 3.09),
  item('baking-soda', 'Baking soda', O, 'g', 454, '16 oz', 1.74),
  item('balsamic-vinegar', 'Balsamic vinegar', O, 'ml', 473, '16 oz', 5.39),
  item('brown-sugar', 'Brown sugar', O, 'g', 907, '2 lb', 4.44),
  item('buffalo-sauce', 'Buffalo wing sauce', O, 'ml', 355, '12 oz', 4.71),
  item('cornstarch', 'Cornstarch', O, 'g', 454, '16 oz', 3.36),
  item('dijon', 'Dijon mustard', O, 'g', 227, '8 oz', 4.04),
  item('dried-beans', 'Dried beans', O, 'g', 454, '1 lb', 2.28),
  item('red-wine', 'Dry red wine (cooking)', O, 'ml', 750, '25 oz', 5.99),
  item('honey', 'Honey', O, 'g', 340, '12 oz', 4.99),
  item('hot-sauce', 'Hot sauce', O, 'ml', 148, '5 oz', 2.49),
  item('kosher-salt', 'Kosher salt', O, 'g', 1361, '3 lb', 4.29),
  item('mayonnaise', 'Mayonnaise', O, 'g', 850, '30 oz', 5.29),
  item('olive-oil', 'Olive oil', O, 'ml', 500, '16.9 oz', 8.99),
  item('rice-vinegar', 'Rice vinegar', O, 'ml', 355, '12 oz', 2.99),
  item('soy-sauce', 'Soy sauce', O, 'ml', 444, '15 oz', 3.49),
  item('vegetable-oil', 'Vegetable oil', O, 'ml', 1420, '48 oz', 4.99),
  item('black-pepper', 'Black pepper', S, 'g', 113, '4 oz', 4.99),
  item('chili-powder', 'Chili powder', S, 'g', 71, '2.5 oz', 2.99),
  item('cumin', 'Ground cumin', S, 'g', 57, '2 oz', 3.49),
  item('oregano', 'Dried oregano', S, 'g', 28, '1 oz', 2.79),
  item('garlic-powder', 'Garlic powder', S, 'g', 85, '3 oz', 2.99),
  item('paprika', 'Paprika', S, 'g', 71, '2.5 oz', 2.99),
  item('ranch-seasoning', 'Ranch seasoning', S, 'g', 28, '1 oz', 1.99),
  item('flour', 'All-purpose flour', PA, 'g', 2268, '5 lb', 4.29, { staple: true, keeping: 'shelf' }),
  item('rice', 'Long-grain rice', PA, 'g', 907, '2 lb', 3.49, { staple: true, keeping: 'shelf' }),
  item('sugar', 'Granulated sugar', PA, 'g', 1814, '4 lb', 3.99, { staple: true, keeping: 'shelf' }),
]

const byId = new Map(CATALOG.map((c) => [c.id, c]))

// ---------- Recipes ----------

// [raw name, amount, unit, itemId, qtyPerServing in the item's base unit]
type Ing = [string, number | null, string, ItemId | null, number]

function ingredients(list: Ing[]): RecipeIngredient[] {
  return list.map(([name, amount, unit, itemId, qty]) => ({
    raw: `${amount ?? ''} ${unit} ${name}`.trim(),
    name,
    amount,
    unit,
    itemId,
    qtyPerServing: qty,
  }))
}

function step(verb: string, text: string, timer?: [number, number]) {
  return { verb, text, timer: timer ? { minMinutes: timer[0], maxMinutes: timer[1] } : null }
}

interface RecipeSeed {
  id: RecipeId
  title: string
  cuisine: string
  minutes: number
  rating: number
  ratingCount: number
  diet: DietLevel
  equipment: Equipment[]
  ingredients: Ing[]
  phases?: Phase[]
  difficulty?: Recipe['difficulty']
  cleanup?: Recipe['cleanup']
}

function genericPhases(seed: RecipeSeed): Phase[] {
  const names = seed.ingredients.map((i) => i[0].toLowerCase())
  return [
    {
      title: 'Prep',
      minutes: Math.round(seed.minutes * 0.3),
      steps: [
        step('Gather', `and measure the ${names.slice(0, 3).join(', ')}.`),
        step('Chop', `the ${names.slice(3, 5).join(' and ') || 'vegetables'} into bite-size pieces.`),
      ],
    },
    {
      title: 'Cook',
      minutes: Math.round(seed.minutes * 0.55),
      steps: [
        step('Heat', 'a large skillet over medium-high until it shimmers.'),
        step('Cook', `the ${names[0]} until browned and cooked through.`, [8, 10]),
        step('Add', 'the remaining ingredients and simmer until everything is tender.', [5, 5]),
      ],
    },
    {
      title: 'Serve',
      minutes: Math.max(2, seed.minutes - Math.round(seed.minutes * 0.3) - Math.round(seed.minutes * 0.55)),
      steps: [step('Season', 'with salt and pepper to taste, then divide among bowls.')],
    },
  ]
}

const TAHINI_PHASES: Phase[] = [
  {
    title: 'Prep & quinoa',
    minutes: 20,
    steps: [
      step('Rinse', 'the quinoa under cold running water in a fine sieve until the water runs clear, then combine it with ¾ cup water and a big pinch of salt in a saucepan.'),
      step('Bring', 'to a boil over high heat, then cover, drop the heat to low, and simmer until the grains are tender and the water is absorbed.', [15, 15]),
      step('Mince', '1 clove of the garlic and grate the last clove to a paste on the fine side of a box grater, keeping the two separate.'),
      step('Halve', 'the cherry tomatoes, dice the English cucumber into 1/2-inch pieces, and cut the lemon in half.'),
      step('Pat', 'the chicken breasts dry, season both sides generously with salt, and rub with the minced garlic and ¾ teaspoon of the olive oil.'),
    ],
  },
  {
    title: 'Sear chicken',
    minutes: 14,
    steps: [
      step('Heat', '¾ teaspoon of the olive oil in a large skillet over medium-high until it shimmers.'),
      step('Lay', 'the chicken breasts in the pan and sear undisturbed until deeply golden underneath.', [5, 6]),
      step('Flip', 'the breasts, lower the heat to medium, and cook until the thickest part registers 165°F on an instant-read thermometer.', [6, 7]),
      step('Transfer', 'the chicken to a board, squeeze the juice of ¼ lemon over it, and let it rest before slicing across the grain.', [5, 5]),
    ],
  },
  {
    title: 'Tahini sauce',
    minutes: 3,
    steps: [
      step('Whisk', 'the tahini with the grated garlic paste and the juice of ¼ lemon in a small bowl; it will seize and thicken.'),
      step('Stream', 'in cold water a tablespoon at a time, whisking, until the sauce is pourable and the colour of heavy cream.'),
      step('Season', 'with salt and more lemon juice to taste — it should be sharp enough to cut the quinoa.'),
    ],
  },
  {
    title: 'Assemble',
    minutes: 5,
    steps: [
      step('Fluff', 'the quinoa with a fork and toss it with the remaining ¾ teaspoon olive oil, the juice of ¼ lemon, and salt.'),
      step('Spoon', 'the quinoa into a bowl and pile the arugula on one side of it.'),
      step('Scatter', 'the cucumber and cherry tomatoes over the arugula, then fan the sliced chicken across the grains.'),
      step('Drizzle', 'the garlic tahini sauce generously over everything and spoon any chicken resting juices from the board on top.'),
    ],
  },
]

const SEEDS: RecipeSeed[] = [
  {
    id: '1025760',
    title: 'Garlic Tahini Chicken Grain Bowls with Arugula',
    cuisine: 'Middle Eastern',
    minutes: 30,
    rating: 4.6,
    ratingCount: 1284,
    diet: 'meat',
    equipment: [],
    difficulty: 'Moderate',
    cleanup: 'Moderate',
    phases: TAHINI_PHASES,
    ingredients: [
      ['Chicken breasts, boneless', 6, 'oz', 'chicken-breast', 170],
      ['Quinoa', 0.375, 'cup', 'quinoa', 64],
      ['Arugula', 1.5, 'oz', 'arugula', 42],
      ['Tahini', 1, 'tbsp', 'tahini', 15],
      ['English cucumber', 0.25, '', 'english-cucumber', 0.25],
      ['Cherry tomatoes', 2.5, 'oz', 'cherry-tomatoes', 71],
      ['Lemon', 0.75, '', 'lemon', 0.75],
      ['Garlic', 1, 'clove', 'garlic', 1],
      ['Olive oil', 2.25, 'tsp', 'olive-oil', 11],
      ['Kosher salt', 0.25, 'tsp', 'kosher-salt', 1.5],
    ],
  },
  {
    id: '1024311',
    title: 'Shrimp Fajita Bowls with Charred Peppers',
    cuisine: 'Mexican',
    minutes: 25,
    rating: 4.5,
    ratingCount: 2210,
    diet: 'fish',
    equipment: [],
    ingredients: [
      ['Shrimp, peeled and deveined', 9, 'oz', 'shrimp', 255],
      ['Bell pepper', 1, '', 'bell-pepper', 1],
      ['Red onion', 0.5, '', 'red-onion', 0.5],
      ['Avocado', 1, '', 'avocado', 1],
      ['Lime', 1, '', 'lime', 1],
      ['Cilantro', 0.5, 'bunch', 'cilantro', 0.5],
      ['Chili powder', 1, 'tsp', 'chili-powder', 2.6],
      ['Ground cumin', 0.5, 'tsp', 'cumin', 1],
      ['Long-grain rice', 0.33, 'cup', 'rice', 62],
      ['Olive oil', 1, 'tbsp', 'olive-oil', 15],
    ],
  },
  {
    id: '1022987',
    title: 'Baked Ranch Chicken with Broccoli',
    cuisine: 'American',
    minutes: 35,
    rating: 4.4,
    ratingCount: 896,
    diet: 'meat',
    equipment: ['oven'],
    difficulty: 'Easy',
    cleanup: 'Easy',
    ingredients: [
      ['Chicken breasts, boneless', 6, 'oz', 'chicken-breast', 170],
      ['Broccoli', 8, 'oz', 'broccoli', 454],
      ['Greek yogurt', 2, 'tbsp', 'greek-yogurt', 30],
      ['Ranch seasoning', 1, 'tbsp', 'ranch-seasoning', 8],
      ['Lemon', 0.25, '', 'lemon', 0.25],
      ['Olive oil', 1, 'tbsp', 'olive-oil', 15],
      ['Kosher salt', 0.5, 'tsp', 'kosher-salt', 3],
    ],
  },
  {
    id: '1026120',
    title: 'Greek Salad Bowls with Warm Pita',
    cuisine: 'Greek',
    minutes: 20,
    rating: 4.7,
    ratingCount: 1532,
    diet: 'vegetarian',
    equipment: [],
    difficulty: 'Easy',
    cleanup: 'Easy',
    ingredients: [
      ['Pita bread', 2, '', 'pita', 2],
      ['Feta', 2, 'oz', 'feta', 57],
      ['Kalamata olives', 6, 'oz', 'olives', 170],
      ['English cucumber', 0.75, '', 'english-cucumber', 0.75],
      ['Cherry tomatoes', 7.5, 'oz', 'cherry-tomatoes', 213],
      ['Red onion', 0.5, '', 'red-onion', 0.5],
      ['Dried oregano', 0.5, 'tsp', 'oregano', 0.5],
      ['Olive oil', 1, 'tbsp', 'olive-oil', 15],
    ],
  },
  {
    id: '1021544',
    title: 'Weeknight Minestrone with Parmesan',
    cuisine: 'Italian',
    minutes: 40,
    rating: 4.6,
    ratingCount: 3120,
    diet: 'vegetarian',
    equipment: [],
    ingredients: [
      ['Carrots', 2, '', 'carrots', 907],
      ['Yellow onion', 1, '', 'yellow-onion', 1],
      ['Garlic', 9, 'clove', 'garlic', 9],
      ['Cannellini beans', 15, 'oz', 'cannellini', 425],
      ['Tomato sauce', 5, 'fl oz', 'tomato-sauce', 150],
      ['Vegetable broth', 0.25, 'cup', 'vegetable-broth', 60],
      ['Parmesan', 5, 'oz', 'parmesan', 142],
      ['Cilantro', 0.5, 'bunch', 'cilantro', 0.5],
      ['Olive oil', 1, 'tbsp', 'olive-oil', 15],
    ],
  },
  {
    id: '1020871',
    title: 'Crispy Air-Fryer Chickpea Tacos',
    cuisine: 'Mexican',
    minutes: 25,
    rating: 4.3,
    ratingCount: 640,
    diet: 'vegan',
    equipment: ['airFryer'],
    ingredients: [
      ['Cannellini beans', 15, 'oz', 'cannellini', 425],
      ['Avocado', 1, '', 'avocado', 1],
      ['Lime', 1, '', 'lime', 1],
      ['Red onion', 0.5, '', 'red-onion', 0.5],
      ['Chili powder', 1, 'tsp', 'chili-powder', 2.6],
      ['Olive oil', 1, 'tbsp', 'olive-oil', 15],
    ],
  },
  {
    id: '1019932',
    title: 'Lemony Orzo with Roasted Broccoli',
    cuisine: 'Mediterranean',
    minutes: 30,
    rating: 4.5,
    ratingCount: 1102,
    diet: 'vegetarian',
    equipment: ['oven'],
    ingredients: [
      ['Broccoli', 8, 'oz', 'broccoli', 454],
      ['Parmesan', 1, 'oz', 'parmesan', 28],
      ['Lemon', 1, '', 'lemon', 1],
      ['Garlic', 2, 'clove', 'garlic', 2],
      ['Olive oil', 1, 'tbsp', 'olive-oil', 15],
    ],
  },
  {
    id: '1018455',
    title: 'Sheet-Pan Chicken Shawarma with Yogurt Sauce',
    cuisine: 'Middle Eastern',
    minutes: 45,
    rating: 4.7,
    ratingCount: 4210,
    diet: 'meat',
    equipment: ['oven'],
    ingredients: [
      ['Chicken breasts, boneless', 6, 'oz', 'chicken-breast', 170],
      ['Greek yogurt', 0.25, 'cup', 'greek-yogurt', 60],
      ['Red onion', 1, '', 'red-onion', 1],
      ['Pita bread', 2, '', 'pita', 2],
      ['Ground cumin', 1, 'tsp', 'cumin', 2],
      ['Paprika', 1, 'tsp', 'paprika', 2],
    ],
  },
]

function toRecipe(seed: RecipeSeed): Recipe {
  return {
    id: seed.id,
    course: 'main',
    serveWith: [],
    sides: [],
    roundness: 1,
    url: `https://cooking.nytimes.com/recipes/${seed.id}`,
    title: seed.title,
    image: IMAGE,
    rating: seed.rating,
    ratingCount: seed.ratingCount,
    published: '2025-06-01',
    totalMinutes: seed.minutes,
    prepMinutes: Math.round(seed.minutes / 3),
    cookMinutes: seed.minutes - Math.round(seed.minutes / 3),
    cuisine: seed.cuisine,
    servings: 4,
    ingredients: ingredients(seed.ingredients),
    phases: seed.phases ?? genericPhases(seed),
    equipment: seed.equipment,
    diet: seed.diet,
    allergens: [],
    avoid: [],
    styles: [],
    difficulty: seed.difficulty ?? 'Moderate',
    cleanup: seed.cleanup ?? 'Easy',
    kidFriendly: seed.cuisine === 'American',
    macros: null,
  }
}

const RECIPES = new Map(SEEDS.map((s) => [s.id, toRecipe(s)]))

export async function fixtureRecipe(id: RecipeId): Promise<Recipe> {
  await delay(120)
  const recipe = RECIPES.get(id)
  if (!recipe) throw new Error(`No recipe ${id}`)
  return recipe
}

// ---------- Stores ----------

const STORES: Store[] = [
  { id: 'osm:way/101', name: 'Whole Foods Market', chain: 'whole-foods', address: '11737 San Vicente Blvd', distanceKm: 1.4, priceSource: 'estimate',  priceIndex: 1.3, logo: null },
  { id: 'kroger:70300022', name: 'Ralphs', chain: 'ralphs', address: '10861 Weyburn Ave', distanceKm: 1.9, priceSource: 'live', priceIndex: 1.05, logo: null },
  { id: 'osm:way/102', name: "Trader Joe's", chain: 'trader-joes', address: '10850 National Blvd', distanceKm: 3.2, priceSource: 'estimate', priceIndex: 0.92, logo: null },
]

export async function fixtureStores(zip: string): Promise<Store[]> {
  await delay(150)
  return /^\d{5}$/.test(zip) ? STORES : []
}

// ---------- Planner ----------

const COST: Record<RecipeId, number> = {
  '1025760': 529,
  '1024311': 572,
  '1022987': 363,
  '1026120': 418,
  '1021544': 336,
  '1020871': 287,
  '1019932': 301,
  '1018455': 455,
}

const PRICE_FACTOR: Record<string, number> = { 'whole-foods': 1, ralphs: 0.86, 'trader-joes': 0.92 }

export async function fixturePlan(req: PlanRequest): Promise<WeekPlan> {
  await delay(260)
  const store = STORES.find((s) => s.id === req.settings.storeId) ?? STORES[0]!
  const factor = PRICE_FACTOR[store.chain] ?? 1
  const nights = [...req.settings.nights].sort()
  const exclude = new Set(req.exclude ?? [])
  const kept = new Map((req.keep ?? []).map((k) => [k.day, k.recipeId]))
  const used = new Set(kept.values())
  // Rotate the pool by week so each week reads differently, but next week matches the mockups.
  const weekIndex = Math.round((Date.parse(req.weekStart) - Date.parse('2026-10-26')) / (7 * 86_400_000))
  const pool = SEEDS.map((s) => s.id)
  const rotated = pool.map((_, i) => pool[(((i + weekIndex * 2) % pool.length) + pool.length) % pool.length]!)

  const dinners: PlannedDinner[] = []
  for (const day of nights) {
    const recipeId = kept.get(day) ?? rotated.find((id) => !used.has(id) && !exclude.has(id))
    if (!recipeId) continue
    used.add(recipeId)
    const r = RECIPES.get(recipeId)!
    dinners.push({ day, recipeId, title: r.title, image: r.image, cuisine: r.cuisine, totalMinutes: r.totalMinutes, sides: [], costPerServing: Math.round(COST[recipeId]! * factor) })
  }

  const owned = new Set(req.owned)
  const need = new Map<ItemId, { qty: number; usedBy: RecipeId[] }>()
  for (const d of dinners) {
    for (const ing of RECIPES.get(d.recipeId)!.ingredients) {
      if (!ing.itemId) continue
      const entry = need.get(ing.itemId) ?? { qty: 0, usedBy: [] }
      entry.qty += ing.qtyPerServing * req.settings.people
      if (!entry.usedBy.includes(d.recipeId)) entry.usedBy.push(d.recipeId)
      need.set(ing.itemId, entry)
    }
  }

  const list: ListLine[] = []
  const leftovers: Leftover[] = []
  for (const [itemId, { qty, usedBy }] of need) {
    const c = byId.get(itemId)!
    const packages = Math.max(1, Math.ceil(qty / c.packageSize - 1e-9))
    if (c.staple && owned.has(itemId)) continue
    if (!c.staple) {
      list.push({
        itemId,
        name: c.name,
        aisle: c.aisle,
        packages,
        packageLabel: c.packageLabel,
        price: Math.round(packages * c.basePrice * factor),
        source: store.priceSource,
        usedBy,
      })
    }
    const fraction = packages - qty / c.packageSize
    if (!c.staple && fraction > 0.1 && c.keeping !== 'shelf') {
      leftovers.push({ itemId, name: c.name, fraction: Math.min(1, fraction), keeping: c.keeping, useBy: addDays(req.weekStart, c.shelfLifeDays + 2) })
    }
  }
  list.sort((a, b) => a.name.localeCompare(b.name))
  const total = list.reduce((sum, l) => sum + l.price, 0)
  const reuse = [...need].filter(([, v]) => v.usedBy.length > 1).map(([itemId, v]) => ({ itemId, recipeIds: v.usedBy }))
  return { weekStart: req.weekStart, storeId: store.id, dinners, list, total, leftovers, reuse }
}

// Every unused fixture recipe, priced by re-planning the week with it; the first three count as fits.
export async function fixtureSwapOptions(req: SwapRequest): Promise<SwapOption[]> {
  const base = await fixturePlan(req.keep ? { ...req, keep: [...req.keep, { day: req.day, recipeId: req.replacing }] } : req)
  const taken = new Set([...(req.keep ?? []).map((k) => k.recipeId), ...(req.exclude ?? []), req.replacing])
  const ids = SEEDS.map((s) => s.id).filter((id) => !taken.has(id)).slice(0, 5)
  const plans = await Promise.all(ids.map((id) => fixturePlan({ ...req, keep: [...(req.keep ?? []), { day: req.day, recipeId: id }] })))
  return ids.map((id, i) => {
    const r = RECIPES.get(id)!
    const plan = plans[i]!
    const names = (p: WeekPlan) => new Set(p.list.map((l) => l.name))
    return {
      kind: i < 3 ? 'fit' : 'different',
      recipeId: id,
      title: r.title,
      image: r.image,
      cuisine: r.cuisine,
      totalMinutes: r.totalMinutes,
      rating: r.rating,
      costPerServing: plan.dinners.find((d) => d.day === req.day)?.costPerServing ?? 0,
      totalDelta: plan.total - base.total,
      adds: [...names(plan)].filter((n) => !names(base).has(n)),
      drops: [...names(base)].filter((n) => !names(plan).has(n)),
    }
  })
}

// ---------- Seed state matching the mockups ----------

export function fixtureSeed(): Partial<Persisted> {
  return {
    owned: ['apple-cider-vinegar', 'baking-powder', 'baking-soda', 'brown-sugar', 'cornstarch', 'dijon', 'olive-oil', 'kosher-salt', 'black-pepper', 'chili-powder', 'cumin', 'oregano', 'ranch-seasoning', 'rice'],
    thumbs: {
      '1025760': { up: 16, down: 3, mine: 0 },
      '1024311': { up: 125, down: 15, mine: 0 },
      '1022987': { up: 110, down: 9, mine: 0 },
      '1026120': { up: 64, down: 4, mine: 0 },
      '1021544': { up: 41, down: 2, mine: 0 },
    },
    freezer: [
      { itemId: 'shrimp', name: 'Shrimp, frozen', fraction: 0.25, frozenOn: '2026-10-26' },
      { itemId: 'tomato-sauce', name: 'Tomato sauce', fraction: 0.66, frozenOn: '2026-10-26' },
      { itemId: 'vegetable-broth', name: 'Vegetable broth', fraction: 0.94, frozenOn: '2026-10-26' },
    ],
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

