import type { Allergen, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

// Staples: bought once, kept for weeks. Thick sauces and pastes are sold by net weight with gPerMl.
const r = aisleRows('Oils, sauces & staples', { diet: 'vegan', keeping: 'shelf', shelfLifeDays: 365, staple: true })
const fridge = { keeping: 'fridge', shelfLifeDays: 180 } as const
const spicyFridge = { ...fridge, avoid: ['spicy'] } satisfies Partial<CatalogItem>
const gluten: { allergens: Allergen[] } = { allergens: ['gluten'] }

export const oilsSauces: CatalogItem[] = [
  // Oils and fats
  r('olive-oil', 'Extra-virgin olive oil', 'ml', 1000, '33.8 fl oz', 1299, 'Extra Virgin Olive Oil', 'extra virgin olive oil', { gPerMl: 0.91 }),
  r('vegetable-oil', 'Neutral oil (vegetable or canola)', 'ml', 1420, '48 fl oz', 499, 'Vegetable Oil', 'vegetable oil 48 oz', { gPerMl: 0.91 }),
  r('sesame-oil', 'Toasted sesame oil', 'ml', 207, '7 fl oz', 499, 'Sesame Seed Oil', 'toasted sesame oil', { allergens: ['sesame'] }),
  r('ghee', 'Ghee', 'g', 213, '7.5 oz jar', 899, 'Ghee', 'ghee clarified butter', { diet: 'vegetarian', allergens: ['dairy'], gPerMl: 0.9 }),

  // Vinegars
  r('apple-cider-vinegar', 'Apple cider vinegar', 'ml', 473, '16 fl oz', 349, 'Apple Cider Vinegar', 'apple cider vinegar'),
  r('balsamic-vinegar', 'Balsamic vinegar', 'ml', 500, '16.9 fl oz', 539, 'Balsamic Vinegar', 'balsamic vinegar of modena'),
  r('red-wine-vinegar', 'Red wine vinegar', 'ml', 473, '16 fl oz', 349, 'Red Wine Vinegar', 'red wine vinegar'),
  r('white-wine-vinegar', 'White wine vinegar', 'ml', 473, '16 fl oz', 349, 'White Wine Vinegar', 'white wine vinegar'),
  r('rice-vinegar', 'Rice vinegar', 'ml', 355, '12 fl oz', 349, 'Rice Vinegar', 'unseasoned rice vinegar'),
  r('white-vinegar', 'Distilled white vinegar', 'ml', 946, '32 fl oz', 249, 'White Vinegar', 'distilled white vinegar'),
  r('sherry-vinegar', 'Sherry vinegar', 'ml', 375, '12.7 fl oz', 599, 'Sherry vinegar', 'sherry vinegar'),

  // Asian sauces and pastes
  r('soy-sauce', 'Soy sauce', 'ml', 444, '15 fl oz', 449, 'Soy Sauce', 'soy sauce', { allergens: ['soy', 'gluten'] }),
  r('fish-sauce', 'Fish sauce', 'ml', 296, '10 fl oz', 449, 'Fish Sauce', 'thai fish sauce', { diet: 'fish', allergens: ['fish'], avoid: ['seafood'] }),
  r('oyster-sauce', 'Oyster sauce', 'ml', 266, '9 fl oz', 349, 'Oyster Sauce', 'oyster flavored sauce', { ...fridge, diet: 'fish', allergens: ['shellfish', 'gluten', 'soy'], avoid: ['seafood'] }),
  r('hoisin-sauce', 'Hoisin sauce', 'g', 240, '8.5 oz', 349, 'Hoisin Sauce', 'hoisin sauce', { ...fridge, allergens: ['soy', 'gluten', 'sesame'], gPerMl: 1.2 }),
  r('mirin', 'Mirin', 'ml', 296, '10 fl oz', 449, 'Mirin', 'mirin sweet rice cooking wine'),
  r('shaoxing-wine', 'Shaoxing wine', 'ml', 750, '25.4 fl oz', 499, 'Shaoxing Wine', 'shaoxing rice cooking wine', gluten),
  r('gochujang', 'Gochujang', 'g', 500, '17.6 oz', 699, 'Gochujang', 'gochujang korean chili paste', { ...spicyFridge, allergens: ['soy', 'gluten'], gPerMl: 1.2 }),
  r('miso', 'White miso', 'g', 397, '14 oz', 699, 'Mung Bean Paste', 'white shiro miso paste', { ...fridge, allergens: ['soy'], gPerMl: 1.15 }),
  r('sriracha', 'Sriracha', 'g', 482, '17 oz', 449, 'Sriracha', 'sriracha hot chili sauce', { ...spicyFridge, gPerMl: 1.1 }),
  r('chili-crisp', 'Chili crisp', 'g', 210, '7.4 oz', 549, 'Thai Chilli Jam', 'chili crisp oil', { avoid: ['spicy'], allergens: ['soy'], gPerMl: 0.95 }),
  r('red-curry-paste', 'Thai red curry paste', 'g', 113, '4 oz', 399, 'Thai Red Curry Paste', 'thai red curry paste', { ...spicyFridge, gPerMl: 1.1 }),
  r('green-curry-paste', 'Thai green curry paste', 'g', 113, '4 oz', 399, 'Thai Green Curry Paste', 'thai green curry paste', { ...spicyFridge, gPerMl: 1.1 }),

  // Other sauces and spreads
  r('hot-sauce', 'Hot sauce', 'ml', 177, '6 fl oz', 299, 'Hotsauce', 'louisiana hot sauce', { avoid: ['spicy'] }),
  r('harissa', 'Harissa', 'g', 283, '10 oz jar', 599, 'Harissa Spice', 'harissa paste', { ...spicyFridge, gPerMl: 1.0 }),
  r('tahini', 'Tahini', 'g', 454, '16 oz', 799, 'Tahini', 'tahini sesame paste', { allergens: ['sesame'], gPerMl: 0.95 }),
  r('peanut-butter', 'Peanut butter', 'g', 454, '16 oz', 349, 'Peanut Butter', 'creamy peanut butter', { allergens: ['peanuts'], gPerMl: 1.08 }),
  r('dijon-mustard', 'Dijon mustard', 'g', 227, '8 oz', 349, 'Dijon Mustard', 'dijon mustard', { ...fridge, gPerMl: 1.05 }),
  r('mayonnaise', 'Mayonnaise', 'ml', 887, '30 fl oz', 599, 'Mayonnaise', 'real mayonnaise', { ...fridge, diet: 'vegetarian', allergens: ['eggs'], shelfLifeDays: 60 }),
  r('ketchup', 'Ketchup', 'g', 567, '20 oz', 349, 'Tomato Ketchup', 'tomato ketchup', { ...fridge, gPerMl: 1.15 }),
  r('worcestershire', 'Worcestershire sauce', 'ml', 296, '10 fl oz', 349, 'Worcestershire Sauce', 'worcestershire sauce', { diet: 'fish', allergens: ['fish'] }),
  r('bbq-sauce', 'BBQ sauce', 'g', 510, '18 oz', 349, 'Barbeque Sauce', 'barbecue sauce', { ...fridge, gPerMl: 1.2 }),
  r('capers', 'Capers', 'g', 100, '3.5 oz jar', 349, 'Capers', 'nonpareil capers', { ...fridge, gPerMl: 0.6 }),
  r('salsa', 'Salsa', 'g', 454, '16 oz jar', 399, 'Salsa', 'medium chunky salsa', { keeping: 'fridge', shelfLifeDays: 14, staple: false, gPerMl: 1.05 }),

  // Sweeteners
  r('honey', 'Honey', 'g', 340, '12 oz', 549, 'Honey', 'clover honey', { diet: 'vegetarian', gPerMl: 1.42 }),
  r('maple-syrup', 'Maple syrup', 'ml', 355, '12 fl oz', 899, 'Maple Syrup', 'pure maple syrup', { keeping: 'fridge', shelfLifeDays: 365 }),
  r('sugar', 'Granulated sugar', 'g', 1814, '4 lb', 399, 'Sugar', 'granulated white sugar', { gPerMl: 0.85 }),
  r('brown-sugar', 'Brown sugar', 'g', 907, '2 lb', 349, 'Brown Sugar', 'light brown sugar', { gPerMl: 0.9 }),

  // Baking and coatings
  r('flour', 'All-purpose flour', 'g', 2268, '5 lb', 399, 'All purpose flour', 'all purpose flour', { ...gluten, gPerMl: 0.53 }),
  r('cornstarch', 'Cornstarch', 'g', 454, '16 oz', 336, 'Cornstarch', 'corn starch', { gPerMl: 0.54 }),
  r('baking-powder', 'Baking powder', 'g', 227, '8 oz', 309, 'Baking Powder', 'baking powder', { gPerMl: 0.81 }),
  r('baking-soda', 'Baking soda', 'g', 454, '16 oz', 174, 'Bicarbonate Of Soda', 'baking soda', { gPerMl: 0.97 }),
  r('vanilla-extract', 'Vanilla extract', 'ml', 59, '2 fl oz', 799, 'Vanilla Extract', 'pure vanilla extract'),
  r('panko', 'Panko breadcrumbs', 'g', 227, '8 oz', 299, 'Breadcrumbs', 'panko bread crumbs', { ...gluten, gPerMl: 0.25 }),
  r('chicken-bouillon', 'Chicken broth concentrate', 'g', 227, '8 oz jar', 699, 'Chicken Stock Concentrate', 'better than bouillon roasted chicken base', { ...fridge, diet: 'meat', gPerMl: 1.2 }),
  r('vegetable-bouillon', 'Vegetable broth concentrate', 'g', 227, '8 oz jar', 699, 'Vegetable Stock Cube', 'better than bouillon vegetable base', { ...fridge, gPerMl: 1.2 }),

  // Cooking wine
  r('dry-white-wine', 'Dry white wine (cooking)', 'ml', 750, '750 ml', 999, 'Dry White Wine', 'sauvignon blanc dry white wine', { keeping: 'fridge', shelfLifeDays: 30 }),
  r('dry-sherry', 'Dry sherry', 'ml', 750, '750 ml', 1199, 'Sherry', 'dry fino sherry', { keeping: 'fridge', shelfLifeDays: 60 }),
  r('dry-vermouth', 'Dry vermouth', 'ml', 375, '375 ml', 799, 'White Wine', 'dry vermouth', { keeping: 'fridge', shelfLifeDays: 60 }),
  r('sake', 'Sake', 'ml', 300, '300 ml', 699, 'Sake', 'cooking sake', { keeping: 'fridge', shelfLifeDays: 60 }),
  r('beer', 'Lager beer', 'ml', 355, '12 fl oz bottle', 199, 'Beer', 'lager beer bottle', { ...gluten, staple: false, shelfLifeDays: 2 }),
  r('whole-grain-mustard', 'Whole-grain mustard', 'g', 227, '8 oz', 449, 'Wholegrain Mustard', 'whole grain mustard', { ...fridge, gPerMl: 1.05 }),
  r('yellow-mustard', 'Yellow mustard', 'g', 397, '14 oz', 199, 'Mustard', 'yellow mustard', { ...fridge, gPerMl: 1.05 }),
  r('horseradish', 'Prepared horseradish', 'g', 170, '6 oz jar', 349, 'Horseradish', 'prepared horseradish', { ...fridge, gPerMl: 1.0 }),
  r('pomegranate-molasses', 'Pomegranate molasses', 'ml', 300, '10 fl oz', 599, 'Pomegranate Molasses', 'pomegranate molasses'),
  r('molasses', 'Molasses', 'ml', 355, '12 fl oz', 499, 'Molasses', 'unsulphured molasses'),
  r('dry-red-wine', 'Dry red wine (cooking)', 'ml', 750, '750 ml', 999, 'Red Wine', 'cabernet sauvignon dry red wine', { keeping: 'fridge', shelfLifeDays: 30 }),
]
