import { describe, expect, it } from 'vitest'
import { accountsIn } from './accounts.ts'
import { createApp } from './app.ts'
import { openSqlite } from './sqlite.ts'

// A fresh database per test: every browser shares the one household account, so tests can't share a DB.
function client() {
  const accounts = accountsIn(openSqlite(':memory:'))
  const app = createApp({
    catalog: async () => [],
    recipes: async () => [],
    recipe: async () => undefined,
    findStores: async () => [],
    quotePrices: async () => new Map(),
    accounts,
  })
  const json = (method: string, path: string, body?: unknown, token?: string) =>
    app.request(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
  const join = async (): Promise<string> => {
    const res = await json('POST', '/api/account', {})
    expect(res.status).toBe(200)
    return ((await res.json()) as { token: string }).token
  }
  const put = (token: string, key: string, value: unknown, baseVersion: number) => json('PUT', `/api/state/${key}`, { value, baseVersion }, token)
  const state = async (token: string) => ((await (await json('GET', '/api/state', undefined, token)).json()) as { docs: Record<string, unknown> }).docs
  return { json, join, put, state }
}

describe('household account', () => {
  it('gives every browser the same account, so a plan made in one shows up in the other', async () => {
    const { join, put, state } = client()
    const safari = await join()
    const portal = await join()
    expect(portal).toBe(safari)
    const plan = { dinners: [{ day: 0, recipeId: '1' }] }
    expect((await put(safari, 'plans:2026-10-26', plan, 0)).status).toBe(200)
    expect(await state(portal)).toEqual({ 'plans:2026-10-26': { value: plan, version: 1 } })
    // The second browser planning the same week loses the race and gets the first plan back.
    const res = await put(portal, 'plans:2026-10-26', { dinners: [{ day: 0, recipeId: '2' }] }, 0)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ value: plan, version: 1 })
  })

  it('writes a doc when baseVersion matches and bumps its version', async () => {
    const { join, put, state } = client()
    const token = await join()
    expect((await put(token, 'owned', ['salt'], 0)).status).toBe(200)
    const res = await put(token, 'owned', ['salt', 'pepper'], 1)
    expect(await res.json()).toEqual({ version: 2 })
    expect((await state(token)).owned).toEqual({ value: ['salt', 'pepper'], version: 2 })
  })

  it('answers a stale baseVersion with 409 and the server copy', async () => {
    const { join, put } = client()
    const token = await join()
    await put(token, 'creatorCode', 'A', 0)
    expect((await put(token, 'creatorCode', 'B', 1)).status).toBe(200)
    const res = await put(token, 'creatorCode', 'C', 1)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ value: 'B', version: 2 })
  })

  it('rejects missing and unknown tokens', async () => {
    const { json, put } = client()
    expect((await json('GET', '/api/state')).status).toBe(401)
    expect((await json('GET', '/api/state', undefined, 'not-a-token')).status).toBe(401)
    expect((await put('not-a-token', 'theme', 'dark', 0)).status).toBe(401)
  })

  it('rejects unknown keys, oversized docs and bad versions', async () => {
    const { join, put } = client()
    const token = await join()
    expect((await put(token, 'passwords', 'x', 0)).status).toBe(400)
    expect((await put(token, 'plans:next-week', {}, 0)).status).toBe(400)
    expect((await put(token, 'owned', [], -1)).status).toBe(400)
    expect((await put(token, 'cooked', ['x'.repeat(600 * 1024)], 0)).status).toBe(413)
  })
})
