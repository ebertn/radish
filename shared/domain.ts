// The contract shared by the recipe pipeline, the planner, and the UI.
// Every money value is integer cents. Every quantity is in the item's base unit.

export type Cents = number
export type ItemId = string // catalog key, e.g. "chicken-breast"
export type RecipeId = string // NYT numeric id, e.g. "1017518"
export type IsoDate = string // "2026-10-26"

// ---------- Grocery catalog ----------

export type BaseUnit = 'g' | 'ml' | 'count'

export type Aisle =
  | 'Produce'
  | 'Meat & seafood'
  | 'Dairy & eggs'
  | 'Bakery'
  | 'Frozen'
  | 'Pantry'
  | 'Oils, sauces & staples'
  | 'Spices'

export type Allergen = 'dairy' | 'eggs' | 'gluten' | 'peanuts' | 'treeNuts' | 'soy' | 'sesame' | 'shellfish' | 'fish'

export type Avoidable =
  | 'pork'
  | 'beef'
  | 'mushrooms'
  | 'seafood'
  | 'olives'
  | 'spicy'
  | 'tofu'
  | 'eggplant'
  | 'coconut'
  | 'cilantro'
  | 'fetaGoat'

// Lowest diet an item is compatible with. 'meat' excludes it from pescatarian and below.
// How hard the planner leans on nutrition (shared/health.ts holds what each level asks for).
export type HealthLevel = 'any' | 'balanced' | 'heart' | 'dense'

export type DietLevel = 'meat' | 'fish' | 'vegetarian' | 'vegan'

// How a leftover of this item keeps once the package is opened.
export type Keeping = 'fridge' | 'freezer' | 'shelf'

export interface CatalogItem {
  id: ItemId
  name: string // display name on the grocery list: "Cherry tomatoes"
  aisle: Aisle
  unit: BaseUnit
  // What one purchasable package holds, and how it reads on the list ("1× 5 oz").
  packageSize: number // in `unit`
  packageLabel: string // "5 oz", "1 count", "2 lb"
  basePrice: Cents // national-average shelf price for one package
  diet: DietLevel
  allergens: Allergen[]
  avoid: Avoidable[]
  keeping: Keeping
  shelfLifeDays: number // after opening
  staple: boolean // lives in Kitchen's pantry list; bought once, lasts many weeks
  searchTerm: string // query sent to a live price API (Kroger product search)
  gPerMl?: number // density, when recipes measure a gram-based item by volume (quinoa by the cup)
  gPerCount?: number // weight of one piece: counts a gram-based item ("2 carrots"), or weighs a counted one (limes sold per lb)
}

// Recipe pages show a whole-ingredient photo for every item except spices; scripts/ingredient-images.ts makes them.
export const ingredientPhoto = (item: Pick<CatalogItem, 'id' | 'aisle'>) => (item.aisle === 'Spices' ? null : `/ingredients/${item.id}.webp`)

// ---------- Recipes ----------

// The slice of a recipe the planner reads. Browsers that plan locally download only this.
export const PLAN_RECIPE_FIELDS = ['id', 'title', 'image', 'rating', 'ratingCount', 'published', 'totalMinutes', 'cuisine', 'diet', 'allergens', 'avoid', 'equipment', 'styles', 'kidFriendly', 'roundness', 'sides', 'macros'] as const
export type PlanRecipe = Pick<Recipe, (typeof PLAN_RECIPE_FIELDS)[number]> & { ingredients: Pick<RecipeIngredient, 'name' | 'itemId' | 'qtyPerServing' | 'also'>[] }

// Per serving, as NYT publishes it: calories in kcal, sodium in mg, the rest in grams.
export interface Macros {
  calories: number
  protein: number
  carbs: number
  fat: number
  fiber: number
  satFat: number
  sodium: number
}

export type Equipment = 'oven' | 'slowCooker' | 'airFryer'
export type EatingStyle = 'paleo' | 'keto' | 'highProtein' | 'lowerCarb' | 'mediterranean'
export type Level = 'Easy' | 'Moderate' | 'Involved'

