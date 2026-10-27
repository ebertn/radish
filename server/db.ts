// The SQL the server needs, met by node:sqlite locally (sqlite.ts) and by D1 on Cloudflare (worker.ts).

export interface Sql {
  all<T>(query: string, ...args: unknown[]): Promise<T[]>
  /** Runs a write and resolves to the number of rows it changed. */
  run(query: string, ...args: unknown[]): Promise<number>
}

export const first = async <T>(sql: Sql, query: string, ...args: unknown[]): Promise<T | undefined> => (await sql.all<T>(query, ...args))[0]

export interface Cached<T> {
  value: T
  at: number
}

export interface Cache {
  get<T>(key: string): Promise<Cached<T> | null>
  put(key: string, value: unknown, at?: number): Promise<void>
  keys(prefix: string): Promise<string[]>
}

export function sqlCache(sql: Sql): Cache {
  return {
    async get<T>(key: string) {
      const row = await first<{ value: string; at: number }>(sql, 'SELECT value, at FROM cache WHERE key = ?', key)
      return row ? { value: JSON.parse(row.value) as T, at: row.at } : null
    },
    async put(key, value, at = Date.now()) {
      await sql.run(
        'INSERT INTO cache (key, value, at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, at = excluded.at',
        key,
        JSON.stringify(value),
        at,
      )
    },
    async keys(prefix) {
      const rows = await sql.all<{ key: string }>("SELECT key FROM cache WHERE key LIKE ? ESCAPE '\\'", `${prefix.replace(/[\\%_]/g, '\\$&')}%`)
      return rows.map((r) => r.key)
    },
  }
}
