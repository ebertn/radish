// Recipe-level facts derived from matched items and instruction text. Each fact is a table or a rule list.
import type { Allergen, Avoidable, CatalogItem, DietLevel, EatingStyle, Equipment, Level, Phase, RecipeIngredient } from '../../shared/domain.ts'

export interface DeriveInput {
  ingredients: RecipeIngredient[]
  items: (CatalogItem | null)[] // parallel to ingredients
  instructions: string
  phases: Phase[]
  totalMinutes: number
  cuisine: string
  keywords: string // NYT keywords and categories, lowercased
  nutrition: { protein: number | null; carbs: number | null } // grams per serving, when NYT gives them
}

const EQUIPMENT_RULES: [Equipment, RegExp][] = [
  ['oven', /\b(?:oven|broil(?:er)?|bake|baking sheet|sheet pan)\b/i],
  ['slowCooker', /\b(?:slow[- ]cooker|crock[- ]?pot)\b/i],
  ['airFryer', /\bair[- ]fr(?:yer|ier)\b/i],
]

export function deriveEquipment(instructions: string): Equipment[] {
  return EQUIPMENT_RULES.filter(([, re]) => re.test(instructions)).map(([e]) => e)
}

const DIET_RANK: DietLevel[] = ['meat', 'fish', 'vegetarian', 'vegan']
// Safety net for lines the catalog didn't match: name words that cap the diet.
const NAME_DIET: [DietLevel, RegExp][] = [
  ['meat', /\b(?:chicken|beef|pork|lamb|veal|bacon|pancetta|prosciutto|ham|sausages?|chorizo|turkey|duck|lard|gelatin|guanciale|salami|pepperoni|bone broth|oxtail|brisket|steak)\b/i],
  ['fish', /\b(?:fish|katsuobushi|anchov(?:y|ies)|shrimp|prawns?|salmon|tuna|cod|clams?|mussels?|scallops?|squid|crab|lobster|oyster sauce|dashi|bonito|sardines?|halibut|tilapia|trout)\b/i],
  ['vegetarian', /\b(?:butter|kashk|cheese|milk|cream|yogurt|eggs?|honey|parmesan|ghee|mayonnaise|feta|ricotta|mozzarella|buttermilk)\b/i],
]
const VEG_STOCK = /\b(?:vegetable|veggie|mushroom)\s+(?:stock|broth)\b|\bplant-based\b|\bvegan\b|\bnondairy\b|\bnon-dairy\b|\bcoconut milk\b|\b(?:oat|almond|soy) milk\b|\bpeanut butter\b|\bbutter beans?\b|\bcocoa butter\b/gi

export function deriveDiet(ingredients: RecipeIngredient[], items: (CatalogItem | null)[], also: CatalogItem[] = []): DietLevel {
  let rank = Math.min(DIET_RANK.length - 1, ...also.map((i) => DIET_RANK.indexOf(i.diet)))
  ingredients.forEach((ing, i) => {
    const item = items[i]
    let level: DietLevel = item?.diet ?? 'vegan'
    if (!item) {
      const name = ing.name.replace(VEG_STOCK, '')
      level = NAME_DIET.find(([, re]) => re.test(name))?.[0] ?? 'vegan'
    }
    rank = Math.min(rank, DIET_RANK.indexOf(level))
  })
  return DIET_RANK[rank]!
}

export function union<T extends string>(lists: T[][]): T[] {
  return [...new Set(lists.flat())].sort()
}

// Item ids or names that rule a recipe out of a style.
const STARCH = /\b(?:rice|pasta|spaghetti|noodles?|bread|breadcrumbs?|panko|tortillas?|flour|potato(?:es)?|couscous|quinoa|farro|oats?|corn|polenta|buns?|pita|naan|gnocchi|orzo|barley|bulgur|sugar|honey|maple|beans?|lentils?|chickpeas?)\b/i
const NOT_PALEO = /(?<!sweet )\bpotato(?:es)?\b|\b(?:rice|pasta|spaghetti|noodles?|bread|breadcrumbs?|panko|tortillas?|flour|couscous|quinoa|farro|oats?|corn|polenta|buns?|pita|gnocchi|orzo|barley|bulgur|sugar|beans?|lentils?|chickpeas?|peanuts?|tofu|tempeh|soy|miso|cheese|milk|cream|yogurt|butter|edamame|peas?)\b/i
const MEDITERRANEAN_CUISINES = /\b(?:greek|italian|middle eastern|mediterranean|spanish|turkish|moroccan|lebanese|israeli|levantine|north african|tunisian|provencal|southern european|cypriot|syrian|palestinian)\b/i
const RED_MEAT = /^(?:beef|pork|lamb|bacon|sausage|ground-beef|ground-pork|steak|chorizo|ham)/

function itemText(ing: RecipeIngredient, item: CatalogItem | null): string {
  return item ? `${item.id.replace(/-/g, ' ')} ${item.name}` : ing.name
}

