import type { Aisle, BaseUnit, CatalogItem, Cents } from '../../shared/domain.ts'

type Defaults = Pick<CatalogItem, 'diet' | 'keeping' | 'shelfLifeDays' | 'staple'>
type Extra = Partial<Pick<CatalogItem, 'diet' | 'allergens' | 'avoid' | 'keeping' | 'shelfLifeDays' | 'staple' | 'gPerMl' | 'gPerCount' | 'aisle'>>

// Builds rows for one aisle: the positional fields every row has, then per-row overrides of the aisle defaults.
export const aisleRows =
  (aisle: Aisle, defaults: Defaults) =>
  (
    id: string,
    name: string,
    unit: BaseUnit,
    packageSize: number,
    packageLabel: string,
    basePrice: Cents,
    imageName: string,
    searchTerm: string,
    extra: Extra = {},
  ): CatalogItem => ({
    id,
    name,
    aisle,
    unit,
    packageSize,
    packageLabel,
    basePrice,
    allergens: [],
    avoid: [],
    imageName,
    searchTerm,
    ...defaults,
    ...extra,
  })
