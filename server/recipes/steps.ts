// NYT instructions -> phases of short steps with timers. Each HowToStep becomes one Phase.
import type { Phase, Step } from '../../shared/domain.ts'
import { parseNumber, plainText } from './ingredient.ts'

// Words whose trailing period does not end a sentence.
const ABBREVIATIONS = new Set([
  'approx', 'e.g', 'i.e', 'oz', 'lb', 'lbs', 'tsp', 'tbsp', 'tbs', 'st', 'dr', 'mr', 'mrs', 'ms', 'vs', 'no', 'min',
  'hr', 'hrs', 'deg', 'fl', 'pt', 'qt', 'cf', 'ca', 'etc.)', 'f', 'c', 'mt',
])

export function splitSentences(text: string): string[] {
  const out: string[] = []
  let start = 0
  // A sentence ends at . ! or ? (optionally closed by a quote or paren) followed by space and a capital or digit.
  const re = /[.!?]["”’)]?\s+(?=["“(]?[A-Z0-9])/g
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const before = text.slice(start, m.index)
    const lastWord = /([A-Za-z.]+)$/.exec(before)?.[1]?.toLowerCase() ?? ''
    if (m[0][0] === '.' && (ABBREVIATIONS.has(lastWord) || /^[a-z]$/.test(lastWord))) continue
    out.push(text.slice(start, m.index + m[0].trimEnd().length).trim())
    start = m.index + m[0].length
  }
  const tail = text.slice(start).trim()
  if (tail) out.push(tail)
  return out.filter((s) => /[A-Za-z]/.test(s))
}

const NUM = String.raw`\d+\s+\d+/\d+|\d+/\d+|\d*\.\d+|\d+`
const DURATION = new RegExp(
  String.raw`\b(${NUM})(?:\s*(?:-|to|or)\s*(${NUM}))?\s*(minutes?|mins?|hours?|hrs?)\b(?:\s*(?:and\s+)?(${NUM})\s*(?:minutes?|mins?))?`,
  'i',
)

// "about 5 to 6 minutes" -> 5..6; "1 to 1½ hours" -> 60..90; "1 hour 15 minutes" -> 75. First duration wins.
export function extractTimer(sentence: string): Step['timer'] {
  const m = DURATION.exec(plainText(sentence))
  if (!m) return null
  const scale = /^h/i.test(m[3]!) ? 60 : 1
  const extra = m[4] ? parseNumber(m[4]) : 0
  const lo = parseNumber(m[1]!) * scale + extra
  const hi = m[2] ? parseNumber(m[2]) * scale + extra : lo
  if (!(lo > 0)) return null
  return { minMinutes: Math.round(lo), maxMinutes: Math.round(Math.max(lo, hi)) }
}

export function toStep(sentence: string): Step {
  // An aside wrapped in parentheses reads as a plain step; the verb drops trailing commas ("Meanwhile,").
  const plain = sentence.trim().replace(/^\((.*)\)$/, '$1').replace(/^\(([^)]*)$/, '$1')
  const m = /^(\S+?)[,:;.]?(?:\s+|$)([\s\S]*)$/.exec(plain)!
  return { verb: m[1]!, text: m[2]!, timer: extractTimer(sentence) }
}

// Phase titles, first matching rule wins. `withMain` appends the main ingredient the step handles ("Sear chicken").
const TITLE_RULES: { re: RegExp; title: string; withMain?: boolean }[] = [
  { re: /\b(?:make|prepare|whisk|blend|mix|stir together|combine|puree|purée)\b[^.]*\b(?:sauce|glaze)\b/i, title: 'Make the sauce' },
  { re: /\b(?:dressing|vinaigrette)\b/i, title: 'Make the dressing' },
  { re: /\bmarinate|\bmarinade\b/i, title: 'Marinate' },
  { re: /\b(?:sear|brown)\b/i, title: 'Sear', withMain: true },
  { re: /\broast\b|\binto the oven\b|\bto the oven\b|\bbake\b|\bbroil/i, title: 'Roast', withMain: true },
  { re: /\bgrill\b/i, title: 'Grill', withMain: true },
  { re: /\b(?:simmer|braise|stew)\b/i, title: 'Simmer', withMain: true },
  { re: /\b(?:stir-fry|stir-fried|wok|fry|sauté|saute|(?<!\bready to )cook)\b/i, title: 'Cook', withMain: true },
  { re: /\b(?:assemble|layer|fill|top with|divide|spoon|arrange|toss)\b/i, title: 'Assemble' },
  { re: /\b(?:serve|garnish)\b/i, title: 'Serve' },
]
const MAINS = [
  'chicken', 'turkey', 'beef', 'steak', 'pork', 'lamb', 'sausage', 'meatballs', 'salmon', 'shrimp', 'fish', 'cod',
  'tuna', 'scallops', 'mussels', 'tofu', 'tempeh', 'eggs', 'pasta', 'noodles', 'rice', 'quinoa', 'beans', 'lentils',
  'chickpeas', 'potatoes', 'vegetables', 'cauliflower', 'broccoli', 'squash', 'eggplant', 'mushrooms', 'sauce',
]
const GRAINS = ['quinoa', 'rice', 'pasta', 'noodles', 'farro', 'couscous', 'lentils', 'potatoes']

