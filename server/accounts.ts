// Accounts and their synced state docs.
import { first, type Sql } from './db.ts'

export interface Doc {
  value: unknown
  version: number
}

export type PutResult = { ok: true; version: number } | { ok: false; doc: Doc }

export interface Accounts {
  /**
   * The household account every browser shares, created on first use. Its token is handed to anyone who
   * can reach the app, so it's stored as-is; reaching the app is the access check until there's sign-in.
   */
  household(): Promise<string>
  /** The household account if `token` is its token, else null. Other accounts are dormant. */
  accountFor(token: string): Promise<string | null>
  docs(accountId: string): Promise<Record<string, Doc>>
  /** Writes `value` if the stored version is `baseVersion` (0: the doc must not exist yet); otherwise returns the stored doc. */
  put(accountId: string, key: string, value: unknown, baseVersion: number): Promise<PutResult>
}

async function sha256(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function accountsIn(sql: Sql): Accounts {
  return {
    async household() {
      const row = await first<{ token: string }>(sql, 'SELECT token FROM household WHERE id = 1')
      if (row) return row.token
      const id = crypto.randomUUID()
      const token = newToken()
      await sql.run('INSERT INTO accounts (id, token_hash, created_at) VALUES (?, ?, ?)', id, await sha256(token), Date.now())
      if (await sql.run('INSERT OR IGNORE INTO household (id, account_id, token) VALUES (1, ?, ?)', id, token)) return token
      // Another request created the household first.
      await sql.run('DELETE FROM accounts WHERE id = ?', id)
      return (await first<{ token: string }>(sql, 'SELECT token FROM household WHERE id = 1'))!.token
    },

    async accountFor(token) {
      const row = await first<{ id: string }>(
        sql,
        'SELECT a.id FROM accounts a JOIN household h ON h.account_id = a.id WHERE a.token_hash = ?',
        await sha256(token),
      )
      return row?.id ?? null
    },

    async docs(accountId) {
      const rows = await sql.all<{ key: string; value: string; version: number }>('SELECT key, value, version FROM docs WHERE account_id = ?', accountId)
      return Object.fromEntries(rows.map((r) => [r.key, { value: JSON.parse(r.value) as unknown, version: r.version }]))
    },

    // One conditional statement per write, so concurrent writers can't both win.
    async put(accountId, key, value, baseVersion) {
      const json = JSON.stringify(value)
      const now = Date.now()
      const written =
        baseVersion === 0
          ? await sql.run(
              'INSERT INTO docs (account_id, key, value, version, updated_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT (account_id, key) DO NOTHING',
              accountId,
              key,
              json,
              now,
            )
          : await sql.run(
              'UPDATE docs SET value = ?, version = version + 1, updated_at = ? WHERE account_id = ? AND key = ? AND version = ?',
              json,
              now,
              accountId,
              key,
              baseVersion,
            )
      if (written) return { ok: true, version: baseVersion + 1 }
      const row = await first<{ value: string; version: number }>(sql, 'SELECT value, version FROM docs WHERE account_id = ? AND key = ?', accountId, key)
      return { ok: false, doc: { value: row ? (JSON.parse(row.value) as unknown) : null, version: row?.version ?? 0 } }
    },
  }
}
