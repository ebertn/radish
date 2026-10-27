// Sql over Node's built-in node:sqlite, for the Node server and tests.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Sql } from './db.ts'

const MIGRATIONS = new URL('../migrations/', import.meta.url)

// The database opens on first use, so importing the API (as tests do) never touches the file.
export function openSqlite(path: string): Sql {
  let db: DatabaseSync | null = null
  const open = () => {
    if (db) return db
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    db = new DatabaseSync(path)
    db.exec('PRAGMA journal_mode = WAL')
    for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'))
    return db
  }
  type Arg = string | number | null
  return {
    all: async <T>(query: string, ...args: unknown[]) => open().prepare(query).all(...(args as Arg[])) as T[],
    run: async (query, ...args) => Number(open().prepare(query).run(...(args as Arg[])).changes),
  }
}
