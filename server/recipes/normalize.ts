// Raw NYT JSON-LD -> domain Recipes, plus a quality report. Pure: the catalog is passed in.
import type { CatalogItem, Macros, Recipe, RecipeIngredient } from '../../shared/domain.ts'
import {
  deriveAllergens, deriveAvoid, deriveCleanup, deriveDiet, deriveDifficulty, deriveEquipment, deriveKidFriendly,
  deriveStyles, type DeriveInput,
} from './derive.ts'
import { parseIngredientLine, parseServings } from './ingredient.ts'
import { buildMatcher, NOTHING, toBaseQty, tokens, type Matcher } from './match.ts'
import type { NytRecipeJsonLd } from './nyt.ts'
import { toPhases } from './steps.ts'
import { balance, plateOf } from '../../shared/plate.ts'

const catalogOf = (items: (CatalogItem | null)[]) => new Map(items.filter((i): i is CatalogItem => !!i).map((i) => [i.id, i]))

export interface RawRecipe {
  id: string
  url: string
  jsonLd: NytRecipeJsonLd
}

// NYT tags sides "Dinner" too ("Sweet Potato Fries: Dinner, Side Dish"), so only "Main Course" marks a dinner.
const MAIN_CATEGORY = /\b(?:main course|main dish)\b/i
const SIDE_CATEGORY = /\bside dish\b/i

export function courseOf(j: NytRecipeJsonLd): 'main' | 'side' | null {
  const category = j.recipeCategory ?? ''
  return MAIN_CATEGORY.test(category) ? 'main' : SIDE_CATEGORY.test(category) ? 'side' : null
}

// NYT's own pairing advice, from the description and the last step: "serve with rice or a green salad".
const SERVE_WITH = /\bserve(?:d)?(?: (?:it|them|this))?(?: hot| warm)?(?: (?:with|over|alongside|on))\s+([^.;:!?]{3,90})/gi
export function serveWithOf(j: NytRecipeJsonLd): string[] {
  const texts = [j.description ?? '', ...instructionTexts(j.recipeInstructions).slice(-2)].map(decode)
  return [...new Set(texts.flatMap((t) => [...t.matchAll(SERVE_WITH)].map((m) => m[1]!.trim().toLowerCase())))]
}
const NON_DINNER_TITLE = /\b(?:cakes?|cookies?|brownies?|blondies?|muffins?|scones?|cocktail|smoothie|lemonade|ice cream|sorbet|granola|pancakes?|waffles?|cupcakes?|pudding|cobbler|crumble|crisp|tart|jam|pickles?|chutney|vinaigrette|salsa|pesto|aioli|mayonnaise|spice rub|syrup|bread|rolls|biscuits|cheesecake|frosting|fudge|truffles)$/i
const NON_DINNER_KEYWORDS = /\b(?:dessert|cocktail|baking)\b/i

export function skipReason(j: NytRecipeJsonLd, totalMinutes: number | null, image: string): string | null {
  const rating = Number(j.aggregateRating?.ratingValue ?? 0)
  if (!(rating >= 4)) return 'rating < 4'
  const category = j.recipeCategory ?? ''
  const title = (j.name ?? '').trim()
  const course = courseOf(j)
  const isMain = course === 'main'
  if (!course) return 'not a main or side'
  if (NON_DINNER_TITLE.test(title) || NON_DINNER_KEYWORDS.test(category)) return 'not dinner (title)'
  if (!isMain && NON_DINNER_KEYWORDS.test(j.keywords ?? '')) return 'not dinner (keywords)'
  if (totalMinutes === null) return 'no total time'
  if (totalMinutes > 120) return 'over 120 min'
  if (totalMinutes < 10) return 'under 10 min'
  if (ingredientLines(j).length < (isMain ? 4 : 3)) return 'too few ingredients'
  if (needsUnaskedEquipment(title, instructionTexts(j.recipeInstructions).join(' '))) return 'needs pressure cooker or grill'
  if (!image) return 'no image'
  return null
}

