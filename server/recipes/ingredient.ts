// Parses one NYT ingredient line ("1 (15-ounce) can chickpeas, rinsed") into amount, unit, name and prep.
// Amounts here are for the whole recipe; normalize.ts divides by servings.

export interface ParsedLine {
  amount: number | null // null = unquantified ("Kosher salt and black pepper")
  unit: string // canonical display unit from UNITS ("cup", "tbsp", "oz", "clove", ...) or "" for bare counts
  name: string
  prep: string
}

export type Dimension = 'volume' | 'weight' | 'count'

interface UnitDef {
  unit: string // canonical unit the amount is expressed in after parsing
  factor: number // multiply the written number by this to get `unit` ("1 quart" -> 4 cup)
  spellings: string[]
}

// Base size of each canonical unit: ml for volume, g for weight, 1 for counted things.
export const UNIT_SIZE: Record<string, { dim: Dimension; base: number }> = {
  cup: { dim: 'volume', base: 236.588 },
  tbsp: { dim: 'volume', base: 14.787 },
  tsp: { dim: 'volume', base: 4.929 },
  'fl oz': { dim: 'volume', base: 29.574 },
  ml: { dim: 'volume', base: 1 },
  l: { dim: 'volume', base: 1000 },
  pinch: { dim: 'volume', base: 0.31 },
  dash: { dim: 'volume', base: 0.62 },
  oz: { dim: 'weight', base: 28.3495 },
  lb: { dim: 'weight', base: 453.592 },
  g: { dim: 'weight', base: 1 },
  kg: { dim: 'weight', base: 1000 },
}

const COUNT_UNITS = [
  'clove', 'can', 'bunch', 'sprig', 'stalk', 'rib', 'head', 'slice', 'piece', 'package', 'jar', 'stick', 'handful',
  'ear', 'fillet', 'sheet', 'bottle', 'bag', 'box', 'container', 'carton', 'knob', 'link', 'strip', 'wedge', 'inch',
  'cube', 'block', 'leaf', 'thumb', 'scoop', 'loaf', 'pint-size', 'packet', 'envelope', 'round',
]
const plural = (u: string) => (u === 'leaf' ? ['leaves', 'leaf'] : u === 'loaf' ? ['loaves', 'loaf'] : [`${u}es`, `${u}s`, u])

const UNIT_DEFS: UnitDef[] = [
  { unit: 'cup', factor: 1, spellings: ['cups', 'cup'] },
  { unit: 'cup', factor: 4, spellings: ['quarts', 'quart', 'qts', 'qt'] },
  { unit: 'cup', factor: 2, spellings: ['pints', 'pint', 'pts', 'pt'] },
  { unit: 'cup', factor: 16, spellings: ['gallons', 'gallon'] },
  { unit: 'tbsp', factor: 1, spellings: ['tablespoons', 'tablespoon', 'tbsps', 'tbsp', 'tbs', 'tbl'] },
  { unit: 'tsp', factor: 1, spellings: ['teaspoons', 'teaspoon', 'tsps', 'tsp'] },
  { unit: 'fl oz', factor: 1, spellings: ['fluid ounces', 'fluid ounce', 'fl. oz.', 'fl oz'] },
  { unit: 'ml', factor: 1, spellings: ['milliliters', 'millilitres', 'milliliter', 'millilitre', 'ml'] },
  { unit: 'l', factor: 1, spellings: ['liters', 'litres', 'liter', 'litre', 'l'] },
  { unit: 'pinch', factor: 1, spellings: ['pinches', 'pinch'] },
  { unit: 'dash', factor: 1, spellings: ['dashes', 'dash'] },
  { unit: 'oz', factor: 1, spellings: ['ounces', 'ounce', 'oz'] },
  { unit: 'lb', factor: 1, spellings: ['pounds', 'pound', 'lbs', 'lb'] },
  { unit: 'g', factor: 1, spellings: ['grams', 'gram', 'g'] },
  { unit: 'kg', factor: 1, spellings: ['kilograms', 'kilogram', 'kilos', 'kg'] },
  ...COUNT_UNITS.map((u) => ({ unit: u, factor: 1, spellings: plural(u) })),
]

export function unitInfo(unit: string): { dim: Dimension; base: number } {
  return UNIT_SIZE[unit] ?? { dim: 'count', base: 1 }
}

const SPELLING = new Map<string, UnitDef>()
for (const d of UNIT_DEFS) for (const s of d.spellings) SPELLING.set(s, d)
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const UNIT_ALT = [...SPELLING.keys()].sort((a, b) => b.length - a.length).map(esc).join('|')
const NUM = String.raw`\d+\s+\d+/\d+|\d+/\d+|\d*\.\d+|\d+`

