import type { Allergen, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

// Loaves are sold by weight with gPerCount = one loaf, except sandwich bread where gPerCount = one slice.
// Tortillas, pitas, naan and buns are counted per piece.
const bakery = aisleRows('Bakery', { diet: 'vegan', keeping: 'freezer', shelfLifeDays: 90, staple: false })
const frozen = aisleRows('Frozen', { diet: 'vegan', keeping: 'freezer', shelfLifeDays: 180, staple: false })
const gluten: { allergens: Allergen[] } = { allergens: ['gluten'] }
const enriched = { diet: 'vegetarian', allergens: ['gluten', 'eggs', 'dairy'] } satisfies Partial<CatalogItem>

export const bakeryFrozen: CatalogItem[] = [
  // Loaves
  bakery('baguette', 'Baguette', 'g', 340, '1 loaf (12 oz)', 299, 'Baguette', 'french baguette', { ...gluten, gPerCount: 340 }),
  bakery('country-bread', 'Crusty country loaf', 'g', 680, '1 loaf (24 oz)', 549, 'Crusty Bread', 'sourdough country bread loaf', { ...gluten, gPerCount: 680 }),
  bakery('ciabatta', 'Ciabatta', 'g', 454, '1 loaf (16 oz)', 449, 'Ciabatta', 'ciabatta bread loaf', { ...gluten, gPerCount: 454 }),
  bakery('sandwich-bread', 'White sandwich bread', 'g', 567, '20 oz loaf', 299, 'White bread', 'white sandwich bread', { ...gluten, gPerCount: 28 }),
  bakery('whole-wheat-bread', 'Whole-wheat bread', 'g', 567, '20 oz loaf', 399, 'Wholegrain Bread', 'whole wheat sandwich bread', { ...gluten, gPerCount: 32 }),
  bakery('pizza-dough', 'Pizza dough', 'g', 454, '1 lb', 349, 'Bread', 'fresh pizza dough', gluten),

  // Pieces
  bakery('brioche-buns', 'Brioche buns', 'count', 8, '8 count', 499, 'Bun', 'brioche hamburger buns', enriched),
  bakery('hamburger-buns', 'Hamburger buns', 'count', 8, '8 count', 299, 'Sesame Seed Burger Buns', 'hamburger buns', { allergens: ['gluten', 'sesame'] }),
  bakery('english-muffins', 'English muffins', 'count', 6, '6 count', 349, 'English Muffins', 'english muffins', gluten),
  bakery('pita', 'Pita bread', 'count', 6, '6 count', 299, 'Pita Bread', 'white pita bread pockets', gluten),
  bakery('naan', 'Naan', 'count', 2, '2 count', 399, 'Naan Bread', 'garlic naan flatbread', { diet: 'vegetarian', allergens: ['gluten', 'dairy'] }),
  bakery('flour-tortillas', 'Flour tortillas (8 inch)', 'count', 10, '10 count', 349, 'Flour Tortilla', 'flour tortillas soft taco 8 inch', gluten),
  bakery('large-flour-tortillas', 'Large flour tortillas (10 inch)', 'count', 8, '8 count', 399, 'Tortillas', 'burrito size flour tortillas', gluten),
  bakery('corn-tortillas', 'Corn tortillas', 'count', 30, '30 count', 299, 'Corn Tortillas', 'white corn tortillas', { shelfLifeDays: 30 }),
  bakery('taco-shells', 'Hard taco shells', 'count', 12, '12 count', 249, 'Hard Taco Shells', 'crunchy taco shells', { keeping: 'shelf', shelfLifeDays: 30 }),
  bakery('wonton-wrappers', 'Wonton wrappers', 'count', 48, '12 oz (48 count)', 349, 'Wonton Skin', 'wonton wrappers', { diet: 'vegetarian', allergens: ['gluten', 'eggs'] }),
  bakery('rice-paper', 'Rice paper wrappers', 'count', 30, '12 oz', 349, 'Rice Paper Sheets', 'spring roll rice paper wrappers', { keeping: 'shelf', shelfLifeDays: 365 }),

  // Frozen dough
  frozen('puff-pastry', 'Puff pastry', 'g', 490, '17.3 oz (2 sheets)', 599, 'Puff Pastry', 'frozen puff pastry sheets', { ...gluten, gPerCount: 245 }),
  frozen('phyllo', 'Phyllo dough', 'g', 454, '16 oz', 499, 'Phyllo Dough', 'frozen phyllo dough sheets', gluten),
  frozen('pie-crust', 'Frozen pie crusts', 'count', 2, '2 count (9 inch)', 449, 'Shortcrust Pastry', 'frozen deep dish pie crust', { diet: 'vegetarian', allergens: ['gluten', 'dairy'] }),

  // Frozen vegetables and fruit
  frozen('frozen-peas', 'Frozen peas', 'g', 340, '12 oz', 199, 'Frozen Peas', 'frozen sweet peas', { gPerMl: 0.6 }),
  frozen('frozen-corn', 'Frozen corn', 'g', 340, '12 oz', 199, 'Sweetcorn', 'frozen sweet corn kernels', { gPerMl: 0.6 }),
  frozen('edamame', 'Frozen shelled edamame', 'g', 340, '12 oz', 299, 'Soya Bean', 'frozen shelled edamame', { allergens: ['soy'], gPerMl: 0.65 }),
  frozen('frozen-spinach', 'Frozen chopped spinach', 'g', 283, '10 oz', 199, 'Spinach', 'frozen chopped spinach', { gPerMl: 0.5 }),
  frozen('frozen-broccoli', 'Frozen broccoli florets', 'g', 340, '12 oz', 229, 'Broccoli', 'frozen broccoli florets', { gPerMl: 0.38 }),
  frozen('frozen-stir-fry-vegetables', 'Frozen stir-fry vegetables', 'g', 454, '16 oz', 299, 'Stir-fry Vegetables', 'frozen stir fry vegetable blend', { gPerMl: 0.45 }),
  frozen('frozen-cauliflower-rice', 'Frozen riced cauliflower', 'g', 340, '12 oz', 349, 'Broccoli', 'frozen riced cauliflower', { gPerMl: 0.5 }),
]
