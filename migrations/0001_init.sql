-- Applied to D1 by `wrangler d1 migrations apply`, and on open by the Node server (server/sqlite.ts).
CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, created_at INTEGER);
CREATE TABLE IF NOT EXISTS docs (
  account_id TEXT, key TEXT, value TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER,
  PRIMARY KEY (account_id, key)
);
CREATE TABLE IF NOT EXISTS household (id INTEGER PRIMARY KEY CHECK (id = 1), account_id TEXT NOT NULL, token TEXT NOT NULL);
-- Store lookups and live prices, as JSON per key (stores:<zip>, kroger-location:<storeId>, kroger-prices:<locationId>).
CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL);
