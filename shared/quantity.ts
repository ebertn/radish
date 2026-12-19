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

// Pounds read like a butcher's scale: eighths, not "1.13 lb".
const EIGHTHS = ALL_FRACTIONS.filter(([v]) => v * 8 === Math.round(v * 8))

// Units shown as decimals, with how many decimals to keep.
const DECIMAL_UNITS: Record<string, number> = { 'fl oz': 1, g: 0, ml: 0, kg: 2, l: 2 }
const INVARIANT_UNITS = new Set(['tsp', 'tbsp', 'oz', 'fl oz', 'lb', 'g', 'kg', 'ml', 'l', ''])
const IRREGULAR_PLURALS: Record<string, string> = { leaf: 'leaves', loaf: 'loaves', half: 'halves' }
// Nouns that name one countable thing. NYT writes "1 lemon"; doubled, that must read "2 lemons".
// A list rather than a rule: last words like "adobo", "árbol", or "anise" must stay as written.
const COUNT_NOUNS = new Set(
  ('apple avocado baguette banana beet branch breast bulb bun cabbage carrot chicken chile chop clove crown cucumber ' +
    'cutlet egg eggplant fig fillet grapefruit head jalapeño jalapeno leaf leek lemon lime link mango nectarine onion ' +
    'orange parsnip peach pear ' +
    'pepper piece plum potato radish rib roll sausage scallion shallot shank sprig squash stalk steak stick tenderloin ' +
    'thigh tomato tortilla white wedge yolk').split(' '),
)
const NOUN_PLURALS: Record<string, string> = { leaf: 'leaves', mango: 'mangoes', potato: 'potatoes', tomato: 'tomatoes' }
// Nobody cracks half an egg or minces half a clove into a pan for four.
const WHOLE_ABOVE_ONE = /\b(?:eggs?|yolks?|whites?|cloves?)$/i

export function scaleAmount(amount: number | null, factor: number): number | null {
  return amount === null ? null : amount * factor
}

// The ingredient row as the recipe page shows it: amount text and a name that agrees with it.
export function formatIngredient(name: string, amount: number | null, unit: string): [amount: string, name: string] {
  const whole = amount !== null && amount > 1 && (unit === 'clove' || (unit === '' && WHOLE_ABOVE_ONE.test(name)))
  const shown = whole ? Math.round(amount) : amount
  return [formatAmount(shown, unit), countedName(name, shown, unit)]
}

export function formatAmount(amount: number | null, unit: string): string {
  if (amount === null || !(amount > 0)) return ''
  if (unit === 'cup') return formatCups(amount)
  if (unit === 'tbsp') return formatTbsp(amount)
  if (unit === 'tsp') return formatTsp(amount)
  // Under a pound reads in ounces ("3 oz", not "0.2 lb"); ounces round to quarters.
  // Ounces that would round up to 16 read "1 lb" instead.
  if (unit === 'lb' && amount * 16 < 15.875) return formatAmount(amount * 16, 'oz')
  if (unit === 'oz') return amount < 16 ? `${vulgar(amount, QUARTERS)[0]} oz` : `${Math.round(amount)} oz`
  if (unit === 'lb') return `${vulgar(amount, EIGHTHS)[0]} lb`
  const decimals = DECIMAL_UNITS[unit]
  if (decimals !== undefined) return `${formatDecimal(amount, decimals)} ${unit}`
  const [text, value] = vulgar(amount, QUARTERS)
  return unit ? `${text} ${pluralize(unit, value)}` : text
}

// "Lemons" at ¼ reads "Lemon" and "Lemon" at 2 reads "Lemons": a counted ingredient's name agrees with its amount.
// Only the last word changes.
export function countedName(name: string, amount: number | null, unit: string): string {
  if (unit !== '' || amount === null) return name
  // In "Sage leaves plus 1 sprig" or "Grinds black pepper" the count belongs to another word: leave those be.
  if (vulgar(amount, QUARTERS)[1] > 1)
    return /\d|[^s]s\b.*\s/i.test(name) ? name : name.replace(/(\w+)$/, (w) => {
      const lower = w.toLowerCase()
      if (!COUNT_NOUNS.has(lower)) return w
      const plural = NOUN_PLURALS[lower] ?? (/(ch|sh)$/.test(lower) ? `${w}es` : `${w}s`)
      return w[0] + plural.slice(1)
    })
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
  // Within 5% of a cup measure is that measure: nobody adds ⅓ tsp to a cup of stock.
  const whole = Math.floor(cups)
  const near = [whole + 0, ...CUP_FRACTIONS.map((f) => whole + f)].reduce((a, b) => (Math.abs(b - cups) < Math.abs(a - cups) ? b : a))
  if (Math.abs(near - cups) / cups < 0.05) return cupText(near)
  // Otherwise half-tablespoon precision, split into quarter cups plus tablespoons.
  // Under ⅓ cup, "4½ tbsp" reads simpler than "¼ cup plus ½ tbsp".
  const tbsp = Math.round(cups * 32) / 2
  if (tbsp < 16 / 3) return `${halfTbsp(tbsp)} tbsp`
  const quarters = Math.floor(tbsp / 4)
  const rest = tbsp - quarters * 4
  return rest > 0 ? `${cupText(quarters / 4)} plus ${halfTbsp(rest)} tbsp` : cupText(quarters / 4)
}

function halfTbsp(tbsp: number): string {
  return `${Math.floor(tbsp) || ''}${tbsp % 1 ? '½' : ''}`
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

// How much of a package is left, in words: "about a quarter left".
export function fractionWords(fraction: number): string {
  if (fraction >= 0.88) return 'about a full one'
  if (fraction >= 0.7) return 'about three quarters left'
  if (fraction >= 0.58) return 'about two thirds left'
  if (fraction >= 0.42) return 'about half left'
  if (fraction >= 0.3) return 'about a third left'
  if (fraction >= 0.18) return 'about a quarter left'
  return 'a little left'
}
