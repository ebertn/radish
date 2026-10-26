import type { CatalogItem, PlanRequest, Recipe, RecipeId, Store, SwapOption, SwapRequest, WeekPlan } from '../../shared/domain'

export const USE_FIXTURES = import.meta.env.VITE_FIXTURES === '1'

const fixtures = () => import('./fixtures')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } })
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`
    try {
      const body = (await res.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      // Non-JSON error body; keep the status line.
    }
    throw new Error(message)
  }
  return (await res.json()) as T
}

export async function getStores(zip: string): Promise<Store[]> {
  if (USE_FIXTURES) return (await fixtures()).fixtureStores(zip)
  return request<Store[]>(`/api/stores?zip=${encodeURIComponent(zip)}`)
}

export async function getCatalog(): Promise<CatalogItem[]> {
  if (USE_FIXTURES) return (await fixtures()).CATALOG
  return request<CatalogItem[]>('/api/catalog')
}

export async function getRecipe(id: RecipeId): Promise<Recipe> {
  if (USE_FIXTURES) return (await fixtures()).fixtureRecipe(id)
  return request<Recipe>(`/api/recipes/${encodeURIComponent(id)}`)
}

export async function postPlan(body: PlanRequest): Promise<WeekPlan> {
  if (USE_FIXTURES) return (await fixtures()).fixturePlan(body)
  return request<WeekPlan>('/api/plan', { method: 'POST', body: JSON.stringify(body) })
}

export async function postSwapOptions(body: SwapRequest): Promise<SwapOption[]> {
  if (USE_FIXTURES) return (await fixtures()).fixtureSwapOptions(body)
  return request<SwapOption[]>('/api/swap-options', { method: 'POST', body: JSON.stringify(body) })
}
