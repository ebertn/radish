// Plans weeks through the running API for every Plan-screen option and checks each dinner (main and sides)
// two ways: against the recipe's own tags, which is what the filter reads, and against NYT's raw ingredient
// and step text, which the tags were derived from. A raw-text hit with clean tags means a tagging miss.
// Usage: tsx scripts/options-report.ts [api=http://localhost:8797] [weeks=3]
import type { Allergen, Avoidable, Recipe, Settings, SwapOption, WeekPlan, Weekday } from '../shared/domain.ts'

const API = process.argv[2] ?? 'http://localhost:8797'
const WEEKS = Number(process.argv[3] ?? 3)

const base: Settings = {
  people: 2, kidFriendly: false, nights: [0, 1, 2, 3, 4], maxMinutes: 'any', shoppingDay: 'auto', budget: 10500, cheapestWeek: false,
  diet: 'anything', meatlessNights: 0, equipment: ['oven', 'slowCooker', 'airFryer'], styles: [], health: 'any', allergies: [], wontEat: [], customAvoid: [],
  zip: '90024', storeId: null,
}

const post = async <T>(path: string, body: unknown): Promise<T> => {
  const res = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json()
  if (!res.ok) throw new Error(`${path} ${res.status}: ${JSON.stringify(json)}`)
  return json as T
}
const recipes = new Map<string, Promise<Recipe>>()
const recipe = (id: string) => {
  if (!recipes.has(id)) recipes.set(id, fetch(`${API}/api/recipes/${encodeURIComponent(id)}`).then((r) => r.json() as Promise<Recipe>))
  return recipes.get(id)!
}

const W = (words: string) => new RegExp(`\\b(${words})`, 'i')
const MEAT = 'chicken|beef|pork|bacon|ham\\b|prosciutto|pancetta|guanciale|chorizo|sausage|salami|mortadella|pepperoni|lamb|veal|turkey|duck|steak|chuck|brisket|sirloin|short rib|lard\\b|gelatin|kielbasa|meatball'
const FISH = 'fish|salmon|tuna|cod\\b|codfish|anchov|sardine|tilapia|halibut|trout|bass\\b|mackerel|bonito|katsuobushi|worcestershire|caesar dressing'
const SHELLFISH = 'shrimp|prawn|crab|lobster|scallop|mussel|clam|oyster|crawfish|squid|calamari|octopus'
const DAIRY = 'milk|butter|cream|cheese|yogurt|parmesan|parmigiano|pecorino|mozzarella|ricotta|feta|cheddar|ghee|buttermilk|crème|creme|burrata|mascarpone|gruy|halloumi|paneer|labneh|kefir|queso|cotija'
// Phrases that contain a word above but aren't that thing.
const NOT = /beefsteak|bread.and.butter|vegan (mayo\w*|cheese|cheddar|sour cream|butter)|coconut (milk|cream)|(almond|oat|soy|cashew|nut|peanut|apple|sunflower) (milk|butter)|cream of tartar|butternut|butter (bean|lettuce)|olive oil|fish sauce-free|eggplant|gluten-free|cornstarch|rice flour|almond flour|chickpea flour|corn tortilla|rice noodle|rice paper|tamari \(gluten|gochugaru|sweet potato/gi

const ALLERGY_TEXT: Record<Allergen, RegExp> = {
  dairy: W(DAIRY),
  eggs: W('eggs?\\b|yolks?|mayonnaise|mayo\\b|aioli|egg noodles'),
  gluten: W('flour|bread|pasta|spaghetti|linguine|rigatoni|penne|orzo|noodle|panko|couscous|bulgur|farro|barley|soy sauce|flour tortilla|pita|naan|baguette|wheat|seitan|beer|cracker|udon|ramen|gnocchi|dumpling|wonton|phyllo|puff pastry|pizza dough'),
  peanuts: W('peanut'),
  treeNuts: W('almond|walnut|pecan|cashew|pistachio|hazelnut|macadamia|pine nut|brazil nut'),
  soy: W('soy|tofu|tempeh|miso|edamame|tamari'),
  sesame: W('sesame|tahini|furikake'),
  shellfish: W(SHELLFISH),
  fish: W(`${FISH}|fish sauce`),
}
const WONT_TEXT: Record<Avoidable, RegExp> = {
  pork: W('pork|bacon|ham\\b|prosciutto|pancetta|guanciale|chorizo|salami|mortadella|pepperoni|lard\\b|kielbasa'),
  beef: W('beef|steak|chuck|brisket|sirloin|short rib|veal'),
  mushrooms: W('mushroom|shiitake|porcini|cremini|portobello|chanterelle|maitake'),
  seafood: W(`${FISH}|fish sauce|${SHELLFISH}`),
  olives: /\bolives?\b(?! oil)/i,
  spicy: W('jalapeño|jalapeno|serrano|habanero|cayenne|sriracha|gochujang|harissa|red pepper flakes|chile flakes|chili crisp|chile crisp|chipotle|hot sauce|thai chil|bird.s eye'),
  tofu: W('tofu'),
  eggplant: W('eggplant|aubergine'),
  coconut: W('coconut'),
  cilantro: W('cilantro|coriander leaves'),
  fetaGoat: W('feta|goat cheese|chèvre|chevre'),
}
const EQUIPMENT_TEXT = { oven: W('oven|bake|baking sheet|roast|broil'), slowCooker: W('slow cooker|crockpot'), airFryer: W('air fryer|air-fryer') }

// Examples ("fresh herbs, such as cilantro and mint") are suggestions, not requirements.
const textOf = (r: Recipe) => r.ingredients.map((i) => i.raw.replace(/\([^)]*\)/g, ' ').split(/\bsuch as\b/i)[0]!.replace(NOT, ' '))
// A line offering a choice ("ghee or vegetable oil") only counts when every choice has it.
const lineHit = (re: RegExp, r: Recipe) => {
  for (const line of textOf(r)) {
    const choices = line.split(/\bor\b/i).map((c) => c.match(re)?.[0] ?? null)
    if (choices.every(Boolean)) return choices[0]!
  }
  return null
}
const stepsOf = (r: Recipe) => r.phases.flatMap((p) => p.steps.map((s) => `${s.verb} ${s.text}`)).join(' | ')