export interface RecipeIngredient {
  raw: string // NYT line, kept for fidelity
  name: string // "Chicken breasts, boneless"
  // Kitchen amount for ONE serving in the recipe's own unit, for display.
  // The UI scales it and renders it with shared/quantity.ts ("¼ cup plus 2 tbsp", "2¼ tsp").
  amount: number | null // null = "to taste" / unquantified
  unit: string // "cup", "tbsp", "oz", "clove", "" for bare counts
  itemId: ItemId | null // null = unmatched; costed at 0, still shown
  qtyPerServing: number // in the catalog item's base unit, for costing; 0 when unquantified
  also?: ItemId[] // other items the line names, for tags only: "Lime wedges, sour cream, queso fresco, for serving"
  unmatched?: true // a quantified line no catalog item matched ("2 squabs"): its protein shows only in NYT's macros
  part?: string // in a dinner made of two recipes, which one this line belongs to: "Rice"
}

export interface Step {
  verb: string // bolded lead word: "Rinse"
  text: string // remainder of the sentence
  timer: { minMinutes: number; maxMinutes: number } | null // "5-6 m" chip
}

export interface Phase {
  title: string // "Prep & quinoa"
  minutes: number
  steps: Step[]
}

export interface Recipe {
  id: RecipeId
  url: string
  title: string
  image: string // hero image URL (square crop preferred)
  rating: number // NYT star average, always >= 4 in the corpus
  ratingCount: number
  published: IsoDate // NYT datePublished: when the recipe first ran
  totalMinutes: number
  prepMinutes: number | null // NYT's own split of totalMinutes; null when NYT doesn't publish it
  cookMinutes: number | null
  cuisine: string // "Middle Eastern"; "" when NYT gives none
  servings: number // NYT yield; ingredient quantities are already divided by it
  ingredients: RecipeIngredient[]
  phases: Phase[]
  equipment: Equipment[] // beyond the stove
  diet: DietLevel // derived: the most restrictive diet every matched item allows
  allergens: Allergen[] // union over items
  avoid: Avoidable[] // union over items
  styles: EatingStyle[]
  difficulty: Level
  cleanup: Level
  kidFriendly: boolean
  macros: Macros | null // NYT's per-serving nutrition; null when NYT doesn't publish it
  course: Course
  serveWith: string[] // NYT's pairing advice, lowercased: "rice or a simple green salad"
  sides: SideRef[] // what a dinner adds to its main; [] for a recipe on its own
  roundness: number // 0..1, how much of a protein, vegetable and starch the plate holds (shared/plate.ts)
}

/** A side folded into a dinner: an NYT side recipe or one of Radish's basics. */
export interface SideRef {
  id: RecipeId
  title: string // "Steamed jasmine rice"
  short: string // "Rice"
  image: string // NYT photo, or a plated photo for basics
  course: Course
  url: string // NYT page; '' for basics
  totalMinutes: number
}

/** A household's correction to how NYT files one recipe: "this main is really a side", or the reverse. */
export interface CourseFix {
  recipeId: RecipeId
  course: 'main' | 'side'
}

/** How NYT files a recipe. 'basic' is one of Radish's own simple sides (steamed rice, a green salad). */
export type Course = 'main' | 'side' | 'basic'

// ---------- Stores and prices ----------

export type PriceSource = 'live' | 'estimate'

export interface Store {
  id: string // "osm:way/123" or "kroger:70300022"
  name: string // "Whole Foods Market"
  chain: string // normalized chain key, e.g. "whole-foods"; "" for independents
  address: string
  distanceKm: number
  priceSource: PriceSource
  priceIndex: number // estimated shelf prices relative to the national average: 1.3 for Whole Foods
  logo: string | null // URL or null
}

export interface PriceQuote {
  itemId: ItemId
  price: Cents // one package at this store
  source: PriceSource
}

