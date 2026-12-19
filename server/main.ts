import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { join } from 'node:path'
import { accountsIn } from './accounts.ts'
import { createApp } from './app.ts'
import { catalog } from './catalog.ts'
import { sqlCache } from './db.ts'
import { canQuoteLive, quotePrices } from './prices.ts'
import { pushSubsIn, vapidFromEnv } from './push.ts'
import { sendFreezerReminders } from './reminders.ts'
import { openSqlite } from './sqlite.ts'
import { findStores, updateCachedStore } from './stores.ts'

const sql = openSqlite(join(process.cwd(), 'data', 'db', 'tapcook.sqlite'))
const cache = sqlCache(sql)
// The crawled corpus is loaded lazily so the API still starts (and /api/stores still works) before `pnpm crawl` has run.
const corpus = () => import('./recipes/index.ts')

const app = createApp({
  catalog: async () => catalog,
  recipes: async (courses) => (await corpus()).loadMeals(courses),
  recipe: async (id) => (await corpus()).getRecipe(id),
  findStores: (zip) => findStores(cache, zip),
  quotePrices: (store, items, reference) => quotePrices({ cache, fillLimit: Infinity }, store, items, reference),
  canQuoteLive,
  saveStore: (zip, store) => updateCachedStore(cache, zip, store),
  accounts: accountsIn(sql),
  push: { sql, subs: pushSubsIn(sql), vapid: vapidFromEnv(process.env) },
})

// The Worker's cron sends reminders on Cloudflare; here a timer does.
const vapid = vapidFromEnv(process.env)
if (vapid) setInterval(() => void sendFreezerReminders(sql, pushSubsIn(sql), vapid, Date.now()), 60_000)

if (process.env.NODE_ENV === 'production') {
  app.use('*', serveStatic({ root: './dist' }))
  app.get('*', serveStatic({ root: './dist', path: 'index.html' }))
}

const port = Number(process.env.PORT ?? 8787)
serve({ fetch: app.fetch, port }, () => console.log(`api on :${port}`))
