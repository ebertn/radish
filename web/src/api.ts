import type { PlannerJob } from './planner.worker'
import type { CatalogItem, PlanRequest, Recipe, RecipeId, Store, SwapOption, SwapRequest, WeekPlan } from '../../shared/domain'

export const USE_FIXTURES = import.meta.env.VITE_FIXTURES === '1'

const fixtures = () => import('./fixtures')

// The browser-planning build runs planner.ts in a Web Worker instead of calling /api/plan and /api/swap-options.
export const PLAN_IN_BROWSER = import.meta.env.VITE_PLAN_IN_BROWSER === '1'
let worker: Worker | null = null
let jobs = 0
const pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>()

function planInBrowser(job: Omit<PlannerJob, 'id'> & { kind: 'plan' }): Promise<WeekPlan>
function planInBrowser(job: Omit<PlannerJob, 'id'> & { kind: 'swap' }): Promise<SwapOption[]>
function planInBrowser(job: Omit<PlannerJob, 'id'>): Promise<unknown> {
  if (!worker) {
    worker = new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; result?: never; error?: string; ms?: number }>) => {
      const p = pending.get(e.data.id)
      pending.delete(e.data.id)
      if (e.data.error !== undefined) p?.reject(new Error(e.data.error))
      else {
        console.info(`[planner] in browser: ${e.data.ms} ms`)
        p?.resolve(e.data.result!)
      }
    }
  }
  const id = ++jobs
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker!.postMessage({ ...job, id } as PlannerJob)
  })
}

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
  if (PLAN_IN_BROWSER) return planInBrowser({ kind: 'plan', body })
  return request<WeekPlan>('/api/plan', { method: 'POST', body: JSON.stringify(body) })
}

export async function postSwapOptions(body: SwapRequest): Promise<SwapOption[]> {
  if (USE_FIXTURES) return (await fixtures()).fixtureSwapOptions(body)
  if (PLAN_IN_BROWSER) return planInBrowser({ kind: 'swap', body })
  return request<SwapOption[]>('/api/swap-options', { method: 'POST', body: JSON.stringify(body) })
}
