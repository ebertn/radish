import { describe, expect, it } from 'vitest'
import { countedName, formatAmount, formatIngredient } from './quantity.ts'

describe('formatAmount', () => {
  it('splits an awkward cup amount into cup and spoon measures', () => {
    expect(formatAmount(0.375, 'cup')).toBe('¼ cup plus 2 tbsp')
  })

  it('renders spoon fractions as glyphs', () => {
    expect(formatAmount(2.25, 'tsp')).toBe('2¼ tsp')
  })

  it('rounds ounces to quarters and reads under a pound in ounces', () => {
    expect(formatAmount(1.5, 'oz')).toBe('1½ oz')
    expect(formatAmount(0.3, 'oz')).toBe('¼ oz')
    expect(formatAmount(0.2, 'lb')).toBe('3¼ oz')
    expect(formatAmount(0.25, 'lb')).toBe('4 oz')
    expect(formatAmount(0.995, 'lb')).toBe('1 lb')
    expect(formatAmount(1.5, 'lb')).toBe('1½ lb')
    expect(formatAmount(1.125, 'lb')).toBe('1⅛ lb')
  })

  it('rounds counted things to quarters, never to zero', () => {
    expect(formatAmount(1 / 6, '')).toBe('¼')
    expect(formatAmount(5 / 8, '')).toBe('½')
    expect(formatAmount(0.05, 'clove')).toBe('¼ clove')
  })

  it('reads a half-tablespoon step between ¼ and ⅓ cup in tablespoons', () => {
    expect(formatAmount(4.5 / 16, 'cup')).toBe('4½ tbsp')
    expect(formatAmount(4.5, 'tbsp')).toBe('4½ tbsp')
    expect(formatAmount(6 / 16, 'cup')).toBe('¼ cup plus 2 tbsp')
  })

  it('drops a teaspoon remainder that is under a tenth of the tablespoons', () => {
    expect(formatAmount(3 + 2 / 9, 'tbsp')).toBe('3 tbsp')
    expect(formatAmount(2 + 2 / 3, 'tbsp')).toBe('2 tbsp plus 2 tsp')
  })

  it('makes a counted name singular at one or less', () => {
    expect(countedName('Lemons', 1 / 3, '')).toBe('Lemon')
    expect(countedName('Skin-on salmon fillets', 1, '')).toBe('Skin-on salmon fillet')
    expect(countedName('Cherry tomatoes', 0.5, '')).toBe('Cherry tomato')
    expect(countedName('Small garlic cloves', 1.5, '')).toBe('Small garlic cloves')
    expect(countedName('Basil leaves', 0.25, 'cup')).toBe('Basil leaves')
    expect(countedName('Asparagus', 0.5, '')).toBe('Asparagus')
    expect(countedName('Bay leaves', 1, '')).toBe('Bay leaf')
  })

  it('makes a singular counted name plural above one, only for countable nouns', () => {
    expect(countedName('Lemon', 2, '')).toBe('Lemons')
    expect(countedName('Medium tomato', 1.5, '')).toBe('Medium tomatoes')
    expect(countedName('Bay leaf', 3, '')).toBe('Bay leaves')
    expect(countedName('Canned chipotle chiles in adobo', 2, '')).toBe('Canned chipotle chiles in adobo')
    expect(countedName('Star anise', 2, '')).toBe('Star anise')
    expect(countedName('Fresh sage leaves plus 1 sprig', 2, '')).toBe('Fresh sage leaves plus 1 sprig')
    expect(countedName('Grinds fresh black pepper', 4, '')).toBe('Grinds fresh black pepper')
    expect(countedName('Medium sweet potato', 2, '')).toBe('Medium sweet potatoes')
    expect(countedName('Lemon', 2, 'tbsp')).toBe('Lemon')
  })

  it('rounds eggs and garlic cloves to whole ones above one', () => {
    expect(formatIngredient('Large eggs', 1.5, '')).toEqual(['2', 'Large eggs'])
    expect(formatIngredient('Garlic clove', 4.5, '')).toEqual(['5', 'Garlic cloves'])
    expect(formatIngredient('Garlic', 1.25, 'clove')).toEqual(['1 clove', 'Garlic'])
    expect(formatIngredient('Large egg', 0.5, '')).toEqual(['½', 'Large egg'])
    expect(formatIngredient('Shallot', 1.5, '')).toEqual(['1½', 'Shallots'])
  })

  it('pluralizes counted units only above one', () => {
    expect(formatAmount(1, 'clove')).toBe('1 clove')
    expect(formatAmount(2, 'clove')).toBe('2 cloves')
  })

  it('renders nothing for unquantified amounts', () => {
    expect(formatAmount(null, '')).toBe('')
  })
})