interface Case {
  name: string
  settings: Settings
  // Problems with one dinner: [field check from tags, raw-text check]. Empty when it passes.
  tags?: (r: Recipe) => string | null
  text?: (r: Recipe) => string | null
  week?: (plan: WeekPlan, rs: Recipe[], cheapest: number) => string | null
}
const hit = (re: RegExp, s: string) => s.match(re)?.[0] ?? null
const set = (over: Partial<Settings>): Settings => ({ ...base, ...over })
const cases: Case[] = [
  { name: 'defaults', settings: base },
  ...(['dairy', 'eggs', 'gluten', 'peanuts', 'treeNuts', 'soy', 'sesame', 'shellfish', 'fish'] as Allergen[]).map((a) => ({
    name: `allergy ${a}`, settings: set({ allergies: [a] }),
    tags: (r: Recipe) => (r.allergens.includes(a) ? 'tagged' : null),
    text: (r: Recipe) => lineHit(ALLERGY_TEXT[a], r),
  })),
  ...(Object.keys(WONT_TEXT) as Avoidable[]).map((a) => ({
    name: `won't eat ${a}`, settings: set({ wontEat: [a] }),
    tags: (r: Recipe) => (r.avoid.includes(a) ? 'tagged' : null),
    text: (r: Recipe) => lineHit(WONT_TEXT[a], r),
  })),
  { name: 'diet pescatarian', settings: set({ diet: 'pescatarian' }), tags: (r) => (r.diet === 'meat' ? 'meat' : null), text: (r) => lineHit(W(MEAT), r) },
  { name: 'diet vegetarian', settings: set({ diet: 'vegetarian' }), tags: (r) => (r.diet === 'meat' || r.diet === 'fish' ? r.diet : null), text: (r) => lineHit(W(`${MEAT}|${FISH}|fish sauce|${SHELLFISH}`), r) },
  { name: 'diet vegan', settings: set({ diet: 'vegan' }), tags: (r) => (r.diet !== 'vegan' ? r.diet : null), text: (r) => lineHit(W(`${MEAT}|${FISH}|fish sauce|${SHELLFISH}|${DAIRY}|eggs?\\b|yolks?|honey|mayonnaise`), r) },
  ...([30, 45, 60] as const).map((m) => ({ name: `time ${m} min`, settings: set({ maxMinutes: m }), tags: (r: Recipe) => (r.totalMinutes > m ? `${r.totalMinutes} min` : null) })),
  ...(['oven', 'slowCooker', 'airFryer'] as const).map((e) => ({
    name: `no ${e}`, settings: set({ equipment: base.equipment.filter((x) => x !== e) }),
    tags: (r: Recipe) => (r.equipment.includes(e) ? 'tagged' : null),
    text: (r: Recipe) => hit(EQUIPMENT_TEXT[e], stepsOf(r)),
  })),
  { name: 'stove only', settings: set({ equipment: [] }), tags: (r) => (r.equipment.length ? r.equipment.join(',') : null), text: (r) => hit(W('oven|bake|roast|broil|slow cooker|air fryer'), stepsOf(r)) },
  ...(['paleo', 'keto', 'highProtein', 'lowerCarb', 'mediterranean'] as const).map((st) => ({
    name: `style ${st}`, settings: set({ styles: [st] }), tags: (r: Recipe) => (r.styles.includes(st) ? null : 'not tagged'),
    text: st === 'keto' || st === 'paleo' || st === 'lowerCarb' ? (r: Recipe) => lineHit(W('pasta|spaghetti|rice\\b|noodle|bread|potato|tortilla|couscous|flour\\b|sugar|quinoa'), r) : undefined,
  })),
  { name: 'kid friendly', settings: set({ kidFriendly: true }), tags: (r) => (r.kidFriendly ? null : 'not tagged'), text: (r) => lineHit(WONT_TEXT.spicy, r) },
  { name: 'custom "Lemons" (list pick)', settings: set({ customAvoid: ['Lemons'] }), text: (r) => lineHit(/\blemons?\b/i, r) },
  { name: 'custom "anchovy" (typed)', settings: set({ customAvoid: ['anchovy'] }), text: (r) => lineHit(/anchov/i, r) },
  ...([[0, 2, 4], [5, 6], [3]] as Weekday[][]).map((nights) => ({
    name: `nights ${nights.join(',')}`, settings: set({ nights }),
    week: (p: WeekPlan) => (p.dinners.map((d) => d.day).join() === nights.join() ? null : `days ${p.dinners.map((d) => d.day).join()}`),
  })),
  ...[0, 1, 3, 5].map((n) => ({
    name: `meatless ${n}`, settings: set({ meatlessNights: n }),
    week: (_p: WeekPlan, rs: Recipe[]) => {
      const meatless = rs.filter((r) => r.diet === 'vegetarian' || r.diet === 'vegan').length
      return meatless !== n ? `${meatless} meatless, want ${n}` : null
    },
  })),
  // A budget below the cheapest week can't be met; then the week should cost about what the cheapest one does.
  ...[2500, 4000, 6000, 8000].map((b) => ({
    name: `budget $${b / 100}`, settings: set({ budget: b }),
    week: (p: WeekPlan, _rs: Recipe[], cheapest: number) => (p.total > Math.max(b, cheapest * 1.1) ? `$${p.total / 100} over $${b / 100} (cheapest week $${cheapest / 100})` : null),
  })),
  { name: 'cheapest week', settings: set({ cheapestWeek: true }) },
  // Cheapest mode, so the budget doesn't pull both toward the same total.
  { name: 'people 1', settings: set({ people: 1, cheapestWeek: true }) },
  { name: 'people 6', settings: set({ people: 6, cheapestWeek: true }) },
]