// NYT occasionally publishes a single string instead of a list.
// The Plan screen only asks about an oven, slow cooker and air fryer, so a dinner that needs anything else
// could land on someone who can't make it. Grilled dinners stay when they offer a broiler or grill pan.
const PRESSURE_COOKER = /\b(?:pressure cooker|instant pot|multicooker)\b/i
const GRILL = /\b(?:grill|grilled|charcoal)\b/i
const INDOOR_GRILL_ALTERNATIVE = /\b(?:broil|broiler|grill pan|skillet|stovetop)\b/i
function needsUnaskedEquipment(title: string, steps: string): boolean {
  if (PRESSURE_COOKER.test(title)) return true
  if (PRESSURE_COOKER.test(steps) && !/\b(?:dutch oven|stovetop|large pot)\b/i.test(steps)) return true
  return GRILL.test(`${title} ${steps}`) && /\bgrill\b/i.test(steps) && !INDOOR_GRILL_ALTERNATIVE.test(steps)
}

const ingredientLines = (j: NytRecipeJsonLd): string[] =>
  ([] as unknown[]).concat(j.recipeIngredient ?? []).filter((l): l is string => typeof l === 'string')

// ISO 8601 duration, "PT1H30M" -> 90.
export function parseMinutes(iso: string | undefined): number | null {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(iso ?? '')
  if (!m || !(m[1] || m[2] || m[3])) return null
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
}

export function pickImage(image: NytRecipeJsonLd['image']): string {
  const list = typeof image === 'string' ? [{ url: image }] : Array.isArray(image) ? image : image ? [image] : []
  const url = (i: (typeof list)[number]) => i.url ?? i.contentUrl ?? ''
  const square = list.find((i) => (i['@id'] ?? url(i)).includes('mediumSquareAt3X'))
  return url(square ?? list[0] ?? {})
}

function instructionTexts(node: unknown): string[] {
  if (typeof node === 'string') return [node]
  if (Array.isArray(node)) return node.flatMap(instructionTexts)
  if (node && typeof node === 'object') {
    const o = node as { text?: unknown; itemListElement?: unknown }
    if (o.itemListElement) return instructionTexts(o.itemListElement)
    if (typeof o.text === 'string') return [o.text]
  }
  return []
}

const grams = (s: string | undefined): number | null => {
  const n = Number.parseFloat(s ?? '')
  return Number.isFinite(n) ? n : null
}
function macrosOf(n: NytRecipeJsonLd['nutrition']): Macros | null {
  const calories = grams(n?.calories)
  const protein = grams(n?.proteinContent)
  const carbs = grams(n?.carbohydrateContent)
  const fat = grams(n?.fatContent)
  const fiber = grams(n?.fiberContent)
  const satFat = grams(n?.saturatedFatContent)
  const sodium = grams(n?.sodiumContent) // "586.4 milligrams"
  if (calories === null || protein === null || carbs === null || fat === null || fiber === null || satFat === null || sodium === null) return null
  const r = Math.round
  return { calories: r(calories), protein: r(protein), carbs: r(carbs), fat: r(fat), fiber: r(fiber), satFat: r(satFat), sodium: r(sodium) }
}
const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').trim()

// A line that only labels a group ("For the sauce:") is not an ingredient.
const isHeading = (line: string) => /:\s*$/.test(line) || /^for the\b/i.test(line)

export interface LineResult {
  ingredient: RecipeIngredient
  item: CatalogItem | null
  also: CatalogItem[]
  nothing: boolean // water, ice: matched to no item on purpose
  fallback: boolean
}

