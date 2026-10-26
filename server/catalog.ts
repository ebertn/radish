import type { CatalogItem, ItemId } from '../shared/domain.ts'
import { bakeryFrozen } from './catalog/bakery-frozen.ts'
import { dairyEggs } from './catalog/dairy-eggs.ts'
import { meatSeafood } from './catalog/meat-seafood.ts'
import { oilsSauces } from './catalog/oils-sauces.ts'
import { pantry } from './catalog/pantry.ts'
import { produce } from './catalog/produce.ts'
import { spices } from './catalog/spices.ts'

// The grocery table: one row per purchasable item, priced at 2026 US mid-tier supermarket averages.
export const catalog: CatalogItem[] = [...produce, ...meatSeafood, ...dairyEggs, ...bakeryFrozen, ...pantry, ...oilsSauces, ...spices]

export const catalogById: Map<ItemId, CatalogItem> = new Map()
for (const item of catalog) {
  if (catalogById.has(item.id)) throw new Error(`Duplicate catalog id: ${item.id}`)
  catalogById.set(item.id, item)
}
