// The freezer reminder: at 8 pm on the night of a week's last dinner, in the phone's own time zone, the
// leftovers that keep in the freezer. Run by the Worker's cron every minute; each device gets one per week.
import type { IsoDate, WeekPlan } from '../shared/domain.ts'
import { fractionWords } from '../shared/quantity.ts'
import { first, type Sql } from './db.ts'
import { type DeviceSub, type Notice, type PushSubs, sendPush, type Vapid } from './push.ts'

export const REMINDER_HOUR = 20

const DAY = 86_400_000

const isoOf = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10)
const msOf = (iso: IsoDate) => Date.parse(`${iso}T00:00:00Z`)
export const mondayOf = (iso: IsoDate): IsoDate => isoOf(msOf(iso) - ((new Date(msOf(iso)).getUTCDay() + 6) % 7) * DAY)

/** The date and hour on the wall clock in `tz`. Throws on a zone the runtime doesn't know. */
export function localTime(tz: string, now: number): { date: IsoDate; hour: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) }
}

/** What to freeze from this week, or null when nothing it leaves over keeps in the freezer. */
export function freezerNotice(weekStart: IsoDate, plan: Pick<WeekPlan, 'leftovers'>): Notice | null {
  const items = plan.leftovers.filter((l) => l.keeping === 'freezer')
  if (!items.length) return null
  // "Chicken breasts, boneless skinless" reads as "Chicken breasts".
  const list = items.map((l) => `${l.name.split(',')[0]} (${fractionWords(l.fraction)})`).join(', ')
  return {
    title: 'Freeze what’s left',
    body: `After tonight’s dinner, bag these up with the air pressed out: ${list}.`,
    url: `/?tab=grocery&week=${weekStart}&segment=storing`,
  }
}

export async function weekPlan(sql: Sql, accountId: string, weekStart: IsoDate): Promise<WeekPlan | null> {
  const row = await first<{ value: string }>(sql, 'SELECT value FROM docs WHERE account_id = ? AND key = ?', accountId, `plans:${weekStart}`)
  return row ? (JSON.parse(row.value) as { plan: WeekPlan }).plan : null
}

type Send = (sub: DeviceSub, notice: Notice, vapid: Vapid) => Promise<'sent' | 'gone'>

/** Sends each device whose week's last dinner is tonight, from 8 pm on, its reminder. Returns how many went out. */
export async function sendFreezerReminders(sql: Sql, subs: PushSubs, vapid: Vapid, now: number, send: Send = sendPush): Promise<number> {
  let sent = 0
  for (const sub of await subs.all()) {
    try {
      const { date, hour } = localTime(sub.tz, now)
      const week = mondayOf(date)
      if (hour < REMINDER_HOUR || sub.lastWeek === week) continue
      const plan = await weekPlan(sql, sub.accountId, week)
      if (!plan?.dinners.length) continue
      // Dinners run Monday (day 0) to Sunday (day 6).
      if (isoOf(msOf(week) + Math.max(...plan.dinners.map((d) => d.day)) * DAY) !== date) continue
      const notice = freezerNotice(week, plan)
      if (notice && (await send(sub, notice, vapid)) === 'gone') {
        await subs.drop(sub.endpoint)
        continue
      }
      if (notice) sent++
      await subs.markSent(sub.endpoint, week)
    } catch (err) {
      console.error('freezer reminder', sub.endpoint.slice(0, 60), err)
    }
  }
  return sent
}