// An unquantified line can list toppings: "Lime wedges, sour cream or yogurt, cheese and rice, for serving".
// Each comma or "and" part names one more item, its first choice when it offers several; a part that offers
// the costed item is that choice. Quantified lines name one thing to buy, and their commas hold choices
// ("water, chicken stock, or vegetable stock") or prep, so they add nothing. Examples after "such as" don't count.
function namedAlso(raw: string, amount: number | null, item: CatalogItem | null, matcher: Matcher): CatalogItem[] {
  if (amount !== null) return []
  const out = new Map<string, CatalogItem>()
  const listed = raw.replace(/\([^)]*\)/g, ' ').split(/\b(?:such as|like|none of|preferably)\b/i)[0]!
  for (const part of listed.split(/,|;|\band\b|&/i)) {
    if (/\b(?:vegan|plant-based|non-?dairy|dairy-free)\b/i.test(part)) continue
    const choices = part.split(/\bor\b/i).map((c) => matcher.match(c))
    if (item && choices.some((c) => c !== NOTHING && c?.id === item.id)) continue
    const first = choices.find((c): c is CatalogItem => !!c && c !== NOTHING)
    if (first && first.id !== item?.id) out.set(first.id, first)
  }
  return [...out.values()]
}

export function normalizeLine(raw: string, servings: number, matcher: Matcher): LineResult {
  const p = parseIngredientLine(raw)
  const amount = p.amount === null ? null : p.amount / servings
  // For quantified lines, the whole line catches names the split got wrong ("2 cloves"); unquantified
  // garnish lists ("Toppings: nuts, herbs, hot sauce") would match noise, so they keep the name only.
  const hit = matcher.match(p.name) ?? (amount === null ? null : matcher.match(raw))
  const item = hit === NOTHING ? null : hit
  const also = namedAlso(raw, amount, item, matcher)
  const converted = item ? toBaseQty(item, amount, p.unit) : { qty: 0, fallback: false }
  const name = p.name ? p.name[0]!.toUpperCase() + p.name.slice(1) : raw
  return {
    ingredient: { raw, name, amount, unit: p.unit, itemId: item?.id ?? null, qtyPerServing: converted.qty, ...(also.length ? { also: also.map((i) => i.id) } : {}), ...(!item && hit !== NOTHING && amount !== null ? { unmatched: true as const } : {}) },
    item,
    also,
    nothing: hit === NOTHING,
    fallback: converted.fallback,
  }
}

export function normalizeRecipe(r: RawRecipe, matcher: Matcher): { recipe: Recipe | null; reason: string | null; lines: LineResult[] } {
  const j = r.jsonLd
  const totalMinutes = parseMinutes(j.totalTime)
  const image = pickImage(j.image)
  const reason = skipReason(j, totalMinutes, image)
  if (reason) return { recipe: null, reason, lines: [] }

  const servings = parseServings(j.recipeYield)
  const lines = ingredientLines(j).map(decode).filter((l) => l && !isHeading(l)).map((l) => normalizeLine(l, servings, matcher))
  const texts = instructionTexts(j.recipeInstructions).map(decode).filter(Boolean)
  const phases = toPhases(texts)
  const instructions = texts.join('\n')
  const ingredients = lines.map((l) => l.ingredient)
  const items = lines.map((l) => l.item)
  const cuisine = (j.recipeCuisine ?? '').split(',')[0]!.trim()
  const x: DeriveInput = {
    ingredients, items, instructions, phases, totalMinutes: totalMinutes!, cuisine,
    keywords: `${j.keywords ?? ''}, ${j.recipeCategory ?? ''}`.toLowerCase(),
    nutrition: { protein: grams(j.nutrition?.proteinContent), carbs: grams(j.nutrition?.carbohydrateContent) },
  }
  // Tags see every item a line names; cost and the plate see only the one it's bought as.
  const named = [...items, ...lines.flatMap((l) => l.also)]
  const avoid = deriveAvoid(named)
  const difficulty = deriveDifficulty(x)
  const recipe: Recipe = {
    id: r.id,
    url: r.url.startsWith('//') ? `https:${r.url}` : r.url,
    title: decode(j.name ?? ''),
    image,
    rating: Number(j.aggregateRating?.ratingValue),
    ratingCount: Number(j.aggregateRating?.ratingCount ?? 0),
    published: (j.datePublished ?? '').slice(0, 10),
    totalMinutes: totalMinutes!,
    prepMinutes: parseMinutes(j.prepTime),
    cookMinutes: parseMinutes(j.cookTime),
    cuisine,
    servings,
    ingredients,
    phases,
    equipment: deriveEquipment(instructions),
    diet: deriveDiet(ingredients, items, lines.flatMap((l) => l.also)),
    allergens: deriveAllergens(named),
    avoid,
    styles: deriveStyles(x),
    difficulty,
    cleanup: deriveCleanup(instructions),
    kidFriendly: deriveKidFriendly(x, avoid, difficulty),
    macros: macrosOf(j.nutrition),
    course: courseOf(j)!,
    serveWith: serveWithOf(j),
    sides: [],
    roundness: balance(plateOf(ingredients, catalogOf(items), macrosOf(j.nutrition))),
  }
  return { recipe, reason: null, lines }
}

