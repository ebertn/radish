import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { ingredientPhoto } from '../shared/domain'
import { catalog } from './catalog'

test('every non-spice catalog item has its recipe-grid photo', () => {
  const missing = catalog.filter((c) => {
    const photo = ingredientPhoto(c)
    return photo && !existsSync(`web/public${photo}`)
  })
  expect(missing.map((c) => c.id), 'run `pnpm tsx scripts/ingredient-images.ts plan` and generate the missing sheets').toEqual([])
})
