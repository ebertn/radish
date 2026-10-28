// How the corpus fills a plate: share of mains that are a dinner on their own, what the rest lack,
// and a sample per bucket to eyeball. Usage: tsx scripts/plate-report.ts [title regex]
import type { Recipe } from '../shared/domain.ts'
import { isRounded, partsOf, plateOf } from '../shared/plate.ts'
import { catalogById } from '../server/catalog.ts'
import { crowding, pairingsFor, sidesFrom } from '../server/meals.ts'
import { loadRecipes } from '../server/recipes/index.ts'

const recent = loadRecipes().filter((r) => r.published >= '2021-10-01')
const show = (r: Recipe) => {
  const p = plateOf(r.ingredients, catalogById, r.macros)
  return `${r.title.padEnd(58).slice(0, 58)} P${String(p.protein).padStart(4)} V${String(p.veg).padStart(4)} S${String(p.starch).padStart(4)}  ${partsOf(p).join('+') || '-'}`
}

const filter = process.argv[2]
if (filter === '--pairs') {
  const sides = sidesFrom(loadRecipes(), catalogById, '2021-10-01')
  const mains = recent.filter((r) => r.course === 'main')
  const overused = crowding(mains, sides, catalogById)
  const re = process.argv[3] ? new RegExp(process.argv[3], 'i') : null
  let dropped = 0
  const used = new Map<string, number>()
  for (const main of mains) {
    const rounded = isRounded(plateOf(main.ingredients, catalogById, main.macros))
    const pairs = pairingsFor(main, sides, catalogById, overused)
    if (!rounded && !pairs.length) dropped++
    for (const p of pairs) for (const sd of p.sides) used.set(sd.recipe.title, (used.get(sd.recipe.title) ?? 0) + 1)
    if (re?.test(main.title)) {
      console.log(`\n${show(main)}  [${main.cuisine || 'no cuisine'}]${main.serveWith.length ? `\n   NYT: ${main.serveWith.join(' | ')}` : ''}`)
      if (rounded) console.log('   (a dinner on its own)')
      for (const p of pairs) console.log(`   + ${p.sides.map((sd) => sd.recipe.title).join(' + ').padEnd(60).slice(0, 60)} ${p.score.toFixed(0).padStart(4)}  ${p.why.join(', ')}`)
    }
  }
  console.log(`\n${mains.length} mains, ${dropped} not rounded with no pairing (dropped)`)
  console.log('most used sides:', [...used].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([t, n]) => `${t} ${n}`).join(' · '))
  console.log('NYT sides used:', [...used].filter(([t]) => !sides.find((s) => s.recipe.title === t)?.recipe.id.startsWith('basic-')).length, 'of', sides.length - 24)
  process.exit(0)
}
if (filter) {
  for (const r of recent.filter((r) => new RegExp(filter, 'i').test(r.title)).slice(0, 40)) console.log(`${r.course.padEnd(5)} ${show(r)}`)
  process.exit(0)
}

for (const course of ['main', 'side'] as const) {
  const rs = recent.filter((r) => r.course === course)
  const buckets = new Map<string, Recipe[]>()
  for (const r of rs) {
    const p = plateOf(r.ingredients, catalogById, r.macros)
    const key = `${isRounded(p) ? 'rounded' : 'needs a side'}: ${partsOf(p).join('+') || 'nothing'}`
    buckets.set(key, [...(buckets.get(key) ?? []), r])
  }
  console.log(`\n=== ${course}s (${rs.length}) ===`)
  for (const [key, list] of [...buckets].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n${key}: ${list.length} (${Math.round((list.length / rs.length) * 100)}%)`)
    for (const r of list.slice(0, 6)) console.log(`  ${show(r)}`)
  }
}