const STYLE_RULES: [EatingStyle, (x: DeriveInput) => boolean][] = [
  ['highProtein', (x) => (x.nutrition.protein ?? proteinGrams(x)) >= 30],
  ['lowerCarb', (x) => (x.nutrition.carbs !== null ? x.nutrition.carbs <= 30 : !uses(x, STARCH))],
  ['keto', (x) => (x.nutrition.carbs !== null ? x.nutrition.carbs <= 12 : false) && !uses(x, STARCH)],
  ['paleo', (x) => !uses(x, NOT_PALEO)],
  [
    'mediterranean',
    (x) =>
      MEDITERRANEAN_CUISINES.test(x.cuisine) ||
      (x.items.some((i) => i?.id === 'olive-oil') &&
        !x.items.some((i) => i && (RED_MEAT.test(i.id) || i.id === 'butter' || /cream/.test(i.id))) &&
        x.items.some((i) => i && (i.diet === 'fish' || /bean|lentil|chickpea|tomato|eggplant|zucchini/.test(i.id)))),
  ],
]

function uses(x: DeriveInput, re: RegExp): boolean {
  return x.ingredients.some((ing, i) => (ing.amount !== null || x.items[i]) && re.test(itemText(ing, x.items[i] ?? null)))
}

// Rough protein from meat/fish grams (~25%) when NYT gives no nutrition.
function proteinGrams(x: DeriveInput): number {
  return x.items.reduce((sum, item, i) => {
    const q = x.ingredients[i]!.qtyPerServing
    return item?.aisle === 'Meat & seafood' && item.unit === 'g' ? sum + q * 0.25 : sum
  }, 0)
}

export function deriveStyles(x: DeriveInput): EatingStyle[] {
  return STYLE_RULES.filter(([, rule]) => rule(x)).map(([s]) => s)
}

// Thresholds per level; a recipe takes the first level whose limits it fits under.
const DIFFICULTY: [Level, { steps: number; minutes: number; ingredients: number }][] = [
  ['Easy', { steps: 9, minutes: 40, ingredients: 10 }],
  ['Moderate', { steps: 18, minutes: 80, ingredients: 16 }],
]
const VESSELS: [string, RegExp][] = [
  ['skillet', /\b(?:skillet|frying pan|sauté pan|saute pan|griddle)\b/i],
  ['pot', /\b(?:pot|dutch oven|stockpot)\b/i],
  ['saucepan', /\bsaucepan\b/i],
  ['sheet', /\b(?:sheet pan|baking sheet|rimmed sheet)\b/i],
  ['dish', /\b(?:baking dish|casserole|gratin dish|roasting pan)\b/i],
  ['bowl', /\bbowl\b/i],
  ['blender', /\b(?:blender|food processor|immersion)\b/i],
  ['wok', /\bwok\b/i],
  ['grill', /\b(?:grill|grill pan)\b/i],
  ['colander', /\b(?:colander|sieve|strainer)\b/i],
  ['appliance', /\b(?:slow cooker|air fryer|pressure cooker|instant pot)\b/i],
]
const CLEANUP: [Level, number][] = [
  ['Easy', 2],
  ['Moderate', 4],
]

export function deriveDifficulty(x: DeriveInput): Level {
  const steps = x.phases.reduce((n, p) => n + p.steps.length, 0)
  const fit = DIFFICULTY.find(([, t]) => steps <= t.steps && x.totalMinutes <= t.minutes && x.ingredients.length <= t.ingredients)
  return fit?.[0] ?? 'Involved'
}

export function deriveCleanup(instructions: string): Level {
  const vessels = VESSELS.filter(([, re]) => re.test(instructions)).length
  return CLEANUP.find(([, max]) => vessels <= max)?.[0] ?? 'Involved'
}

const NOT_FOR_KIDS: Avoidable[] = ['spicy', 'olives', 'eggplant', 'mushrooms', 'fetaGoat']
const HEAT_WORDS = /\b(?:chiles?|chilies|chili flakes|jalape[nñ]os?|serranos?|habaneros?|cayenne|hot sauce|sriracha|harissa|gochujang|chipotles?|curry paste|anchov(?:y|ies)|fish sauce|capers?|red pepper flakes)\b/i

export function deriveKidFriendly(x: DeriveInput, avoid: Avoidable[], difficulty: Level): boolean {
  if (/\bkid-friendly\b/.test(x.keywords)) return true
  if (avoid.some((a) => NOT_FOR_KIDS.includes(a))) return false
  if (x.ingredients.some((i) => HEAT_WORDS.test(i.name))) return false
  return difficulty !== 'Involved' && x.totalMinutes <= 60
}

export function deriveAllergens(items: (CatalogItem | null)[]): Allergen[] {
  return union(items.map((i) => i?.allergens ?? []))
}

export function deriveAvoid(items: (CatalogItem | null)[]): Avoidable[] {
  return union(items.map((i) => i?.avoid ?? []))
}
