// Plans consecutive weeks the way the app does (each week excludes dinners from the weeks around it and passes
// them as recent history) and reports how often the same main ingredient and side come back.
// Usage: tsx scripts/variety-report.ts [weeks=8] [people=1] [budget cents=10500]
import type { PlanRequest, Recipe, Settings, WeekPlan } from '../shared/domain.ts'
import { catalogById } from '../server/catalog.ts'
import { heroOf, planWeek } from '../server/planner.ts'
import { estimateQuote } from '../server/prices.ts'
import { loadMeals } from '../server/recipes/index.ts'

const [weeks = 8, people = 1, budget = 10500] = process.argv.slice(2).map(Number)
const meals = loadMeals()
const byId = new Map(meals.map((m) => [m.id, m]))
const store = { id: 's', name: 'Ralphs', chain: 'ralphs', address: '', distanceKm: 1, priceSource: 'estimate' as const, priceIndex: 1, logo: null }
const prices = new Map([...catalogById.values()].map((i) => [i.id, estimateQuote(store, i)]))
const settings: Settings = {
  people, kidFriendly: false, nights: [0, 1, 2, 3, 4], maxMinutes: 'any', shoppingDay: 'auto', budget, cheapestWeek: false, diet: 'anything',
  meatlessNights: 1, equipment: ['oven', 'airFryer'], styles: [], health: 'any', allergies: [], wontEat: [], customAvoid: [], zip: '90024', storeId: 's',
}

const hero = (r: Recipe) => heroOf(r, catalogById) ?? '-'

const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)
const plans: { weekStart: string; plan: WeekPlan }[] = []
const t0 = Date.now()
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
const ms = Math.round((Date.now() - t0) / weeks)

const heroes: string[][] = []
const sides: string[][] = []
for (const { weekStart, plan } of plans) {
  const rs = plan.dinners.map((d) => byId.get(d.recipeId)!)
  heroes.push(rs.map(hero))
  sides.push(rs.flatMap((r) => r.sides.map((s) => s.id)))
  console.log(`\n${weekStart}  $${(plan.total / 100).toFixed(2)}`)
  for (const r of rs) console.log(`  ${r.title.slice(0, 50).padEnd(50)} ${r.sides.map((s) => `+ ${s.title}`).join(' ').slice(0, 45).padEnd(45)} [${hero(r)}]`)
}

const tally = (xs: string[][]) => {
  const weeksWith = new Map<string, number>()
  for (const week of xs) for (const x of new Set(week)) weeksWith.set(x, (weeksWith.get(x) ?? 0) + 1)
  return [...weeksWith].sort((a, b) => b[1] - a[1])
}
// A dinner "repeats" when its main ingredient was also a main ingredient in either of the previous two weeks.
let repeats = 0
let total = 0
heroes.forEach((week, w) => {
  const before = new Set([...(heroes[w - 1] ?? []), ...(heroes[w - 2] ?? [])])
  for (const h of week) {
    total++
    if (before.has(h)) repeats++
  }
})
const withinWeek = heroes.reduce((n, week) => n + (week.length - new Set(week).size), 0)
console.log(`\n${weeks} weeks, ${ms} ms a plan`)
console.log(`main ingredient repeats from the last 2 weeks: ${repeats}/${total} dinners (${Math.round((repeats / total) * 100)}%)`)
console.log(`main ingredient repeats within a week: ${withinWeek}`)
console.log('weeks with each main ingredient:', tally(heroes).slice(0, 10).map(([k, n]) => `${k} ${n}`).join(' · '))
console.log('weeks with each side:', tally(sides).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(' · '))
// Sharing within a week: fresh (non-staple) items on the list that two or more dinners use, and list length.
const fresh = (l: WeekPlan['list'][number]) => !catalogById.get(l.itemId)!.staple
const avg = (f: (p: WeekPlan) => number) => (plans.reduce((a, p) => a + f(p.plan), 0) / weeks).toFixed(1)
console.log(`fresh items shared by 2+ dinners: ${avg((p) => p.list.filter((l) => fresh(l) && l.usedBy.length >= 2).length)} a week; fresh lines on the list: ${avg((p) => p.list.filter(fresh).length)}; leftovers: ${avg((p) => p.leftovers.length)}`)
console.log(`avg week $${(plans.reduce((a, p) => a + p.plan.total, 0) / weeks / 100).toFixed(2)}`)
const beans = /cannellini|butter-beans|white-beans/
console.log(`weeks with white beans anywhere: ${plans.filter((p) => p.plan.list.some((l) => beans.test(l.itemId))).length}/${weeks}`)
