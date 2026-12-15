import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog.ts'
import { parseIngredientLine, parseServings } from './ingredient.ts'
import { buildMatcher, NOTHING } from './match.ts'
import { normalizeLine } from './normalize.ts'
import { plateOf, PORTION } from '../../shared/plate.ts'
import { extractTimer, phaseTitle, splitSentences, toStep } from './steps.ts'

describe('parseIngredientLine', () => {
  it('multiplies a parenthetical package size by the count and drops the container', () => {
    expect(parseIngredientLine('1 (15-ounce) can chickpeas, rinsed and drained')).toEqual({
      amount: 15,
      unit: 'oz',
      name: 'chickpeas',
      prep: 'rinsed and drained',
    })
    expect(parseIngredientLine('4 6-ounce lamb steaks')).toMatchObject({ amount: 24, unit: 'oz', name: 'lamb steaks' })
  })

  it('keeps the noun when the name opens with prep or alternatives', () => {
    expect(parseIngredientLine('3 cups fresh or frozen, unthawed corn kernels (from 3 ears of corn)')).toMatchObject({ unit: 'cup', name: 'fresh or frozen, unthawed corn kernels' })
    expect(parseIngredientLine('1 pound (21 to 30 count) peeled and deveined shrimp (tails on)')).toMatchObject({ amount: 1, unit: 'lb', name: 'shrimp' })
    expect(parseIngredientLine('8 cups stemmed and torn kale')).toMatchObject({ name: 'kale' })
    expect(parseIngredientLine('Handful basil leaves')).toMatchObject({ amount: 1, unit: 'handful', name: 'basil leaves' })
  })

  it('adds a "plus" amount in the first unit', () => {
    // 1 tsp is a third of a tablespoon.
    const p = parseIngredientLine('2 tablespoons plus 1 teaspoon olive oil')
    expect(p.unit).toBe('tbsp')
    expect(p.amount).toBeCloseTo(7 / 3, 3)
    expect(p.name).toBe('olive oil')
  })

  it('reads unicode fractions and mixed numbers, keeping descriptors before a comma in the name', () => {
    expect(parseIngredientLine('1½ pounds boneless, skinless chicken thighs')).toEqual({
      amount: 1.5,
      unit: 'lb',
      name: 'boneless, skinless chicken thighs',
      prep: '',
    })
    expect(parseIngredientLine('⅔ cup grated Parmesan')).toMatchObject({ amount: 2 / 3, unit: 'cup', name: 'Parmesan' })
  })

  it('reads the unit when a metric amount follows a slash or \"packed\" comes first', () => {
    expect(parseIngredientLine('2 tablespoons/30 milliliters vegetable oil')).toMatchObject({ amount: 2, unit: 'tbsp', name: 'vegetable oil' })
    expect(parseIngredientLine('4 cups/4 ounces baby spinach')).toMatchObject({ amount: 4, unit: 'cup', name: 'baby spinach' })
    expect(parseIngredientLine('3 lightly packed cups basil leaves')).toMatchObject({ amount: 3, unit: 'cup', name: 'basil leaves' })
  })

  it('takes the midpoint of a range', () => {
    expect(parseIngredientLine('1 to 2 tablespoons lemon juice')).toMatchObject({ amount: 1.5, unit: 'tbsp' })
    expect(parseIngredientLine('1-2 cups rice')).toMatchObject({ amount: 1.5, unit: 'cup' })
    expect(parseIngredientLine('¼ to ½ teaspoon red pepper flakes (to taste)')).toMatchObject({
      amount: 0.375,
      unit: 'tsp',
      name: 'red pepper flakes',
      prep: 'to taste',
    })
  })

  it('leaves unquantified lines without an amount', () => {
    expect(parseIngredientLine('Kosher salt and black pepper')).toEqual({
      amount: null,
      unit: '',
      name: 'Kosher salt and black pepper',
      prep: '',
    })
  })

  it('reads "juice of" as a count of the fruit', () => {
    expect(parseIngredientLine('Juice of 1 orange')).toEqual({ amount: 1, unit: '', name: 'orange', prep: 'juice' })
  })

  it('parses servings from the yield, defaulting to 4', () => {
    expect(parseServings('4 to 6 servings')).toBe(5)
    expect(parseServings(['6 servings', '8 cups'])).toBe(6)
    expect(parseServings('6 cups')).toBe(4)
    expect(parseServings(undefined)).toBe(4)
  })
})