const QTY_RE = new RegExp(String.raw`^(${NUM})(?:\s*(?:-|to|or)\s*(${NUM}))?\s*`)
const UNIT_RE = new RegExp(String.raw`^(${UNIT_ALT})(?=[\s.,;)/]|$)\.?\s*(?:of\s+)?`, 'i')
const SIZE_UNITS = 'fluid ounces?|fl\\.? oz\\.?|ounces?|oz|pounds?|lbs?|grams?|g|kilograms?|kg|milliliters?|ml|liters?|l|quarts?|pints?'
// "(15-ounce)", "15-ounce", "(about 1 pound)", "(14½ ounces)"
const SIZE_RE = new RegExp(
  String.raw`^\(?\s*(?:about\s+)?(${NUM})(?:\s*(?:-|to)\s*(${NUM}))?[\s-]*(${SIZE_UNITS})\.?(?=[\s,)])\)?\s*`,
  'i',
)
const CONTAINER_RE = /^(?:cans?|jars?|packages?|pkgs?\.?|bags?|box(?:es)?|containers?|cartons?|bottles?|tubs?|blocks?|pieces?|fillets?|steaks?|tins?|packets?|loaf|loaves)\b\s*(?:of\s+)?/i
const SIZE_WORDS_RE = /^(?:(?:extra-large|extra large|large|medium|small|big|heaping|heaped|scant|generous|level|whole|jumbo|good|fat|thin|thick|packed|lightly|loosely|firmly|tightly|well)\s+)+/i
// "4 cups/4 ounces": the same amount in a second unit, dropped.
const ALT_UNIT_RE = new RegExp(String.raw`^/\s*(?:${NUM})\s*(?:${UNIT_ALT})\.?\s*`, 'i')
const PLUS_RE = new RegExp(String.raw`^,?\s*plus\s+(${NUM})\s*(${UNIT_ALT})\.?\s+(?:of\s+)?`, 'i')
const LEAD_RE = /^(?:about|approximately|roughly|around|up to|a generous|a scant|a heaping)\s+/i
const ARTICLE_RE = new RegExp(String.raw`^(?:a|an|one)\s+(?=(?:(?:large|small|big|good|generous)\s+)?(?:${UNIT_ALT})\b)`, 'i')
const OF_RE = /^((?:(?:finely|freshly|coarsely)\s+)?(?:grated\s+)?(?:zest and juice|juice and zest|juice|zest|grated zest))\s+(?:of|from)\s+(.*)$/i

// Descriptors that can open a name before a comma ("boneless, skinless chicken thighs").
const DESCRIPTORS = new Set([
  'boneless', 'skinless', 'bone-in', 'skin-on', 'peeled', 'deveined', 'large', 'small', 'medium', 'fresh', 'ripe',
  'firm', 'extra-firm', 'raw', 'cooked', 'shelled', 'unsalted', 'salted', 'dry', 'dried', 'hot', 'sweet', 'mild',
  'seedless', 'pitted', 'lean', 'thick-cut', 'thin', 'thick', 'whole', 'cold', 'warm', 'frozen', 'thawed', 'heavy',
  'toasted', 'roasted', 'salted', 'red', 'long', 'short', 'ribbed', 'plain', 'canned', 'organic', 'good-quality',
])
const PREP_LEAD_RE =
  /^(?:(?:very|thinly|finely|coarsely|roughly|freshly|lightly|well|loosely|firmly|packed|thickly)\s+)*(?:chopped|minced|diced|sliced|grated|shredded|crushed|crumbled|torn|julienned|cubed|halved|quartered|peeled|trimmed|toasted|beaten|softened|melted|packed|rinsed|drained|picked|smashed|squeezed|cut|zested|juiced|mashed|pureed|puréed|sifted|deveined|seeded|cored|stemmed|pitted)\b(?:\s*(?:and|or|,)?\s*(?:(?:very|thinly|finely|coarsely|roughly|lightly)\s+)?(?:chopped|minced|diced|sliced|grated|shredded|crushed|crumbled|torn|cubed|peeled|deveined|trimmed|seeded|cored|stemmed|pitted|halved|quartered|drained|rinsed|smashed))*\s+/i
const PREP_TAIL_RE =
  /\s+(?:to taste|for serving|for garnish|for frying|for greasing|for drizzling|for the pan|as needed|if needed|optional|plus more\b.*|or more\b.*|or to taste.*)$/i

export function parseNumber(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .reduce((sum, part) => {
      const [n, d] = part.split('/')
      return sum + (d ? Number(n) / Number(d) : Number(n))
    }, 0)
}

const FRACTIONS: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5',
  '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
}

