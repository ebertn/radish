import { describe, expect, it } from 'vitest'
import { formatAmount } from './quantity.ts'

describe('formatAmount', () => {
  it('splits an awkward cup amount into cup and spoon measures', () => {
    expect(formatAmount(0.375, 'cup')).toBe('¼ cup plus 2 tbsp')
  })

  it('renders spoon fractions as glyphs', () => {
    expect(formatAmount(2.25, 'tsp')).toBe('2¼ tsp')
  })

  it('keeps weights as decimals', () => {
    expect(formatAmount(1.5, 'oz')).toBe('1.5 oz')
  })

  it('pluralizes counted units only above one', () => {
    expect(formatAmount(1, 'clove')).toBe('1 clove')
    expect(formatAmount(2, 'clove')).toBe('2 cloves')
  })

  it('renders nothing for unquantified amounts', () => {
    expect(formatAmount(null, '')).toBe('')
  })
})