describe('matching and base units', () => {
  const matcher = buildMatcher(catalog)

  it('matches a salt-and-pepper line to salt and water to nothing', () => {
    expect(matcher.match('Kosher salt and freshly ground black pepper')).toMatchObject({ id: 'kosher-salt' })
    expect(matcher.match('ice water')).toBe(NOTHING)
  })

  it('buys crushed red pepper as flakes, not a bell pepper', () => {
    const line = parseIngredientLine('½ teaspoon crushed red pepper')
    expect(line.name).toBe('crushed red pepper')
    expect(matcher.match(line.name)).toMatchObject({ id: 'red-pepper-flakes' })
  })

  it('counts a package sized as a range as one of the smallest, so the list buys one', () => {
    expect(parseIngredientLine('1 (14 to 16-ounce) block extra-firm tofu')).toMatchObject({ amount: 14, unit: 'oz' })
  })

  it('matches a main protein with an extra word inside the phrase ("pork rib chops")', () => {
    expect(matcher.match('bone-in pork rib chops')).toMatchObject({ id: 'pork-chops' })
  })

  it('counts NYT protein as a portion when the protein line matched nothing, but not for water', () => {
    const byId = new Map(catalog.map((c) => [c.id, c]))
    const macros = { calories: 700, protein: 70, carbs: 60, fat: 40, fiber: 0, satFat: 0, sodium: 0 }
    const kale = normalizeLine('1 bunch kale', 2, matcher).ingredient
    const squab = normalizeLine('2 squabs', 2, matcher).ingredient
    const water = normalizeLine('2 cups water', 2, matcher).ingredient
    expect(plateOf([kale, squab], byId, macros).protein).toBeGreaterThanOrEqual(PORTION.protein)
    expect(plateOf([kale, water], byId, macros).protein).toBe(0)
  })

  it('prefers the longest phrase', () => {
    expect(matcher.match('low-sodium chicken broth')).toMatchObject({ id: 'chicken-broth' })
  })

  it('converts per-serving amounts to the item base unit', () => {
    // 15 oz × 28.3495 g / 4 servings
    const can = normalizeLine('1 (15-ounce) can chickpeas, rinsed', 4, matcher).ingredient
    expect(can).toMatchObject({ itemId: 'chickpeas', amount: 3.75, unit: 'oz' })
    expect(can.qtyPerServing).toBeCloseTo(106.31, 1)
    // A bunch of a counted item is one count.
    expect(normalizeLine('1 bunch cilantro', 4, matcher).ingredient.qtyPerServing).toBe(0.25)
    // A slice of bacon is one 25 g strip; a slice of lemon is a part of one lemon.
    expect(normalizeLine('4 slices bacon', 4, matcher).ingredient.qtyPerServing).toBe(25)
    expect(normalizeLine('4 slices lemon', 4, matcher).ingredient.qtyPerServing).toBeCloseTo(0.1)
    // Unquantified lines cost nothing.
    expect(normalizeLine('Kosher salt and black pepper', 4, matcher).ingredient).toMatchObject({
      itemId: 'kosher-salt',
      amount: null,
      qtyPerServing: 0,
    })
  })
})

describe('steps', () => {
  it('extracts timers as minute ranges', () => {
    expect(extractTimer('Cook until golden, about 5 to 6 minutes.')).toEqual({ minMinutes: 5, maxMinutes: 6 })
    expect(extractTimer('Simmer for 15 minutes.')).toEqual({ minMinutes: 15, maxMinutes: 15 })
    expect(extractTimer('Roast for 1 hour.')).toEqual({ minMinutes: 60, maxMinutes: 60 })
    expect(extractTimer('Braise until tender, 1 to 1½ hours.')).toEqual({ minMinutes: 60, maxMinutes: 90 })
    expect(extractTimer('Cut into 1/2-inch pieces.')).toBeNull()
  })

  it('titles a breading station as prep and a one-step sheet-pan roast as the roast', () => {
    const bread = 'Place the flour in a shallow bowl. Crack the eggs into a second bowl. Dip the chicken in each, then place on a plate until ready to cook.'
    expect(phaseTitle(bread, 2, 6)).toBe('Prep')
    const roast = 'Heat the oven to 425 degrees. On a sheet pan, toss the broccoli with the oil. Roast until golden, 20 to 25 minutes.'
    expect(phaseTitle(roast, 0, 2)).toBe('Roast broccoli')
    // Short knife work up front is still prep.
    expect(phaseTitle('Heat the oven to 400 degrees. Line a baking sheet with parchment.', 0, 3)).toBe('Prep')
  })

  it('splits sentences without breaking on fractions, ranges or abbreviations', () => {
    expect(splitSentences('Dice into 1/2-inch pieces. Cook about 5 to 6 minutes. Add 1 lb. of beef, approx. 2 cups. Serve.')).toEqual([
      'Dice into 1/2-inch pieces.',
      'Cook about 5 to 6 minutes.',
      'Add 1 lb. of beef, approx. 2 cups.',
      'Serve.',
    ])
  })

  it('bolds the first word as the verb', () => {
    expect(toStep('Meanwhile, whisk the tahini.')).toEqual({ verb: 'Meanwhile', text: 'whisk the tahini.', timer: null })
  })
})
