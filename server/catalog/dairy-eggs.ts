import type { Allergen, Avoidable, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

const r = aisleRows('Dairy & eggs', { diet: 'vegetarian', keeping: 'fridge', shelfLifeDays: 14, staple: false })
const dairy: { allergens: Allergen[] } = { allergens: ['dairy'] }
// Shredded or crumbled cheese: about 4 oz per cup.
const shredded: { allergens: Allergen[]; gPerMl: number } = { allergens: ['dairy'], gPerMl: 0.47 }
const fetaGoat: { allergens: Allergen[]; avoid: Avoidable[]; gPerMl: number } = { allergens: ['dairy'], avoid: ['fetaGoat'], gPerMl: 0.5 }

export const dairyEggs: CatalogItem[] = [
  // Butter, eggs, milk, cream
  r('butter', 'Unsalted butter', 'g', 454, '1 lb', 549, 'unsalted butter sticks', { ...dairy, staple: true, shelfLifeDays: 60, gPerMl: 0.96, gPerCount: 113 }),
  r('salted-butter', 'Salted butter', 'g', 454, '1 lb', 549, 'salted butter sticks', { ...dairy, staple: true, shelfLifeDays: 60, gPerMl: 0.96, gPerCount: 113 }),
  r('vegan-butter', 'Vegan butter', 'g', 454, '16 oz', 549, 'plant based vegan butter', { diet: 'vegan', shelfLifeDays: 60, gPerMl: 0.96 }),
  r('eggs', 'Large eggs', 'count', 12, 'dozen', 399, 'large eggs dozen', { allergens: ['eggs'], shelfLifeDays: 28 }),
  r('milk', 'Whole milk', 'ml', 1893, 'half gallon', 349, 'whole milk half gallon', { ...dairy, shelfLifeDays: 7 }),
  r('heavy-cream', 'Heavy cream', 'ml', 473, '16 fl oz', 449, 'heavy whipping cream', { ...dairy, shelfLifeDays: 10 }),
  r('half-and-half', 'Half-and-half', 'ml', 946, '32 fl oz', 399, 'half and half', { ...dairy, shelfLifeDays: 10 }),
  r('buttermilk', 'Buttermilk', 'ml', 946, '1 qt', 299, 'cultured buttermilk', { ...dairy, shelfLifeDays: 14 }),
  r('almond-milk', 'Unsweetened almond milk', 'ml', 1893, 'half gallon', 349, 'unsweetened almond milk', { diet: 'vegan', allergens: ['treeNuts'], shelfLifeDays: 7 }),
  r('oat-milk', 'Oat milk', 'ml', 1893, 'half gallon', 449, 'oat milk', { diet: 'vegan', allergens: ['gluten'], shelfLifeDays: 7 }),
  r('soy-milk', 'Unsweetened soy milk', 'ml', 1893, 'half gallon', 349, 'unsweetened soy milk', { diet: 'vegan', allergens: ['soy'], shelfLifeDays: 7 }),

  // Cultured
  r('sour-cream', 'Sour cream', 'g', 454, '16 oz', 279, 'sour cream', { ...dairy, gPerMl: 1.0 }),
  r('greek-yogurt', 'Plain Greek yogurt', 'g', 907, '32 oz', 649, 'plain whole milk greek yogurt', { ...dairy, gPerMl: 1.05 }),
  r('plain-yogurt', 'Plain whole-milk yogurt', 'g', 907, '32 oz', 399, 'plain whole milk yogurt', { ...dairy, gPerMl: 1.03 }),
  r('creme-fraiche', 'Crème fraîche', 'g', 227, '8 oz', 599, 'creme fraiche', { ...dairy, gPerMl: 1.0 }),
  r('cream-cheese', 'Cream cheese', 'g', 227, '8 oz', 299, 'cream cheese brick', { ...dairy, gPerMl: 0.97 }),
  r('mascarpone', 'Mascarpone', 'g', 227, '8 oz', 549, 'mascarpone cheese', { ...dairy, shelfLifeDays: 7, gPerMl: 1.0 }),
  r('ricotta', 'Whole-milk ricotta', 'g', 425, '15 oz', 449, 'whole milk ricotta cheese', { ...dairy, shelfLifeDays: 7, gPerMl: 1.0 }),

  // Hard and grating cheeses
  r('parmesan', 'Parmigiano-Reggiano, wedge', 'g', 142, '5 oz', 699, 'parmigiano reggiano wedge', { ...dairy, shelfLifeDays: 30, gPerMl: 0.4, gPerCount: 30 }),
  r('grated-parmesan', 'Grated Parmesan', 'g', 227, '8 oz', 549, 'grated parmesan cheese', { ...dairy, shelfLifeDays: 30, gPerMl: 0.4 }),
  r('pecorino', 'Pecorino Romano', 'g', 142, '5 oz', 649, 'pecorino romano cheese', { ...dairy, shelfLifeDays: 30, gPerMl: 0.4 }),
  r('gruyere', 'Gruyère', 'g', 170, '6 oz', 799, 'gruyere cheese', { ...shredded, shelfLifeDays: 21 }),
  r('manchego', 'Manchego', 'g', 170, '6 oz', 799, 'manchego cheese', { ...shredded, shelfLifeDays: 21 }),

  // Melting and slicing cheeses
  r('fresh-mozzarella', 'Fresh mozzarella', 'g', 227, '8 oz', 499, 'fresh mozzarella ball', { ...dairy, shelfLifeDays: 5 }),
  r('mozzarella', 'Shredded mozzarella', 'g', 227, '8 oz', 349, 'shredded low moisture mozzarella', shredded),
  r('cheddar', 'Sharp cheddar', 'g', 227, '8 oz', 349, 'sharp cheddar cheese block', { ...shredded, shelfLifeDays: 21, gPerCount: 21 }),
  r('monterey-jack', 'Monterey Jack', 'g', 227, '8 oz', 349, 'monterey jack cheese', { ...shredded, shelfLifeDays: 21 }),
  r('mexican-cheese-blend', 'Shredded Mexican cheese blend', 'g', 227, '8 oz', 349, 'shredded mexican blend cheese', shredded),
  r('swiss-cheese', 'Swiss cheese', 'g', 227, '8 oz', 449, 'sliced swiss cheese', { ...shredded, shelfLifeDays: 21, gPerCount: 21 }),
  r('provolone', 'Provolone, sliced', 'g', 227, '8 oz', 399, 'sliced provolone cheese', { ...dairy, shelfLifeDays: 14, gPerCount: 21 }),

  // Crumbly and fresh cheeses
  r('feta', 'Feta', 'g', 170, '6 oz', 449, 'feta cheese block', { ...fetaGoat, shelfLifeDays: 7 }),
  r('goat-cheese', 'Goat cheese', 'g', 113, '4 oz', 449, 'fresh goat cheese log', { ...fetaGoat, shelfLifeDays: 7 }),
  r('blue-cheese', 'Blue cheese crumbles', 'g', 113, '4 oz', 449, 'blue cheese crumbles', { ...shredded, shelfLifeDays: 10 }),
  r('queso-fresco', 'Queso fresco', 'g', 284, '10 oz', 399, 'queso fresco', { ...shredded, shelfLifeDays: 7 }),
  r('cotija', 'Cotija', 'g', 284, '10 oz', 449, 'cotija cheese', { ...shredded, shelfLifeDays: 14 }),
  r('halloumi', 'Halloumi', 'g', 227, '8 oz', 699, 'halloumi cheese', { ...dairy, shelfLifeDays: 7 }),
  r('paneer', 'Paneer', 'g', 340, '12 oz', 599, 'paneer cheese', { ...dairy, shelfLifeDays: 7 }),

  // Refrigerated extras
  r('hummus', 'Hummus', 'g', 283, '10 oz', 399, 'classic hummus', { diet: 'vegan', allergens: ['sesame'], shelfLifeDays: 7, gPerMl: 1.0 }),
  r('kimchi', 'Kimchi', 'g', 397, '14 oz', 599, 'napa cabbage kimchi', { diet: 'fish', allergens: ['fish'], avoid: ['spicy'], shelfLifeDays: 60, gPerMl: 0.6 }),
]