const count = <T extends string>(values: T[]) => {
  const m = new Map<T, number>()
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])
}
const fmt = (pairs: [string, number][]) => pairs.map(([k, n]) => `${k} ${n}`).join(', ')

export function normalizeCorpus(raw: RawRecipe[], catalog: CatalogItem[]): { recipes: Recipe[]; report: string } {
  const matcher = buildMatcher(catalog)
  const recipes: Recipe[] = []
  const skipped: string[] = []
  const unmatched: string[] = []
  const fallbacks: string[] = []
  let quantified = 0
  let nothing = 0
  let matched = 0
  for (const r of raw) {
    const out = normalizeRecipe(r, matcher)
    if (!out.recipe) {
      skipped.push(out.reason!)
      continue
    }
    recipes.push(out.recipe)
    for (const l of out.lines) {
      if (l.ingredient.amount === null) continue
      if (l.nothing) {
        nothing++
        continue
      }
      quantified++
      if (l.item) matched++
      else unmatched.push(tokens(l.ingredient.name).join(' ') || l.ingredient.raw)
      if (l.fallback) fallbacks.push(l.item!.id)
    }
  }
  recipes.sort((a, b) => Number(a.id) - Number(b.id))
  const bucket = (m: number) => (m <= 30 ? '<=30' : m <= 45 ? '31-45' : m <= 60 ? '46-60' : m <= 90 ? '61-90' : '91-120')
  const report = [
    `kept ${recipes.length} of ${raw.length}; skipped: ${fmt(count(skipped))}`,
    `quantified lines matched: ${matched}/${quantified} (${((100 * matched) / Math.max(1, quantified)).toFixed(1)}%), plus ${nothing} water/ice lines left unmatched on purpose`,
    `top unmatched: ${fmt(count(unmatched).slice(0, 20))}`,
    `fallback conversions: ${fmt(count(fallbacks).slice(0, 12))}`,
    `diet: ${fmt(count(recipes.map((r) => r.diet)))}`,
    `equipment: ${fmt(count(recipes.flatMap((r) => (r.equipment.length ? r.equipment : ['stove only' as const]))))}`,
    `minutes: ${fmt(count(recipes.map((r) => bucket(r.totalMinutes))))}`,
    `styles: ${fmt(count(recipes.flatMap((r) => r.styles)))}`,
    `difficulty: ${fmt(count(recipes.map((r) => r.difficulty)))}; cleanup: ${fmt(count(recipes.map((r) => r.cleanup)))}; kidFriendly ${recipes.filter((r) => r.kidFriendly).length}`,
    matcher.unknownAliasTargets.length ? `aliases to missing items: ${matcher.unknownAliasTargets.join(', ')}` : '',
  ]
  return { recipes, report: report.filter(Boolean).join('\n') }
}
