// Plans consecutive weeks at each Health level on the real corpus and reports what lands on the plate:
// nutrition per dinner, protein nights per week, cost, rating, and every miss against the level's rules.
// Usage: tsx scripts/health-report.ts [weeks=8] [extra settings as JSON, e.g. '{"diet":"vegetarian"}']
import type { HealthLevel, PlanRequest, Recipe, Settings, WeekPlan } from '../shared/domain.ts'
import { fitsHealth, HEALTH, HEALTH_LEVELS, proteinKinds, weekTargets } from '../shared/health.ts'
import { catalogById } from '../server/catalog.ts'
import { passesFilters, planWeek, publishedSince } from '../server/planner.ts'
import { estimateQuote } from '../server/prices.ts'
import { loadMeals } from '../server/recipes/index.ts'

const weeks = Number(process.argv[2] ?? 8)
const extra = JSON.parse(process.argv[3] ?? '{}') as Partial<Settings>
const meals = loadMeals()
const byId = new Map(meals.map((m) => [m.id, m]))
const store = { id: 's', name: 'Ralphs', chain: 'ralphs', address: '', distanceKm: 1, priceSource: 'estimate' as const, priceIndex: 1, logo: null }
const prices = new Map([...catalogById.values()].map((i) => [i.id, estimateQuote(store, i)]))
const base: Settings = {
  people: 2, kidFriendly: false, nights: [0, 1, 2, 3, 4], maxMinutes: 'any', shoppingDay: 'auto', budget: 10500, cheapestWeek: false, diet: 'anything',
  meatlessNights: 1, equipment: ['oven', 'airFryer'], styles: [], health: 'any', allergies: [], wontEat: [], customAvoid: [], zip: '90024', storeId: 's', ...extra,
}
const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)
const since = publishedSince('2026-11-02')

function planWeeks(settings: Settings) {
  const plans: { weekStart: string; plan: WeekPlan }[] = []
  for (let w = 0; w < weeks; w++) {
    const weekStart = addDays('2026-11-02', w * 7)
    const nearby = plans.filter((p) => Math.abs(Date.parse(p.weekStart) - Date.parse(weekStart)) <= 14 * 86_400_000)
    const request: PlanRequest = {
      settings,
      weekStart,
      owned: [],
      exclude: nearby.flatMap((p) => p.plan.dinners.map((d) => d.recipeId)),
      recent: plans.slice(-6).flatMap((p) => p.plan.dinners.map((d) => ({ recipeId: d.recipeId, weeksAway: (Date.parse(weekStart) - Date.parse(p.weekStart)) / (7 * 86_400_000) }))),
    }
    plans.push({ weekStart, plan: planWeek({ request, recipes: meals, catalog: catalogById, prices, storeId: 's' }) })
  }
  return plans
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)
const f0 = (n: number) => n.toFixed(0).padStart(5)
const f1 = (n: number) => n.toFixed(1).padStart(5)

console.log(`settings: ${JSON.stringify(extra)}`)
console.log('level            pool  dinners/wk   kcal  sodium  satF%  fiber   fish   red  proc   legm   $/wk  rating  misses')
const examples: string[] = []
for (const level of HEALTH_LEVELS as HealthLevel[]) {
  const settings = { ...base, health: level }
  const pool = meals.filter((r) => r.published >= since && passesFilters(r, settings)).length
  const plans = planWeeks(settings)
  const dinners: Recipe[] = plans.flatMap((p) => p.plan.dinners.map((d) => byId.get(d.recipeId)!))
  const m = dinners.map((r) => r.macros).filter((x) => x !== null)
  const kinds = plans.map((p) => p.plan.dinners.map((d) => proteinKinds(byId.get(d.recipeId)!.ingredients, catalogById)))
  const perWeek = (k: string) => mean(kinds.map((w) => w.filter((s) => s.has(k as never)).length))
  const misses: string[] = []
  for (const r of dinners) if (!fitsHealth(r.macros, level)) misses.push(`dinner ${r.title}`)
  kinds.forEach((w, i) => {
    const t = weekTargets(settings, plans[i]!.plan.dinners.length)
    if (!t) return
    const n = (k: string) => w.filter((s) => s.has(k as never)).length
    if (n('fish') < t.minFish) misses.push(`${plans[i]!.weekStart} fish ${n('fish')}<${t.minFish}`)
    if (n('legume') < t.minLegume) misses.push(`${plans[i]!.weekStart} legume ${n('legume')}<${t.minLegume}`)
    if (n('red') > t.maxRed) misses.push(`${plans[i]!.weekStart} red ${n('red')}>${t.maxRed}`)
    if (n('processed') > t.maxProcessed) misses.push(`${plans[i]!.weekStart} processed ${n('processed')}>${t.maxProcessed}`)
  })
  console.log(
    `${HEALTH[level].label.padEnd(15)} ${String(pool).padStart(5)} ${f1(dinners.length / weeks).padStart(11)}  ${f0(mean(m.map((x) => x.calories)))} ${f0(mean(m.map((x) => x.sodium))).padStart(7)} ${f1(mean(m.map((x) => ((x.satFat * 9) / x.calories) * 100)))}  ${f1(mean(m.map((x) => x.fiber)))}  ${f1(perWeek('fish'))} ${f1(perWeek('red'))} ${f1(perWeek('processed'))}  ${f1(perWeek('legume'))}  ${f0(mean(plans.map((p) => p.plan.total / 100)))}    ${mean(dinners.map((r) => r.rating)).toFixed(2)}  ${misses.length}`,
  )
  for (const x of misses.slice(0, 6)) console.log(`    miss: ${x}`)
  examples.push(`${HEALTH[level].label}: ${plans[0]!.plan.dinners.map((d) => byId.get(d.recipeId)!.title + (byId.get(d.recipeId)!.sides.length ? ` + ${byId.get(d.recipeId)!.sides.map((s) => s.short).join(', ')}` : '')).join(' | ')}`)
}
console.log('\nfirst week at each level:')
for (const e of examples) console.log(`  ${e}`)