const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)
let failures = 0
const totals = new Map<string, number>()
for (const c of cases) {
  const plans: { weekStart: string; plan: WeekPlan }[] = []
  const problems: string[] = []
  let dinners = 0
  let swaps = 0
  for (let w = 0; w < WEEKS; w++) {
    const weekStart = addDays('2026-11-02', 7 * w)
    const request = {
      settings: c.settings, weekStart, owned: [],
      exclude: plans.flatMap((p) => p.plan.dinners.map((d) => d.recipeId)),
      recent: plans.map((p, i) => p.plan.dinners.map((d) => ({ recipeId: d.recipeId, weeksAway: plans.length - i }))).flat(),
    }
    const plan = await post<WeekPlan>('/api/plan', request)
    plans.push({ weekStart, plan })
    const options = plan.dinners[0] ? await post<SwapOption[]>('/api/swap-options', { ...request, keep: plan.dinners.slice(1).map((d) => ({ day: d.day, recipeId: d.recipeId })), day: plan.dinners[0].day, replacing: plan.dinners[0].recipeId }) : []
    swaps += options.length
    const rs = await Promise.all(plan.dinners.map((d) => recipe(d.recipeId)))
    const offered = await Promise.all(options.map((o) => recipe(o.recipeId)))
    dinners += rs.length
    if (plan.dinners.length === 0) problems.push(`${weekStart}: no dinners`)
    const cheapest = c.name.startsWith('budget') ? (await post<WeekPlan>('/api/plan', { ...request, settings: { ...c.settings, cheapestWeek: true } })).total : 0
    const weekProblem = c.week?.(plan, rs, cheapest)
    if (weekProblem) problems.push(`${weekStart}: ${weekProblem}`)
    for (const [where, r] of [...rs.map((r) => ['plan', r] as const), ...offered.map((r) => ['swap', r] as const)]) {
      const t = c.tags?.(r)
      const x = c.text?.(r)
      if (t || x) problems.push(`${where} ${r.title}${r.sides.length ? ` + ${r.sides.map((s) => s.title).join(' + ')}` : ''}: ${[t && `tags ${t}`, x && `text "${x}"`].filter(Boolean).join(', ')}`)
    }
  }
  totals.set(c.name, plans.reduce((a, p) => a + p.plan.total, 0) / WEEKS)
  const mark = problems.length ? '✗' : '✓'
  if (problems.length) failures++
  console.log(`${mark} ${c.name.padEnd(30)} ${dinners} dinners, ${swaps} swap options, avg $${(totals.get(c.name)! / 100).toFixed(2)}`)
  for (const p of [...new Set(problems)]) console.log(`    ${p}`)
}
const cmp = (a: string, b: string, ok: (x: number, y: number) => boolean, what: string) => {
  const good = ok(totals.get(a)!, totals.get(b)!)
  if (!good) failures++
  console.log(`${good ? '✓' : '✗'} ${what}: ${a} $${(totals.get(a)! / 100).toFixed(2)} vs ${b} $${(totals.get(b)! / 100).toFixed(2)}`)
}
cmp('cheapest week', 'defaults', (x, y) => x <= y, 'cheapest week costs no more than defaults')
cmp('people 6', 'people 1', (x, y) => x > y * 1.4, 'six people cost much more than one')
console.log(`\n${failures} of ${cases.length + 2} checks found problems`)
