import { readFileSync } from 'node:fs'
import type { Recipe, RecipeId } from '../../shared/domain.ts'
import { catalogById } from '../catalog.ts'
import { composeMeals } from '../meals.ts'
import { publishedSince } from '../planner.ts'

// Written by `pnpm crawl`. Gitignored: we don't redistribute NYT content.
export const RECIPES_PATH = 'data/cache/recipes.json'

let recipes: Recipe[] | null = null
let meals: Recipe[] | null = null
let byId: Map<RecipeId, Recipe> | null = null

export function loadRecipes(): Recipe[] {
  recipes ??= JSON.parse(readFileSync(new URL('../../data/cache/recipes.json', import.meta.url), 'utf8')) as Recipe[]
  return recipes
}

/** What the planner chooses from: mains that are dinners alone, and mains paired with a side (server/meals.ts). */
export function loadMeals(): Recipe[] {
  if (meals) return meals
  const since = publishedSince(new Date(Date.now() - 31 * 86_400_000).toISOString().slice(0, 10))
  const composed = composeMeals(loadRecipes(), catalogById, since)
  meals = composed.meals
  byId = new Map([...loadRecipes(), ...composed.sides, ...meals].map((r) => [r.id, r]))
  return meals
}

export function getRecipe(id: RecipeId): Recipe | undefined {
  loadMeals()
  return byId!.get(id)
}
