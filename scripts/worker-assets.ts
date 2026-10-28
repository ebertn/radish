// Writes the recipe data the Worker serves as static assets into dist/data, after `vite build`:
// one file per recipe, side and paired meal for /api/recipes/:id, and the planner's slice of meals for /api/plan-recipes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { planSlice } from '../server/app.ts'
import { getRecipe, loadMeals, loadRecipes } from '../server/recipes/index.ts'

const meals = loadMeals()
const ids = new Set([...loadRecipes(), ...meals].map((r) => r.id))
mkdirSync('dist/data/recipes', { recursive: true })
for (const id of ids) writeFileSync(`dist/data/recipes/${id}.json`, JSON.stringify(getRecipe(id)))
// The cutoff only moves forward, so the slice stays a superset of what the planner allows after this build.
const slice = planSlice(meals, Date.now())
writeFileSync('dist/data/plan-recipes.json', JSON.stringify(slice))
console.log(`wrote ${ids.size} recipes and a plan slice of ${slice.length}`)
