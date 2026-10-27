// Runs the same planner the API runs, in the browser. Loads the planner's slice of the corpus once,
// and each store's prices once per session.
import type { CatalogItem, ItemId, PlanRecipe, PlanRequest, PriceQuote, SwapRequest } from '../../shared/domain'
import { planWeek, swapOptions, type PlanInput } from '../../server/planner'

export type PlannerJob = { id: number } & ({ kind: 'plan'; body: PlanRequest } | { kind: 'swap'; body: SwapRequest })

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  const body = await res.json()
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `${res.status} ${res.statusText}`)
  return body as T
}

let shared: Promise<{ recipes: PlanRecipe[]; catalog: Map<ItemId, CatalogItem> }> | null = null
const prices = new Map<string, Promise<{ storeId: string; prices: Map<ItemId, PriceQuote> }>>()

function inputs(body: PlanRequest) {
  shared ??= Promise.all([get<PlanRecipe[]>('/api/plan-recipes'), get<CatalogItem[]>('/api/catalog')]).then(([recipes, items]) => ({
    recipes,
    catalog: new Map(items.map((i) => [i.id, i])),
  }))
  shared.catch(() => (shared = null))
  const key = `${body.settings.zip}:${body.settings.storeId ?? ''}`
  let quoted = prices.get(key)
  if (!quoted) {
    const q = new URLSearchParams({ zip: body.settings.zip, storeId: body.settings.storeId ?? '' })
    quoted = get<{ storeId: string; quotes: PriceQuote[] }>(`/api/prices?${q}`).then((r) => ({ storeId: r.storeId, prices: new Map(r.quotes.map((p) => [p.itemId, p])) }))
    prices.set(key, quoted)
    quoted.catch(() => prices.delete(key))
  }
  return Promise.all([shared, quoted])
}

self.onmessage = async (e: MessageEvent<PlannerJob>) => {
  const job = e.data
  try {
    const [{ recipes, catalog }, { storeId, prices }] = await inputs(job.body)
    const input: PlanInput = { request: job.body, recipes, catalog, prices, storeId }
    const t = performance.now()
    const result = job.kind === 'plan' ? planWeek(input) : swapOptions(input, job.body.day, job.body.replacing)
    self.postMessage({ id: job.id, result, ms: Math.round(performance.now() - t) })
  } catch (err) {
    self.postMessage({ id: job.id, error: err instanceof Error ? err.message : 'Planning failed' })
  }
}
