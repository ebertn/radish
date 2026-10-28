import { describe, expect, it } from 'vitest'
import type { Course, ItemId, Recipe } from '../shared/domain.ts'
import { catalogById } from './catalog.ts'
import { composeMeals, withCourses } from './meals.ts'

const recipe = (id: string, course: Course, uses: Record<ItemId, number>): Recipe => ({
  id,
  course,
  serveWith: [],
  sides: [],
  roundness: 0,
  url: '',
  title: id,
  image: '',
  rating: 4.5,
  ratingCount: 1000,
  published: '2025-06-01',
  totalMinutes: 20,
  prepMinutes: null,
  cookMinutes: null,
  cuisine: 'American',
  servings: 4,
  ingredients: Object.entries(uses).map(([itemId, g]) => ({ raw: itemId, name: itemId, amount: g, unit: 'g', itemId, qtyPerServing: g })),
  phases: [],
  equipment: [],
  diet: 'vegan',
  allergens: [],
  avoid: [],
  styles: [],
  difficulty: 'Easy',
  cleanup: 'Easy',
  kidFriendly: true,
  macros: null,
})

const ids = (meals: Recipe[]) => meals.map((m) => m.id)

describe('course fixes', () => {
  // NYT files the salmon fillet and the broccoli as mains, and the carrots as a side.
  const salmon = recipe('salmon', 'main', { salmon: 170 })
  const broccoli = recipe('broccoli', 'main', { broccoli: 200, 'olive-oil': 10 })
  const carrots = recipe('carrots', 'side', { carrot: 200, 'olive-oil': 10 })
  const all = [salmon, broccoli, carrots]
  const byId = new Map(all.map((r) => [r.id, r]))
  const base = composeMeals(all, catalogById, '2021-01-01')

  it('a side marked as a main stops appearing beside mains and plans as a dinner of its own', () => {
    expect(ids(base.meals)).toContain('salmon+carrots')
    expect(ids(base.meals).some((id) => id.split('+')[0] === 'carrots')).toBe(false)
    const fixed = ids(withCourses(base, [{ recipeId: 'carrots', course: 'main' }], byId, catalogById))
    expect(fixed.some((id) => id.split('+').slice(1).includes('carrots'))).toBe(false)
    expect(fixed.some((id) => id.split('+')[0] === 'carrots')).toBe(true)
  })

  it('a main marked as a side never plans as a main, and can round out another main', () => {
    expect(ids(base.meals).some((id) => id.split('+')[0] === 'broccoli')).toBe(true)
    const fixed = ids(withCourses(base, [{ recipeId: 'broccoli', course: 'side' }], byId, catalogById))
    expect(fixed.some((id) => id.split('+')[0] === 'broccoli')).toBe(false)
    expect(fixed).toContain('salmon+broccoli')
  })
})
