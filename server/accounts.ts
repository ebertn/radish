// Accounts and their synced state docs, in SQLite through Node's built-in node:sqlite.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export interface Doc {
  value: unknown
  version: number
}

export type PutResult = { ok: true; version: number } | { ok: false; doc: Doc }

export interface Accounts {
  /** Creates an account seeded with `docs` (each at version 1) and returns its token. Only the token's hash is stored. */
  create(docs: Record<string, unknown>): string
  /** The account a bearer token belongs to, or null. */
  accountFor(token: string): string | null
  docs(accountId: string): Record<string, Doc>
  /** Writes `value` if the stored version is `baseVersion` (0: the doc must not exist yet); otherwise returns the stored doc. */
  put(accountId: string, key: string, value: unknown, baseVersion: number): PutResult
}

const sha256 = (token: string) => createHash('sha256').update(token).digest('hex')

// The database opens on first use, so importing the API (as tests do) never touches the file.
export function openAccounts(path: string): Accounts {
  let db: DatabaseSync | null = null
  const open = () => {
    if (db) return db
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    db = new DatabaseSync(path)
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, created_at INTEGER);
      CREATE TABLE IF NOT EXISTS docs (
        account_id TEXT, key TEXT, value TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER,
        PRIMARY KEY (account_id, key)
      );
    `)
    return db
  }

  return {
    create(docs) {
      const d = open()
      const id = randomUUID()
      const token = randomBytes(32).toString('base64url')
      const now = Date.now()
      const insert = d.prepare('INSERT INTO docs (account_id, key, value, version, updated_at) VALUES (?, ?, ?, 1, ?)')
      d.exec('BEGIN')
      try {
        d.prepare('INSERT INTO accounts (id, token_hash, created_at) VALUES (?, ?, ?)').run(id, sha256(token), now)
        for (const [key, value] of Object.entries(docs)) insert.run(id, key, JSON.stringify(value), now)
        d.exec('COMMIT')
      } catch (err) {
        d.exec('ROLLBACK')
        throw err
      }
      return token
    },

    accountFor(token) {
      const row = open().prepare('SELECT id FROM accounts WHERE token_hash = ?').get(sha256(token)) as { id: string } | undefined
      return row?.id ?? null
    },

    docs(accountId) {
      const rows = open().prepare('SELECT key, value, version FROM docs WHERE account_id = ?').all(accountId) as { key: string; value: string; version: number }[]
      return Object.fromEntries(rows.map((r) => [r.key, { value: JSON.parse(r.value) as unknown, version: r.version }]))
    },

    // node:sqlite is synchronous, so the read and the write below can't interleave with another request.
    put(accountId, key, value, baseVersion) {
      const d = open()
      const row = d.prepare('SELECT value, version FROM docs WHERE account_id = ? AND key = ?').get(accountId, key) as { value: string; version: number } | undefined
      const current = row?.version ?? 0
      if (current !== baseVersion) return { ok: false, doc: { value: row ? (JSON.parse(row.value) as unknown) : null, version: current } }
      const version = current + 1
      d.prepare(
        `INSERT INTO docs (account_id, key, value, version, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (account_id, key) DO UPDATE SET value = excluded.value, version = excluded.version, updated_at = excluded.updated_at`,
      ).run(accountId, key, JSON.stringify(value), version, Date.now())
      return { ok: true, version }
    },
  }
}
