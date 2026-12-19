import type { Cents } from '../../shared/domain'

export const money = (cents: Cents): string => `$${(cents / 100).toFixed(2)}`

export const wholeMoney = (cents: Cents): string => `$${Math.round(cents / 100)}`

export function minutes(total: number): string {
  if (total < 60) return `${total}m`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m ? `${h}h ${m}m` : `${h}h`
}

const SMALL = new Set(['a', 'an', 'and', 'or', 'of', 'the', 'with', 'in', 'to', 'for'])

// "chicken breasts, boneless" -> "Chicken Breasts, Boneless"
export function titleCase(text: string): string {
  return text
    .split(' ')
    .map((word, i) => (i > 0 && SMALL.has(word.toLowerCase()) ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ')
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