// ---------- User settings (the Plan tab) ----------

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = Monday
export type DinnerTime = 30 | 45 | 60 | 'any'
export type Diet = 'anything' | 'pescatarian' | 'vegetarian' | 'vegan'

export interface Settings {
  people: number
  kidFriendly: boolean
  nights: Weekday[]
  maxMinutes: DinnerTime
  shoppingDay: Weekday | 'auto'
  budget: Cents
  cheapestWeek: boolean
  diet: Diet
  meatlessNights: number
  equipment: Equipment[]
  styles: EatingStyle[]
  health: HealthLevel
  allergies: Allergen[]
  wontEat: Avoidable[]
  customAvoid: string[] // free text from "Leave out something else", matched against ingredient names
  zip: string
  storeId: string | null
}

// ---------- A planned week ----------

export interface PlannedDinner {
  day: Weekday
  recipeId: RecipeId
  title: string
  image: string
  cuisine: string
  totalMinutes: number
  sides: SideRef[]
  costPerServing: Cents // value of the ingredients one serving uses, at package prices (not whole jars)
  // NYT's calories per serving, main and sides together; null when NYT doesn't publish them.
  // Absent on weeks planned before it existed.
  calories?: number | null
  servings?: number // this night cooks for this many instead of settings.people; absent when it follows people
}

export interface ListLine {
  itemId: ItemId
  name: string
  aisle: Aisle
  packages: number
  packageLabel: string
  price: Cents // packages × unit price
  source: PriceSource
  usedBy: RecipeId[]
  // Items a counter or loose bin sells in any amount: what the week's dinners actually use, and what that
  // much costs. Absent when the packages are about what's needed, or when it only comes packaged.
  need?: { label: string; price: Cents }
}

export interface Leftover {
  itemId: ItemId
  name: string
  fraction: number // of one package, 0..1
  keeping: Keeping
  useBy: IsoDate
}

export interface WeekPlan {
  weekStart: IsoDate // Monday
  storeId: string
  dinners: PlannedDinner[]
  list: ListLine[] // to buy, pantry items the user owns removed
  total: Cents
  leftovers: Leftover[] // "Storing it" tab
  reuse: { itemId: ItemId; recipeIds: RecipeId[] }[] // items shared by 2+ dinners
}

// ---------- API ----------

export interface PlanRequest {
  settings: Settings
  weekStart: IsoDate
  owned: ItemId[] // staples ticked off in Kitchen
  keep?: { day: Weekday; recipeId: RecipeId }[] // dinners to hold fixed (swap keeps the rest)
  servings?: { day: Weekday; servings: number }[] // nights that cook for a different count than settings.people
  exclude?: RecipeId[] // never pick these (swap excludes the one being replaced)
  recent?: { recipeId: RecipeId; weeksAway: number }[] // dinners planned in the weeks around this one, to avoid echoing
  courses?: CourseFix[] // recipes this household files differently from NYT
}

// Asks for alternatives to one night's dinner; keep and exclude are filled the way a swap fills them.
export interface SwapRequest extends PlanRequest {
  day: Weekday
  replacing: RecipeId
}

// 'fit' options reuse what the list already holds; 'different' ones change cuisine and main ingredient.
export interface SwapOption {
  kind: 'fit' | 'different'
  recipeId: RecipeId
  title: string
  image: string
  cuisine: string
  totalMinutes: number
  rating: number
  costPerServing: Cents
  totalDelta: Cents // change to the week's grocery total if this replaces the current dinner
  adds: string[] // grocery lines this swap puts on the list
  drops: string[] // grocery lines it takes off
}

export interface Api {
  'GET /api/stores?zip=': Store[]
  'GET /api/catalog': CatalogItem[]
  'GET /api/recipes/:id': Recipe
  'POST /api/plan': WeekPlan // body: PlanRequest
  'POST /api/swap-options': SwapOption[] // body: SwapRequest
}
