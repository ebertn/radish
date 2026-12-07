import type { Allergen, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

// Staples: bought once, kept for weeks. Thick sauces and pastes are sold by net weight with gPerMl.
const r = aisleRows('Oils, sauces & staples', { diet: 'vegan', keeping: 'shelf', shelfLifeDays: 365, staple: true })
const fridge = { keeping: 'fridge', shelfLifeDays: 180 } as const
const spicyFridge = { ...fridge, avoid: ['spicy'] } satisfies Partial<CatalogItem>
const gluten: { allergens: Allergen[] } = { allergens: ['gluten'] }

export const oilsSauces: CatalogItem[] = [
  // Oils and fats
  r('olive-oil', 'Extra-virgin olive oil', 'ml', 1000, '33.8 fl oz', 1299, 'extra virgin olive oil', { gPerMl: 0.91 }),
  r('vegetable-oil', 'Neutral oil (vegetable or canola)', 'ml', 1420, '48 fl oz', 499, 'vegetable oil 48 oz', { gPerMl: 0.91 }),
  r('sesame-oil', 'Toasted sesame oil', 'ml', 207, '7 fl oz', 499, 'toasted sesame oil', { allergens: ['sesame'] }),
  r('ghee', 'Ghee', 'g', 213, '7.5 oz jar', 899, 'ghee clarified butter', { diet: 'vegetarian', allergens: ['dairy'], gPerMl: 0.9 }),

  // Vinegars
  r('apple-cider-vinegar', 'Apple cider vinegar', 'ml', 473, '16 fl oz', 349, 'apple cider vinegar'),
  r('balsamic-vinegar', 'Balsamic vinegar', 'ml', 500, '16.9 fl oz', 539, 'balsamic vinegar of modena'),
  r('red-wine-vinegar', 'Red wine vinegar', 'ml', 473, '16 fl oz', 349, 'red wine vinegar'),
  r('white-wine-vinegar', 'White wine vinegar', 'ml', 473, '16 fl oz', 349, 'white wine vinegar'),
  r('rice-vinegar', 'Rice vinegar', 'ml', 355, '12 fl oz', 349, 'unseasoned rice vinegar'),
  r('white-vinegar', 'Distilled white vinegar', 'ml', 946, '32 fl oz', 249, 'distilled white vinegar'),
  r('sherry-vinegar', 'Sherry vinegar', 'ml', 375, '12.7 fl oz', 599, 'sherry vinegar'),

  // Asian sauces and pastes
  r('soy-sauce', 'Soy sauce', 'ml', 444, '15 fl oz', 449, 'soy sauce', { allergens: ['soy', 'gluten'] }),
  r('fish-sauce', 'Fish sauce', 'ml', 296, '10 fl oz', 449, 'thai fish sauce', { diet: 'fish', allergens: ['fish'], avoid: ['seafood'] }),
  r('oyster-sauce', 'Oyster sauce', 'ml', 266, '9 fl oz', 349, 'oyster flavored sauce', { ...fridge, diet: 'fish', allergens: ['shellfish', 'gluten', 'soy'], avoid: ['seafood'] }),
  r('hoisin-sauce', 'Hoisin sauce', 'g', 240, '8.5 oz', 349, 'hoisin sauce', { ...fridge, allergens: ['soy', 'gluten', 'sesame'], gPerMl: 1.2 }),
  r('mirin', 'Mirin', 'ml', 296, '10 fl oz', 449, 'mirin sweet rice cooking wine'),
  r('shaoxing-wine', 'Shaoxing wine', 'ml', 750, '25.4 fl oz', 499, 'shaoxing rice cooking wine', gluten),
  r('gochujang', 'Gochujang', 'g', 500, '17.6 oz', 699, 'gochujang korean chili paste', { ...spicyFridge, allergens: ['soy', 'gluten'], gPerMl: 1.2 }),
  r('miso', 'White miso', 'g', 397, '14 oz', 699, 'white shiro miso paste', { ...fridge, allergens: ['soy'], gPerMl: 1.15 }),
  r('sriracha', 'Sriracha', 'g', 482, '17 oz', 449, 'sriracha hot chili sauce', { ...spicyFridge, gPerMl: 1.1 }),
  r('chili-crisp', 'Chili crisp', 'g', 210, '7.4 oz', 549, 'chili crisp oil', { avoid: ['spicy'], allergens: ['soy'], gPerMl: 0.95 }),
  r('red-curry-paste', 'Thai red curry paste', 'g', 113, '4 oz', 399, 'thai red curry paste', { ...spicyFridge, gPerMl: 1.1 }),
  r('green-curry-paste', 'Thai green curry paste', 'g', 113, '4 oz', 399, 'thai green curry paste', { ...spicyFridge, gPerMl: 1.1 }),

  // Other sauces and spreads
  r('hot-sauce', 'Hot sauce', 'ml', 177, '6 fl oz', 299, 'louisiana hot sauce', { avoid: ['spicy'] }),
  r('harissa', 'Harissa', 'g', 283, '10 oz jar', 599, 'harissa paste', { ...spicyFridge, gPerMl: 1.0 }),
  r('tahini', 'Tahini', 'g', 454, '16 oz', 799, 'tahini sesame paste', { allergens: ['sesame'], gPerMl: 0.95 }),
  r('peanut-butter', 'Peanut butter', 'g', 454, '16 oz', 349, 'creamy peanut butter', { allergens: ['peanuts'], gPerMl: 1.08 }),
  r('dijon-mustard', 'Dijon mustard', 'g', 227, '8 oz', 349, 'dijon mustard', { ...fridge, gPerMl: 1.05 }),
  r('mayonnaise', 'Mayonnaise', 'ml', 887, '30 fl oz', 599, 'real mayonnaise', { ...fridge, diet: 'vegetarian', allergens: ['eggs'], shelfLifeDays: 60 }),
  r('ketchup', 'Ketchup', 'g', 567, '20 oz', 349, 'tomato ketchup', { ...fridge, gPerMl: 1.15 }),
  r('worcestershire', 'Worcestershire sauce', 'ml', 296, '10 fl oz', 349, 'worcestershire sauce', { diet: 'fish', allergens: ['fish'] }),
  r('bbq-sauce', 'BBQ sauce', 'g', 510, '18 oz', 349, 'barbecue sauce', { ...fridge, gPerMl: 1.2 }),
  r('basil-pesto', 'Basil pesto', 'g', 190, '6.7 oz jar', 449, 'basil pesto', { ...fridge, shelfLifeDays: 14, staple: false, diet: 'vegetarian', allergens: ['dairy', 'treeNuts'], gPerMl: 1.0 }),
  r('preserved-lemons', 'Preserved lemons', 'g', 283, '10 oz jar', 899, 'preserved lemons', { ...fridge, gPerMl: 0.8 }),
  r('capers', 'Capers', 'g', 100, '3.5 oz jar', 349, 'nonpareil capers', { ...fridge, gPerMl: 0.6 }),
  r('salsa', 'Salsa', 'g', 454, '16 oz jar', 399, 'medium chunky salsa', { keeping: 'fridge', shelfLifeDays: 14, staple: false, gPerMl: 1.05 }),

  // Sweeteners
  r('honey', 'Honey', 'g', 340, '12 oz', 549, 'clover honey', { diet: 'vegetarian', gPerMl: 1.42 }),
  r('maple-syrup', 'Maple syrup', 'ml', 355, '12 fl oz', 899, 'pure maple syrup', { keeping: 'fridge', shelfLifeDays: 365 }),
  r('sugar', 'Granulated sugar', 'g', 1814, '4 lb', 399, 'granulated white sugar', { gPerMl: 0.85 }),
  r('brown-sugar', 'Brown sugar', 'g', 907, '2 lb', 349, 'light brown sugar', { gPerMl: 0.9 }),

  // Baking and coatings
  r('flour', 'All-purpose flour', 'g', 2268, '5 lb', 399, 'all purpose flour', { ...gluten, gPerMl: 0.53 }),
  r('cornstarch', 'Cornstarch', 'g', 454, '16 oz', 336, 'corn starch', { gPerMl: 0.54 }),
  r('baking-powder', 'Baking powder', 'g', 227, '8 oz', 309, 'baking powder', { gPerMl: 0.81 }),
  r('baking-soda', 'Baking soda', 'g', 454, '16 oz', 174, 'baking soda', { gPerMl: 0.97 }),
  r('vanilla-extract', 'Vanilla extract', 'ml', 59, '2 fl oz', 799, 'pure vanilla extract'),
  r('panko', 'Panko breadcrumbs', 'g', 227, '8 oz', 299, 'panko bread crumbs', { ...gluten, gPerMl: 0.25 }),
  r('chicken-bouillon', 'Chicken broth concentrate', 'g', 227, '8 oz jar', 699, 'better than bouillon roasted chicken base', { ...fridge, diet: 'meat', gPerMl: 1.2 }),
  r('vegetable-bouillon', 'Vegetable broth concentrate', 'g', 227, '8 oz jar', 699, 'better than bouillon vegetable base', { ...fridge, gPerMl: 1.2 }),

  // Cooking wine
  r('dry-white-wine', 'Dry white wine (cooking)', 'ml', 750, '750 ml', 999, 'sauvignon blanc dry white wine', { keeping: 'fridge', shelfLifeDays: 30 }),
  r('dry-sherry', 'Dry sherry', 'ml', 750, '750 ml', 1199, 'dry fino sherry', { keeping: 'fridge', shelfLifeDays: 60 }),
  r('dry-vermouth', 'Dry vermouth', 'ml', 375, '375 ml', 799, 'dry vermouth', { keeping: 'fridge', shelfLifeDays: 60 }),
  r('sake', 'Sake', 'ml', 300, '300 ml', 699, 'cooking sake', { keeping: 'fridge', shelfLifeDays: 60 }),
  r('beer', 'Lager beer', 'ml', 355, '12 fl oz bottle', 199, 'lager beer bottle', { ...gluten, staple: false, shelfLifeDays: 2 }),
  r('whole-grain-mustard', 'Whole-grain mustard', 'g', 227, '8 oz', 449, 'whole grain mustard', { ...fridge, gPerMl: 1.05 }),
  r('yellow-mustard', 'Yellow mustard', 'g', 397, '14 oz', 199, 'yellow mustard', { ...fridge, gPerMl: 1.05 }),
  r('horseradish', 'Prepared horseradish', 'g', 170, '6 oz jar', 349, 'prepared horseradish', { ...fridge, gPerMl: 1.0 }),
  r('pomegranate-molasses', 'Pomegranate molasses', 'ml', 300, '10 fl oz', 599, 'pomegranate molasses'),
  r('molasses', 'Molasses', 'ml', 355, '12 fl oz', 499, 'unsulphured molasses'),
  r('dry-red-wine', 'Dry red wine (cooking)', 'ml', 750, '750 ml', 999, 'cabernet sauvignon dry red wine', { keeping: 'fridge', shelfLifeDays: 30 }),
]
