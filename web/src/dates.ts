import type { IsoDate, Weekday } from '../../shared/domain'

const DAY = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
export const WEEKS_SHOWN = 7

function parse(iso: IsoDate): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y!, m! - 1, d!)
}

function format(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10)
}

// `?today=2026-10-25` (or VITE_TODAY) pins the clock, so screenshots can match the mockups.
function pinnedToday(): string | null {
  const fromUrl = new URLSearchParams(location.search).get('today')
  const pinned = fromUrl ?? import.meta.env?.VITE_TODAY ?? null
  return pinned && /^\d{4}-\d{2}-\d{2}$/.test(pinned) ? pinned : null
}

const TODAY: IsoDate = pinnedToday() ?? (() => {
  const now = new Date()
  return format(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
})()

export const todayIso = (): IsoDate => TODAY

export function addDays(iso: IsoDate, days: number): IsoDate {
  return format(parse(iso) + days * DAY)
}

export function weekdayOf(iso: IsoDate): Weekday {
  return ((new Date(parse(iso)).getUTCDay() + 6) % 7) as Weekday
}

export function mondayOf(iso: IsoDate): IsoDate {
  return addDays(iso, -weekdayOf(iso))
}

export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((parse(b) - parse(a)) / DAY)
}

export function weekStarts(): IsoDate[] {
  const first = mondayOf(TODAY)
  return Array.from({ length: WEEKS_SHOWN }, (_, i) => addDays(first, i * 7))
}

export function monthDay(iso: IsoDate): string {
  const d = new Date(parse(iso))
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

// "Oct 26–Nov 1", "Nov 2–8"
export function rangeLabel(weekStart: IsoDate): string {
  const a = new Date(parse(weekStart))
  const b = new Date(parse(addDays(weekStart, 6)))
  const left = `${MONTHS[a.getUTCMonth()]} ${a.getUTCDate()}`
  const right = a.getUTCMonth() === b.getUTCMonth() ? `${b.getUTCDate()}` : `${MONTHS[b.getUTCMonth()]} ${b.getUTCDate()}`
  return `${left}–${right}`
}

export function weekName(weekStart: IsoDate): string {
  const offset = daysBetween(mondayOf(TODAY), weekStart) / 7
  if (offset === 0) return 'This week'
  if (offset === 1) return 'Next week'
  if (offset === -1) return 'Last week'
  return rangeLabel(weekStart)
}

// The week a fresh session opens on: this week, unless it's the weekend and the week is all but over.
export function defaultWeekIndex(): number {
  return weekdayOf(TODAY) >= 5 ? 1 : 0
}
