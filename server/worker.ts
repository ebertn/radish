// The Cloudflare Worker: the same API as main.ts over D1, for the build that plans in the browser.
// Recipes are static assets (scripts/worker-assets.ts writes them), so a request never parses the corpus.
import type { D1Database, ExecutionContext, Fetcher, ScheduledController } from '@cloudflare/workers-types'
import { accountsIn } from './accounts.ts'
import { createApp } from './app.ts'
import { catalog } from './catalog.ts'
import { type Sql, sqlCache } from './db.ts'
import { canQuoteLive, quotePrices, refreshPrices } from './prices.ts'
import { pushSubsIn, vapidFromEnv } from './push.ts'
import { sendFreezerReminders } from './reminders.ts'
import { findStores, updateCachedStore } from './stores.ts'

interface Env {
  DB: D1Database
  ASSETS: Fetcher
}

// Each cron run stays under the free plan's 10 ms of CPU: Kroger answers a search with up to 50 KB of JSON,
// about 3 ms an item to parse. At one run a minute, the whole catalog refreshes in about 3 hours.
const REFRESH_PER_RUN = 2

const d1 = (db: D1Database): Sql => ({
  all: async <T>(query: string, ...args: unknown[]) => (await db.prepare(query).bind(...args).all<T>()).results,
  run: async (query, ...args) => (await db.prepare(query).bind(...args).run()).meta.changes,
})

const asset = (env: Env, req: Request, path: string) => env.ASSETS.fetch(new URL(path, req.url).toString()) as unknown as Promise<Response>

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url)
    if (pathname === '/api/plan-recipes') return asset(env, req, '/data/plan-recipes.json')
    // Paired meals have ids like `main+side`, which arrive percent-encoded.
    const recipe = /^\/api\/recipes\/([\w+-]+)$/.exec(decodeURIComponent(pathname))
    if (recipe) {
      const res = await asset(env, req, `/data/recipes/${recipe[1]}.json`)
      // A missing file comes back as the single-page app's index.html.
      return res.headers.get('content-type')?.includes('json') ? res : Response.json({ error: `No recipe ${recipe[1]}` }, { status: 404 })
    }
    const sql = d1(env.DB)
    const cache = sqlCache(sql)
    const app = createApp({
      catalog: async () => catalog,
      recipes: () => Promise.reject(new Error('This build plans in the browser')),
      recipe: () => Promise.reject(new Error('Served from static assets')),
      findStores: (zip) => findStores(cache, zip),
      quotePrices: (store, items, reference) => quotePrices({ cache, fillLimit: 0 }, store, items, reference),
      canQuoteLive,
      saveStore: (zip, store) => updateCachedStore(cache, zip, store),
      accounts: accountsIn(sql),
      push: { sql, subs: pushSubsIn(sql), vapid: vapidFromEnv(process.env) },
    })
    return app.fetch(req)
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const sql = d1(env.DB)
    ctx.waitUntil(refreshPrices(sqlCache(sql), catalog, REFRESH_PER_RUN))
    // Freezer reminders: one small query a minute, and a plan read only for devices whose evening it is.
    const vapid = vapidFromEnv(process.env)
    if (vapid) ctx.waitUntil(sendFreezerReminders(sql, pushSubsIn(sql), vapid, Date.now()))
  },
}
