import { readFileSync } from 'node:fs'
import type { Recipe, RecipeId } from '../../shared/domain.ts'

// Written by `pnpm crawl`. Gitignored: we don't redistribute NYT content.
export const RECIPES_PATH = 'data/cache/recipes.json'

let recipes: Recipe[] | null = null
let byId: Map<RecipeId, Recipe> | null = null

export function loadRecipes(): Recipe[] {
  recipes ??= JSON.parse(readFileSync(new URL('../../data/cache/recipes.json', import.meta.url), 'utf8')) as Recipe[]
  return recipes
}

export function getRecipe(id: RecipeId): Recipe | undefined {
  byId ??= new Map(loadRecipes().map((r) => [r.id, r]))
  return byId.get(id)
}
