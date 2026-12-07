// Kitchen amounts for display. Dependency-free: the UI imports this.
// Units are the parser's canonical singular forms: "cup", "tbsp", "tsp", "oz", "fl oz", "lb",
// "g", "kg", "ml", "l", "clove", "can", "bunch", "inch", ... and "" for bare counts.

type Fraction = readonly [value: number, glyph: string]

const ALL_FRACTIONS: Fraction[] = [
  [0, ''],
  [1 / 8, '⅛'],
  [1 / 6, '⅙'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [3 / 8, '⅜'],
  [1 / 2, '½'],
  [5 / 8, '⅝'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [7 / 8, '⅞'],
  [1, ''],
]
// Fractions you can measure with a standard spoon set.
const SPOON_FRACTIONS: Fraction[] = [
  [0, ''],
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [1, ''],
]
// Things you count or weigh by eye: a quarter of a lemon, not a sixth of a garlic clove.
const QUARTERS: Fraction[] = [
  [0, ''],
  [1 / 4, '¼'],
  [1 / 2, '½'],
  [3 / 4, '¾'],
  [1, ''],
]
// Fractions you can measure with a standard cup set.
const CUP_FRACTIONS = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1]

// Units shown as decimals, with how many decimals to keep.
const DECIMAL_UNITS: Record<string, number> = { 'fl oz': 1, g: 0, ml: 0, lb: 2, kg: 2, l: 2 }
const INVARIANT_UNITS = new Set(['tsp', 'tbsp', 'oz', 'fl oz', 'lb', 'g', 'kg', 'ml', 'l', ''])
const IRREGULAR_PLURALS: Record<string, string> = { leaf: 'leaves', loaf: 'loaves', half: 'halves' }

export function scaleAmount(amount: number | null, factor: number): number | null {
  return amount === null ? null : amount * factor
}

export function formatAmount(amount: number | null, unit: string): string {
  if (amount === null || !(amount > 0)) return ''
  if (unit === 'cup') return formatCups(amount)
  if (unit === 'tbsp') return formatTbsp(amount)
  if (unit === 'tsp') return formatTsp(amount)
  // Under a pound reads in ounces ("3 oz", not "0.2 lb"); ounces round to quarters.
  if (unit === 'lb' && amount < 1) return formatAmount(amount * 16, 'oz')
  if (unit === 'oz') return amount < 16 ? `${vulgar(amount, QUARTERS)[0]} oz` : `${Math.round(amount)} oz`
  const decimals = DECIMAL_UNITS[unit]
  if (decimals !== undefined) return `${formatDecimal(amount, decimals)} ${unit}`
  const [text, value] = vulgar(amount, QUARTERS)
  return unit ? `${text} ${pluralize(unit, value)}` : text
}

// "Lemons" at ¼ reads "Lemon": a counted ingredient's name agrees with its amount. Only the last word changes.
export function countedName(name: string, amount: number | null, unit: string): string {
  if (unit !== '' || amount === null || vulgar(amount, QUARTERS)[1] > 1) return name
  return name.replace(/(\w+)$/, (w) =>
    /(?:ss|us|is)$/i.test(w) || w.length <= 3 ? w : w.replace(/(le|lo)aves$/i, '$1af').replace(/ies$/i, 'y').replace(/(?<=[^aeiou]o|ch|sh|x)es$/i, '').replace(/s$/i, ''),
  )
}

export function pluralize(unit: string, value: number): string {
  if (value <= 1 || INVARIANT_UNITS.has(unit)) return unit
  const irregular = IRREGULAR_PLURALS[unit]
  if (irregular) return irregular
  return /(ch|sh|s|x)$/.test(unit) ? `${unit}es` : `${unit}s`
}

function formatDecimal(amount: number, decimals: number): string {
  const places = amount < 10 ? Math.max(decimals, 1) : decimals
  const factor = 10 ** places
  const rounded = Math.max(Math.round(amount * factor) / factor, 1 / factor)
  return String(rounded)
}

function formatTsp(tsp: number): string {
  if (tsp >= 3 - 1e-6) return formatTbsp(tsp / 3)
  return `${vulgar(tsp, SPOON_FRACTIONS)[0]} tsp`
}

function formatTbsp(tbsp: number): string {
  if (tbsp >= 4 - 1e-6) return formatCups(tbsp / 16)
  const whole = Math.floor(tbsp + 0.04)
  const rest = tbsp - whole
  if (whole === 0) return Math.abs(rest - 0.5) < 0.04 ? '½ tbsp' : formatTsp(tbsp * 3)
  // A spoonful's worth under a tenth of the total isn't worth a second measure.
  if (rest < 0.04 || rest / tbsp < 0.1) return `${whole} tbsp`
  if (Math.abs(rest - 0.5) < 0.04) return `${whole}½ tbsp`
  return `${whole} tbsp plus ${formatTsp(rest * 3)}`
}

function formatCups(cups: number): string {
  if (cups < 0.25 - 0.01) return formatTbsp(cups * 16)
  const whole = Math.floor(cups)
  const rest = cups - whole
  const exact = CUP_FRACTIONS.find((f) => Math.abs(rest - f) < 0.01)
  if (exact !== undefined) return cupText(whole + exact)
  // Largest cup measure that leaves whole or half tablespoons, else the largest that fits.
  const fits = CUP_FRACTIONS.filter((f) => f <= rest).reverse()
  const halfTbsp = (f: number) => Math.abs((rest - f) * 32 - Math.round((rest - f) * 32)) < 0.1
  const below = fits.find(halfTbsp) ?? fits[0] ?? 0
  const cupPart = whole + below
  const tbsp = (rest - below) * 16
  return cupPart > 0 ? `${cupText(cupPart)} plus ${formatTbsp(tbsp)}` : formatTbsp(tbsp)
}

function cupText(cups: number): string {
  const [text, value] = vulgar(cups, ALL_FRACTIONS)
  return `${text} ${pluralize('cup', value)}`
}

// Nearest whole-plus-fraction, e.g. 2.25 -> "2¼". Never rounds a positive amount down to 0.
function vulgar(amount: number, fractions: Fraction[]): [text: string, value: number] {
  let whole = Math.floor(amount)
  const rest = amount - whole
  let best: Fraction = fractions[0]!
  for (const f of fractions) if (Math.abs(rest - f[0]) < Math.abs(rest - best[0])) best = f
  if (best[0] === 1) whole += 1
  let glyph = best[0] === 1 ? '' : best[1]
  let value = whole + (best[0] === 1 ? 0 : best[0])
  if (value === 0) {
    const smallest = fractions[1]!
    glyph = smallest[1]
    value = smallest[0]
  }
  return [`${whole > 0 ? whole : ''}${glyph}`, value]
}
