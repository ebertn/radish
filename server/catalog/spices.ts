import type { Avoidable, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

// Spices are sold by weight; gPerMl converts teaspoons and tablespoons.
const r = aisleRows('Spices', { diet: 'vegan', keeping: 'shelf', shelfLifeDays: 365, staple: true })
const hot: { avoid: Avoidable[] } = { avoid: ['spicy'] }

export const spices: CatalogItem[] = [
  // Salt and pepper (kosher salt density sits between Diamond Crystal ≈ 0.55 and Morton ≈ 1.0)
  r('kosher-salt', 'Kosher salt', 'g', 1361, '3 lb box', 449, 'kosher salt', { gPerMl: 0.7 }),
  r('table-salt', 'Fine salt', 'g', 737, '26 oz', 149, 'iodized table salt', { gPerMl: 1.2 }),
  r('flaky-salt', 'Flaky sea salt', 'g', 240, '8.5 oz', 699, 'maldon flaky sea salt', { gPerMl: 0.5 }),
  r('black-pepper', 'Black pepper', 'g', 113, '4 oz', 499, 'whole black peppercorns grinder', { gPerMl: 0.5, gPerCount: 0.05 }),

  // Chiles and paprikas
  r('red-pepper-flakes', 'Red pepper flakes', 'g', 43, '1.5 oz', 349, 'crushed red pepper flakes', { ...hot, gPerMl: 0.4 }),
  r('cayenne', 'Cayenne pepper', 'g', 45, '1.6 oz', 399, 'ground cayenne pepper', { ...hot, gPerMl: 0.45 }),
  r('chili-powder', 'Chili powder', 'g', 71, '2.5 oz', 349, 'chili powder', { gPerMl: 0.55 }),
  r('gochugaru', 'Gochugaru (Korean chile flakes)', 'g', 113, '4 oz', 699, 'gochugaru korean red pepper flakes', { ...hot, gPerMl: 0.4 }),
  r('aleppo-pepper', 'Aleppo pepper', 'g', 50, '1.75 oz', 699, 'aleppo pepper flakes', { gPerMl: 0.4 }),
  r('dried-chiles', 'Dried chiles (ancho, guajillo)', 'g', 57, '2 oz', 399, 'dried guajillo chiles', { gPerCount: 6 }),
  r('paprika', 'Sweet paprika', 'g', 57, '2 oz', 349, 'sweet paprika', { gPerMl: 0.46 }),
  r('smoked-paprika', 'Smoked paprika', 'g', 50, '1.75 oz', 449, 'smoked paprika', { gPerMl: 0.46 }),

  // Ground spices
  r('ground-cumin', 'Ground cumin', 'g', 43, '1.5 oz', 399, 'ground cumin', { gPerMl: 0.5 }),
  r('cumin-seeds', 'Cumin seeds', 'g', 43, '1.5 oz', 449, 'whole cumin seed', { gPerMl: 0.42 }),
  r('ground-coriander', 'Ground coriander', 'g', 35, '1.25 oz', 399, 'ground coriander', { gPerMl: 0.4 }),
  r('turmeric', 'Ground turmeric', 'g', 40, '1.4 oz', 399, 'ground turmeric', { gPerMl: 0.6 }),
  r('ground-cinnamon', 'Ground cinnamon', 'g', 68, '2.4 oz', 349, 'ground cinnamon', { gPerMl: 0.55 }),
  r('cinnamon-sticks', 'Cinnamon sticks', 'g', 21, '0.75 oz', 449, 'cinnamon sticks', { gPerCount: 3 }),
  r('ground-ginger', 'Ground ginger', 'g', 23, '0.8 oz', 449, 'ground ginger', { gPerMl: 0.38 }),
  r('nutmeg', 'Ground nutmeg', 'g', 31, '1.1 oz', 549, 'ground nutmeg', { gPerMl: 0.45 }),
  r('garlic-powder', 'Garlic powder', 'g', 88, '3.1 oz', 349, 'garlic powder', { gPerMl: 0.63 }),
  r('onion-powder', 'Onion powder', 'g', 74, '2.6 oz', 349, 'onion powder', { gPerMl: 0.48 }),

  // Blends
  r('garam-masala', 'Garam masala', 'g', 42, '1.5 oz', 549, 'garam masala', { gPerMl: 0.45 }),
  r('curry-powder', 'Curry powder', 'g', 48, '1.7 oz', 449, 'madras curry powder', { gPerMl: 0.45 }),
  r('five-spice', 'Chinese five-spice powder', 'g', 49, '1.75 oz', 499, 'chinese five spice powder', { gPerMl: 0.5 }),
  r('italian-seasoning', 'Italian seasoning', 'g', 21, '0.75 oz', 349, 'italian seasoning', { gPerMl: 0.25 }),
  r('zaatar', "Za'atar", 'g', 57, '2 oz', 699, 'zaatar spice blend', { allergens: ['sesame'], gPerMl: 0.4 }),
  r('ras-el-hanout', 'Ras el hanout', 'g', 50, '1.75 oz', 699, 'ras el hanout spice blend', { gPerMl: 0.45 }),
  r('sumac', 'Sumac', 'g', 57, '2 oz', 649, 'ground sumac', { gPerMl: 0.5 }),

  // Dried herbs, whole spices and seeds
  r('dried-oregano', 'Dried oregano', 'g', 21, '0.75 oz', 349, 'dried oregano leaves', { gPerMl: 0.2 }),
  r('dried-thyme', 'Dried thyme', 'g', 21, '0.75 oz', 349, 'dried thyme leaves', { gPerMl: 0.28 }),
  r('bay-leaves', 'Bay leaves', 'count', 25, '0.12 oz jar', 449, 'whole bay leaves'),
  r('fennel-seeds', 'Fennel seeds', 'g', 45, '1.6 oz', 449, 'whole fennel seed', { gPerMl: 0.4 }),
  r('sichuan-peppercorns', 'Sichuan peppercorns', 'g', 28, '1 oz', 599, 'sichuan peppercorns', { ...hot, gPerMl: 0.3 }),
  r('sesame-seeds', 'Sesame seeds', 'g', 113, '4 oz', 449, 'toasted sesame seeds', { allergens: ['sesame'], gPerMl: 0.6 }),
  r('saffron', 'Saffron', 'g', 0.5, '0.5 g', 1199, 'saffron threads', { gPerMl: 0.2 }),
  r('allspice', 'Ground allspice', 'g', 48, '1.7 oz', 549, 'ground allspice', { gPerMl: 0.4 }),
  r('ground-cloves', 'Ground cloves', 'g', 42, '1.5 oz', 599, 'ground cloves', { gPerMl: 0.45, gPerCount: 0.1 }),
  r('ground-cardamom', 'Cardamom', 'g', 42, '1.5 oz', 899, 'ground cardamom', { gPerMl: 0.4, gPerCount: 0.15 }),
  r('star-anise', 'Star anise', 'g', 14, '0.5 oz', 499, 'whole star anise', { gPerCount: 0.5, gPerMl: 0.2 }),
  r('caraway-seeds', 'Caraway seeds', 'g', 37, '1.3 oz', 449, 'caraway seed', { gPerMl: 0.45 }),
  r('mustard-seeds', 'Mustard seeds', 'g', 57, '2 oz', 449, 'whole mustard seed', { gPerMl: 0.6 }),
  r('fenugreek-seeds', 'Fenugreek seeds', 'g', 57, '2 oz', 499, 'fenugreek seed', { gPerMl: 0.75 }),
  r('cajun-seasoning', 'Cajun seasoning', 'g', 71, '2.5 oz', 399, 'cajun creole seasoning', { gPerMl: 0.5 }),
  r('curry-leaves', 'Curry leaves', 'g', 14, '0.5 oz', 299, 'fresh curry leaves', { keeping: 'fridge', shelfLifeDays: 14, gPerCount: 0.1, aisle: 'Produce', staple: false }),
]
