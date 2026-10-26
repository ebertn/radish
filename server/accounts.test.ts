import { describe, expect, it } from 'vitest'
import { openAccounts } from './accounts.ts'
import { createApp } from './app.ts'

const app = createApp({
  catalog: async () => [],
  recipes: async () => [],
  recipe: async () => undefined,
  findStores: async () => [],
  quotePrices: async () => new Map(),
  accounts: openAccounts(':memory:'),
})

const json = (method: string, path: string, body?: unknown, token?: string) =>
  app.request(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  })

async function newAccount(docs: Record<string, unknown> = {}): Promise<string> {
  const res = await json('POST', '/api/account', { docs })
  expect(res.status).toBe(200)
  return ((await res.json()) as { token: string }).token
}

const put = (token: string, key: string, value: unknown, baseVersion: number) => json('PUT', `/api/state/${key}`, { value, baseVersion }, token)

describe('accounts', () => {
  it('creates an account and reads back the seeded docs', async () => {
    const plan = { dinners: [{ day: 0, recipeId: '1' }] }
    const token = await newAccount({ theme: 'dark', 'plans:2026-10-26': plan })
    expect(token).toMatch(/^[\w-]{43}$/)
    const res = await json('GET', '/api/state', undefined, token)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ docs: { theme: { value: 'dark', version: 1 }, 'plans:2026-10-26': { value: plan, version: 1 } } })
  })

  it('writes a doc when baseVersion matches and bumps its version', async () => {
    const token = await newAccount({ owned: ['salt'] })
    const res = await put(token, 'owned', ['salt', 'pepper'], 1)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ version: 2 })
    expect((await put(token, 'checked:2026-11-02', ['milk'], 0)).status).toBe(200)
    const { docs } = (await (await json('GET', '/api/state', undefined, token)).json()) as { docs: Record<string, unknown> }
    expect(docs.owned).toEqual({ value: ['salt', 'pepper'], version: 2 })
    expect(docs['checked:2026-11-02']).toEqual({ value: ['milk'], version: 1 })
  })

  it('answers a stale baseVersion with 409 and the server copy', async () => {
    const token = await newAccount({ creatorCode: 'A' })
    expect((await put(token, 'creatorCode', 'B', 1)).status).toBe(200)
    const res = await put(token, 'creatorCode', 'C', 1)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ value: 'B', version: 2 })
  })

  it('treats baseVersion 0 as create-only', async () => {
    const token = await newAccount({ 'plans:2026-10-26': { dinners: ['first'] } })
    const res = await put(token, 'plans:2026-10-26', { dinners: ['second'] }, 0)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ value: { dinners: ['first'] }, version: 1 })
  })

  it('keeps accounts apart and rejects missing or unknown tokens', async () => {
    const a = await newAccount({ theme: 'dark' })
    const b = await newAccount({ theme: 'light' })
    expect(((await (await json('GET', '/api/state', undefined, b)).json()) as { docs: { theme: unknown } }).docs.theme).toEqual({ value: 'light', version: 1 })
    expect((await put(a, 'theme', 'light', 1)).status).toBe(200)
    expect((await json('GET', '/api/state')).status).toBe(401)
    expect((await json('GET', '/api/state', undefined, 'not-a-token')).status).toBe(401)
    expect((await put('not-a-token', 'theme', 'dark', 1)).status).toBe(401)
  })

  it('rejects unknown keys, oversized docs and bad versions', async () => {
    const token = await newAccount()
    expect((await put(token, 'passwords', 'x', 0)).status).toBe(400)
    expect((await put(token, 'plans:next-week', {}, 0)).status).toBe(400)
    expect((await put(token, 'owned', [], -1)).status).toBe(400)
    expect((await put(token, 'cooked', ['x'.repeat(600 * 1024)], 0)).status).toBe(413)
    expect((await json('POST', '/api/account', { docs: { nope: 1 } })).status).toBe(400)
  })
})