// Unicode fractions become " n/d" ("1½" -> "1 1/2"); dashes and spaces are made plain.
export function plainText(s: string): string {
  return s
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (f) => ` ${FRACTIONS[f]}`)
    .replace(/⁄/g, '/')
    .replace(/[\u2012-\u2015\u2212]/g, '-')
    .replace(/[\u00a0\u2009\u202f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function readQty(s: string): { value: number; rest: string } | null {
  const m = QTY_RE.exec(s)
  if (!m) return null
  const lo = parseNumber(m[1]!)
  const value = m[2] ? (lo + parseNumber(m[2])) / 2 : lo
  return { value, rest: s.slice(m[0].length) }
}

export function parseIngredientLine(raw: string): ParsedLine {
  let s = plainText(raw)
  const of = OF_RE.exec(s)
  if (of) {
    const inner = parseIngredientLine(of[2]!)
    return { ...inner, prep: [of[1]!.toLowerCase(), inner.prep].filter(Boolean).join(', ') }
  }
  // "Handful basil leaves" is one handful. A bare "Pinch" stays to taste: a fraction of a pinch means nothing.
  s = s.replace(LEAD_RE, '').replace(ARTICLE_RE, '1 ').replace(/^(?=handful\s)/i, '1 ')
  const q = readQty(s)
  if (!q) return { amount: null, unit: '', ...splitName(s) }
  let amount = q.value
  let unit = ''
  let rest = q.rest
  const notes: string[] = []

  const size = SIZE_RE.exec(rest)
  if (size) {
    // "1 (15-ounce) can": the package size times the count, then drop the container word.
    const lo = parseNumber(size[1]!)
    const def = SPELLING.get(size[3]!.toLowerCase().replace(/\.$/, '').replace('fl. oz', 'fl oz'))!
    // "1 (14 to 16-ounce) block" is one block of whatever size the store has, so count the smallest.
    amount *= lo * def.factor
    unit = def.unit
    rest = rest.slice(size[0].length).replace(CONTAINER_RE, '')
  } else {
    const paren = /^\(([^)]*)\)\s*/.exec(rest) // "1 (2-inch) piece ginger"
    if (paren) {
      notes.push(paren[1]!)
      rest = rest.slice(paren[0].length)
    }
    const sized = SIZE_WORDS_RE.exec(rest)?.[0] ?? ''
    const u = UNIT_RE.exec(rest.slice(sized.length))
    if (u) {
      const def = SPELLING.get(u[1]!.toLowerCase())!
      amount *= def.factor
      unit = def.unit
      rest = rest.slice(sized.length + u[0].length).replace(ALT_UNIT_RE, '')
    }
  }

  const plus = PLUS_RE.exec(rest)
  if (plus && unit) {
    const def = SPELLING.get(plus[2]!.toLowerCase())!
    const a = unitInfo(unit)
    const b = unitInfo(def.unit)
    if (a.dim === b.dim && a.dim !== 'count') amount += (parseNumber(plus[1]!) * def.factor * b.base) / a.base
    rest = rest.slice(plus[0].length)
  }

  const split = splitName(rest)
  return { amount, unit, name: split.name, prep: [...notes, split.prep].filter(Boolean).join(', ') }
}

// Name is the first comma segment (merged with the next while it is only descriptors); the rest is prep.
function splitName(text: string): { name: string; prep: string } {
  const prep: string[] = []
  let s = text.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    prep.push(inner.trim())
    return ''
  })
  s = s.replace(/^of\s+/i, '').replace(/\s+/g, ' ').trim()
  const segments = s.split(/\s*[,;]\s*/)
  let name = segments.shift() ?? ''
  // "fresh or frozen, unthawed corn kernels": a lead of descriptors joined by and/or is still only descriptors.
  while (segments.length && name.toLowerCase().split(/\s+/).every((w) => DESCRIPTORS.has(w) || w === 'or' || w === 'and')) {
    name = `${name}, ${segments.shift()}`
  }
  const tail = PREP_TAIL_RE.exec(name)
  if (tail) {
    prep.unshift(tail[0].trim())
    name = name.slice(0, tail.index)
  }
  const lead = PREP_LEAD_RE.exec(name)
  // "Crushed red pepper" is a jar of flakes, not a red bell pepper someone crushed.
  if (lead && lead[0].length < name.length && !/^crushed red peppers?\b/i.test(name)) {
    prep.unshift(lead[0].trim())
    name = name.slice(lead[0].length)
  }
  prep.push(...segments)
  return { name: name.replace(/[.\s]+$/, '').trim(), prep: prep.filter(Boolean).join(', ') }
}

// "4 to 6 servings" -> 5; "8 burgers" -> 8; "4 cups" or missing -> 4.
export function parseServings(recipeYield: unknown): number {
  const parts = (Array.isArray(recipeYield) ? recipeYield : [recipeYield]).map((y) => plainText(String(y ?? '')))
  const re = new RegExp(
    String.raw`(${NUM})(?:\s*(?:to|-|or)\s*(${NUM}))?\s+(?:[a-z-]+\s+)?(?:servings?|people|portions?|burgers?|hamburgers?|sandwich(?:es)?|patties|generously|bowls?)\b`,
    'i',
  )
  for (const p of parts) {
    const m = re.exec(p) ?? (/^\s*\d+\s*$/.test(p) ? [p, p] : null)
    if (!m) continue
    const lo = parseNumber(m[1]!)
    const n = Math.round(m[2] ? (lo + parseNumber(m[2])) / 2 : lo)
    if (n >= 1) return Math.min(n, 16)
  }
  return 4
}
