// Account state is stored as one JSON doc per key, shared by the client (web/src/sync.ts) and the
// API (server/accounts.ts). Per-week data gets one doc per week, so two devices editing different
// weeks never conflict.

/** Fields stored whole, one doc each. */
export const WHOLE_FIELDS = ['settings', 'theme', 'weekStartsOn', 'appIcon', 'owned', 'thumbs', 'cooked', 'favorites', 'blocked', 'courseFixes', 'freezer', 'recipeServings', 'creatorCode'] as const
/** Fields keyed by week start (IsoDate), one doc per week: `plans:2026-10-26`. */
export const WEEK_FIELDS = ['plans', 'removedDays', 'excluded', 'checked'] as const

export type WholeField = (typeof WHOLE_FIELDS)[number]
export type WeekField = (typeof WEEK_FIELDS)[number]
export type DocRef = { field: WholeField; week?: undefined } | { field: WeekField; week: string }

export function docKey(ref: DocRef): string {
  return ref.week === undefined ? ref.field : `${ref.field}:${ref.week}`
}

export function parseDocKey(key: string): DocRef | null {
  if ((WHOLE_FIELDS as readonly string[]).includes(key)) return { field: key as WholeField }
  const m = /^(\w+):(\d{4}-\d{2}-\d{2})$/.exec(key)
  if (m && (WEEK_FIELDS as readonly string[]).includes(m[1]!)) return { field: m[1] as WeekField, week: m[2]! }
  return null
}

/** Splits the persisted app data into docs by key. */
export function docsOf(data: Record<WholeField | WeekField, unknown>): Record<string, unknown> {
  const docs: Record<string, unknown> = {}
  for (const field of WHOLE_FIELDS) if (data[field] !== undefined) docs[docKey({ field })] = data[field]
  for (const field of WEEK_FIELDS) {
    for (const [week, value] of Object.entries((data[field] ?? {}) as Record<string, unknown>)) {
      if (value !== undefined) docs[docKey({ field, week })] = value
    }
  }
  return docs
}
