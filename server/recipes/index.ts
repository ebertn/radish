import { readFileSync } from 'node:fs'
import type { CourseFix, Recipe, RecipeId } from '../../shared/domain.ts'
import { catalogById } from '../catalog.ts'
import { balance, plateOf } from '../../shared/plate.ts'
import { combine, type Composed, composeMeals, type Side, sideOf, withCourses } from '../meals.ts'
import { publishedSince } from '../planner.ts'

// Written by `pnpm crawl`. Gitignored: we don't redistribute NYT content.
export const RECIPES_PATH = 'data/cache/recipes.json'

let recipes: Recipe[] | null = null
let composed: Composed | null = null
let byId: Map<RecipeId, Recipe> | null = null
// Per household's course fixes; few households, and each fix set rarely changes.
const fixed = new Map<string, Recipe[]>()

export function loadRecipes(): Recipe[] {
  recipes ??= JSON.parse(readFileSync(new URL('../../data/cache/recipes.json', import.meta.url), 'utf8')) as Recipe[]
  return recipes
}

/** What the planner chooses from: mains that are dinners alone, and mains paired with sides (server/meals.ts), after any course fixes. */
export function loadMeals(courses: CourseFix[] = []): Recipe[] {
  if (!composed) {
    const since = publishedSince(new Date(Date.now() - 31 * 86_400_000).toISOString().slice(0, 10))
    composed = composeMeals(loadRecipes(), catalogById, since)
    byId = new Map([...loadRecipes(), ...composed.sides.map((s) => s.recipe), ...composed.meals].map((r) => [r.id, r]))
  }
  if (!courses.length) return composed.meals
  const key = JSON.stringify([...courses].sort((a, b) => a.recipeId.localeCompare(b.recipeId)))
  let meals = fixed.get(key)
  if (!meals) {
    meals = withCourses(composed, courses, byId!, catalogById)
    if (fixed.size >= 50) fixed.clear()
    fixed.set(key, meals)
  }
  return meals
}

export function getRecipe(id: RecipeId): Recipe | undefined {
  loadMeals()
  const known = byId!.get(id)
  if (known || !id.includes('+')) return known
  // A pairing this household's course fixes made, or one a saved week holds that the current rules no longer
  // make: compose it so it still opens. Any recipe can be a side here, since a household can call one a side.
  const [mainId, ...sideIds] = id.split('+')
  const main = byId!.get(mainId!)
  const parts = sideIds.map((sid) => composed!.sides.find((sd) => sd.recipe.id === sid) ?? (byId!.has(sid) ? sideOf(byId!.get(sid)!, catalogById) : undefined))
  if (!main || !parts.every((p) => p)) return undefined
  const picked = parts as Side[]
  const recipe = combine(main, picked, balance(plateOf([...main.ingredients, ...picked.flatMap((p) => p.recipe.ingredients)], catalogById, null)))
  byId!.set(id, recipe)
  return recipe
}
