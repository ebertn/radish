import { readFileSync } from 'node:fs'
import type { Recipe, RecipeId } from '../../shared/domain.ts'
import { catalogById } from '../catalog.ts'
import { balance, plateOf } from '../../shared/plate.ts'
import { combine, composeMeals, sidesFrom } from '../meals.ts'
import { publishedSince } from '../planner.ts'

// Written by `pnpm crawl`. Gitignored: we don't redistribute NYT content.
export const RECIPES_PATH = 'data/cache/recipes.json'

let recipes: Recipe[] | null = null
let meals: Recipe[] | null = null
let byId: Map<RecipeId, Recipe> | null = null
let sides: ReturnType<typeof sidesFrom> | null = null

export function loadRecipes(): Recipe[] {
  recipes ??= JSON.parse(readFileSync(new URL('../../data/cache/recipes.json', import.meta.url), 'utf8')) as Recipe[]
  return recipes
}

/** What the planner chooses from: mains that are dinners alone, and mains paired with a side (server/meals.ts). */
export function loadMeals(): Recipe[] {
  if (meals) return meals
  const since = publishedSince(new Date(Date.now() - 31 * 86_400_000).toISOString().slice(0, 10))
  const composed = composeMeals(loadRecipes(), catalogById, since)
  sides = sidesFrom(loadRecipes(), catalogById, since)
  meals = composed.meals
  byId = new Map([...loadRecipes(), ...composed.sides, ...meals].map((r) => [r.id, r]))
  return meals
}

export function getRecipe(id: RecipeId): Recipe | undefined {
  loadMeals()
  const known = byId!.get(id)
  if (known || !id.includes('+')) return known
  // A saved week can hold a pairing the current rules no longer make: compose it again so it still opens.
  const [mainId, ...sideIds] = id.split('+')
  const main = byId!.get(mainId!)
  const parts = sideIds.map((sid) => sides!.find((sd) => sd.recipe.id === sid))
  if (!main || !parts.every((p) => p)) return undefined
  const picked = parts as NonNullable<(typeof parts)[number]>[]
  const recipe = combine(main, picked, balance(plateOf([...main.ingredients, ...picked.flatMap((p) => p.recipe.ingredients)], catalogById, null)))
  byId!.set(id, recipe)
  return recipe
}