function mainIn(text: string, words: string[]): string | null {
  let best: { word: string; at: number } | null = null
  for (const w of words) {
    const at = text.search(new RegExp(String.raw`\b${w}\b`, 'i'))
    if (at >= 0 && (!best || at < best.at)) best = { word: w, at }
  }
  return best?.word ?? null
}

export function phaseTitle(text: string, index: number, count: number): string {
  const firstSentence = splitSentences(text)[0] ?? text
  // The opening step and pure knife work are prep, with the grain started in it when there is one.
  const knife = /^(?:\S+\s+)?(?:(?:finely|thinly|coarsely|roughly)\s+)?(?:rinse|chop|slice|dice|mince|peel|trim|pat|cut|halve|grate|combine|season|heat the oven|preheat)/i
  const cooks = TITLE_RULES.slice(0, 8).some((r) => r.re.test(text))
  // An opening step that also does 10 minutes or more of the cooking is named for the cooking.
  const heat = TITLE_RULES.slice(3, 8)
  const longCook = heat.some((r) => r.re.test(text)) && splitSentences(text).some((x) => (extractTimer(x)?.maxMinutes ?? 0) >= 10)
  const opener = index === 0 && ((!longCook && (knife.test(firstSentence) || !cooks)) || (/\b(?:boil|simmer)\b/i.test(text) && mainIn(text, GRAINS)))
  if (opener || (knife.test(firstSentence) && !cooks)) {
    const cooked = /\b(?:boil|simmer|cook)\b/i.test(text) ? mainIn(text, GRAINS) : null
    return cooked ? `Prep & ${cooked}` : 'Prep'
  }
  if (index > 0 && index === count - 1 && /\b(?:serve|garnish)\b/i.test(text)) return 'Serve'
  // "Add the quinoa to the bowl of dressing" puts the salad together; it doesn't make the dressing.
  if (index === 0 && longCook) {
    const rule = heat.find((r) => r.re.test(text))!
    const main = mainIn(text, MAINS)
    return main && main !== 'sauce' ? `${rule.title} ${main}` : rule.title
  }
  const intoDressing = /\b(?:to|into|with|in|over) the (?:bowl of )?dressing\b/i.test(text) && !/\b(?:whisk|stir together|shake|blend|make|combine (?:the|all))\b/i.test(firstSentence)
  for (const rule of TITLE_RULES) {
    if (!rule.re.test(text) || (intoDressing && rule.title === 'Make the dressing')) continue
    const main = rule.withMain ? mainIn(text, MAINS) : null
    return main && main !== 'sauce' ? `${rule.title} ${main}` : rule.title
  }
  if (index === count - 1) return 'Finish'
  // Setting out a breading station or coating tofu on a plate: bowls and plates, no heat.
  const atTheCounter = /\b(?:bowls?|plates?|dish)\b/i.test(text) && !/\b(?:heat|preheat|fryer|oven|skillet|pan|pot|wok|boil|simmer|broth|stock|grill|cook(?:ed|ing)?|serv(?:e|ing))\b/i.test(text.replace(/\bready to cook\b/gi, ''))
  return atTheCounter ? 'Prep' : 'Cook'
}

const STEP_FLOOR_MINUTES = 1

export function toPhases(instructions: string[]): Phase[] {
  const texts = instructions.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return texts.map((text, i) => {
    const steps = splitSentences(text).map(toStep)
    const minutes = steps.reduce((sum, s) => sum + Math.max(s.timer?.maxMinutes ?? 0, STEP_FLOOR_MINUTES), 0)
    return { title: phaseTitle(text, i, texts.length), minutes, steps }
  })
}
