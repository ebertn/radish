import type { IsoDate, Weekday } from '../../../shared/domain'
import { addDays, DAY_NAMES, daysBetween, monthDay, todayIso } from '../dates'
import { plural } from '../format'

// When you shop for a week: on the chosen weekday on or before the first dinner, or, when it's
// left to us, the day before the first dinner.
export function shoppingDate(shoppingDay: Weekday | 'auto', nights: Weekday[], weekStart: IsoDate): IsoDate {
  const first = Math.min(...nights)
  if (shoppingDay === 'auto') return addDays(weekStart, first - 1)
  return addDays(weekStart, shoppingDay <= first ? shoppingDay : shoppingDay - 7)
}

export function relativeDay(date: IsoDate): string {
  const diff = daysBetween(todayIso(), date)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const weekday = DAY_NAMES[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7]!
  return diff > 1 && diff < 7 ? weekday : `${weekday.slice(0, 3)}, ${monthDay(date)}`
}

export function shoppingDayText(shoppingDay: Weekday | 'auto', nights: Weekday[], weekStart: IsoDate) {
  const planned = shoppingDate(shoppingDay, nights, weekStart)
  const before = daysBetween(planned, addDays(weekStart, Math.min(...nights)))
  // Missed the shopping day but the week is still running: the list is for today.
  const today = todayIso()
  const date = planned < today && addDays(weekStart, 6) >= today ? today : planned
  const lead = before === 0 ? 'the day of your first dinner' : `${plural(before, 'day')} before your first dinner`
  return {
    date,
    day: relativeDay(date),
    caption: shoppingDay === 'auto' ? `Picked for you · ${lead}` : `Every ${DAY_NAMES[shoppingDay]} · ${lead}`,
  }
}
