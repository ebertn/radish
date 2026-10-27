// Writes the recipe data the Worker serves as static assets into dist/data, after `vite build`:
// one file per recipe for /api/recipes/:id, and the planner's slice for /api/plan-recipes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { planSlice } from '../server/app.ts'
import { loadRecipes } from '../server/recipes/index.ts'

const recipes = loadRecipes()
mkdirSync('dist/data/recipes', { recursive: true })
for (const r of recipes) writeFileSync(`dist/data/recipes/${r.id}.json`, JSON.stringify(r))
// The cutoff only moves forward, so the slice stays a superset of what the planner allows after this build.
const slice = planSlice(recipes, Date.now())
writeFileSync('dist/data/plan-recipes.json', JSON.stringify(slice))
console.log(`wrote ${recipes.length} recipes and a plan slice of ${slice.length}`)
