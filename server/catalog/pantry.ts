import type { Allergen, Avoidable, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

const r = aisleRows('Pantry', { diet: 'vegan', keeping: 'shelf', shelfLifeDays: 180, staple: false })
const gluten: { allergens: Allergen[] } = { allergens: ['gluten'] }
// Cans are sold by weight with gPerCount = one can, so "1 (15-ounce) can" and "1½ cups" both convert.
// For drained beans gPerMl is scaled so 1½ cups ≈ one 15.5 oz can, the usual equivalence.
const opened = { keeping: 'fridge', shelfLifeDays: 5 } as const
const can = (g: number) => ({ ...opened, gPerCount: g })
const beans = { ...can(439), gPerMl: 1.2 }
const nuts = (gPerMl: number, allergens: Allergen[] = ['treeNuts']) => ({ allergens, shelfLifeDays: 90, gPerMl })
const olives: { avoid: Avoidable[]; keeping: 'fridge'; shelfLifeDays: number; gPerMl: number } = { avoid: ['olives'], keeping: 'fridge', shelfLifeDays: 30, gPerMl: 0.6 }

export const pantry: CatalogItem[] = [
  // Pasta
  r('spaghetti', 'Spaghetti', 'g', 454, '1 lb', 199, 'Spaghetti', 'spaghetti pasta 16 oz', gluten),
  r('linguine', 'Linguine', 'g', 454, '1 lb', 199, 'Linguine Pasta', 'linguine pasta 16 oz', gluten),
  r('fettuccine', 'Fettuccine', 'g', 454, '1 lb', 199, 'Fettuccine', 'fettuccine pasta 16 oz', gluten),
  r('penne', 'Penne', 'g', 454, '1 lb', 199, 'Penne Rigate', 'penne rigate pasta 16 oz', gluten),
  r('rigatoni', 'Rigatoni', 'g', 454, '1 lb', 199, 'Rigatoni', 'rigatoni pasta 16 oz', gluten),
  r('farfalle', 'Farfalle', 'g', 454, '1 lb', 199, 'Farfalle', 'farfalle bow tie pasta', gluten),
  r('short-pasta', 'Short pasta (fusilli, campanelle)', 'g', 454, '1 lb', 199, 'Penne Pasta', 'fusilli pasta 16 oz', gluten),
  r('elbow-macaroni', 'Elbow macaroni', 'g', 454, '1 lb', 179, 'Macaroni', 'elbow macaroni', { ...gluten, gPerMl: 0.45 }),
  r('orzo', 'Orzo', 'g', 454, '1 lb', 229, 'Couscous', 'orzo pasta', { ...gluten, gPerMl: 0.75 }),
  r('lasagna-noodles', 'Lasagna noodles', 'g', 454, '1 lb', 279, 'Lasagne Sheets', 'lasagna noodles', gluten),
  r('pappardelle', 'Egg pappardelle', 'g', 250, '8.8 oz', 449, 'Pappardelle Pasta', 'egg pappardelle pasta', { diet: 'vegetarian', allergens: ['gluten', 'eggs'] }),
  r('gnocchi', 'Potato gnocchi', 'g', 454, '1 lb', 349, 'Potatoes', 'shelf stable potato gnocchi', { ...gluten, keeping: 'fridge', shelfLifeDays: 5 }),
  r('couscous', 'Couscous', 'g', 283, '10 oz', 299, 'Couscous', 'plain couscous', { ...gluten, gPerMl: 0.73 }),
  r('pearl-couscous', 'Pearl couscous', 'g', 227, '8 oz', 349, 'Khus Khus', 'israeli pearl couscous', { ...gluten, gPerMl: 0.65 }),

  // Rice and grains (dry weight; recipes measure them by the cup)
  r('white-rice', 'Long-grain white rice', 'g', 907, '2 lb', 299, 'Rice', 'long grain white rice', { gPerMl: 0.85 }),
  r('jasmine-rice', 'Jasmine rice', 'g', 907, '2 lb', 449, 'Jasmine Rice', 'jasmine rice', { gPerMl: 0.85 }),
  r('basmati-rice', 'Basmati rice', 'g', 907, '2 lb', 499, 'Basmati Rice', 'basmati rice', { gPerMl: 0.82 }),
  r('brown-rice', 'Brown rice', 'g', 907, '2 lb', 299, 'Brown Rice', 'long grain brown rice', { gPerMl: 0.82 }),
  r('arborio-rice', 'Arborio rice', 'g', 454, '1 lb', 399, 'Paella Rice', 'arborio rice', { gPerMl: 0.88 }),
  r('sushi-rice', 'Short-grain sushi rice', 'g', 907, '2 lb', 599, 'Sushi Rice', 'short grain sushi rice', { gPerMl: 0.88 }),
  r('quinoa', 'Quinoa', 'g', 340, '12 oz', 499, 'Quinoa', 'white quinoa', { gPerMl: 0.72 }),
  r('farro', 'Farro', 'g', 454, '1 lb', 449, 'Mixed Grain', 'pearled farro', { ...gluten, gPerMl: 0.8 }),
  r('bulgur', 'Bulgur wheat', 'g', 454, '1 lb', 349, 'Bulgur Wheat', 'bulgur wheat', { ...gluten, gPerMl: 0.6 }),
  r('polenta', 'Polenta (coarse cornmeal)', 'g', 680, '24 oz', 349, 'Cornmeal', 'polenta corn grits', { gPerMl: 0.65 }),
  r('rolled-oats', 'Rolled oats', 'g', 510, '18 oz', 349, 'Rolled Oats', 'old fashioned rolled oats', { gPerMl: 0.38 }),

  // Noodles
  r('rice-noodles', 'Flat rice noodles', 'g', 397, '14 oz', 349, 'Flat Rice Noodles', 'pad thai flat rice noodles', {}),
  r('rice-vermicelli', 'Rice vermicelli', 'g', 227, '8 oz', 249, 'Rice Vermicelli', 'rice vermicelli noodles', {}),
  r('udon-noodles', 'Udon noodles', 'g', 600, '21 oz (3 packs)', 449, 'Udon Noodles', 'udon noodles', { ...gluten, gPerCount: 200 }),
  r('soba-noodles', 'Soba noodles', 'g', 255, '9.5 oz', 399, 'Noodles', 'buckwheat soba noodles', gluten),
  r('ramen-noodles', 'Ramen noodles', 'g', 283, '10 oz', 349, 'Noodles', 'dried ramen noodles', { ...gluten, gPerCount: 70 }),
  r('egg-noodles', 'Wide egg noodles', 'g', 340, '12 oz', 249, 'Egg Noodles', 'wide egg noodles', { diet: 'vegetarian', allergens: ['gluten', 'eggs'], gPerMl: 0.3 }),

  // Canned tomatoes
  r('whole-tomatoes', 'Whole peeled tomatoes', 'g', 794, '28 oz can', 249, 'Canned Tomatoes', 'whole peeled tomatoes 28 oz', { ...can(794), gPerMl: 1.03 }),
  r('crushed-tomatoes', 'Crushed tomatoes', 'g', 794, '28 oz can', 229, 'Chopped Tomatoes', 'crushed tomatoes 28 oz', { ...can(794), gPerMl: 1.05 }),
  r('diced-tomatoes', 'Diced tomatoes', 'g', 411, '14.5 oz can', 149, 'Diced Tomatoes', 'diced tomatoes 14.5 oz', { ...can(411), gPerMl: 1.03 }),
  r('fire-roasted-tomatoes', 'Fire-roasted diced tomatoes', 'g', 411, '14.5 oz can', 199, 'Tinned Tomatos', 'fire roasted diced tomatoes', { ...can(411), gPerMl: 1.03 }),
  r('tomato-paste', 'Tomato paste', 'g', 170, '6 oz can', 129, 'Tomato Puree', 'tomato paste 6 oz', { ...can(170), gPerMl: 1.1 }),
  r('passata', 'Tomato passata', 'g', 680, '24 oz jar', 399, 'Passata', 'strained tomatoes passata', { ...can(680), gPerMl: 1.03 }),
  r('marinara', 'Marinara sauce', 'g', 680, '24 oz jar', 449, 'Tomato Sauce', 'marinara pasta sauce', { ...can(680), gPerMl: 1.03 }),
  r('sun-dried-tomatoes', 'Sun-dried tomatoes in oil', 'g', 241, '8.5 oz jar', 549, 'Sun-Dried Tomatoes', 'sun dried tomatoes in olive oil', { keeping: 'fridge', shelfLifeDays: 30, gPerMl: 0.6 }),

  // Beans and legumes
  r('chickpeas', 'Chickpeas', 'g', 439, '15.5 oz can', 129, 'Chickpeas', 'canned chickpeas garbanzo beans', beans),
  r('black-beans', 'Black beans', 'g', 439, '15.5 oz can', 129, 'Black Beans', 'canned black beans', beans),
  r('cannellini-beans', 'Cannellini beans', 'g', 439, '15.5 oz can', 149, 'Cannellini Beans', 'canned cannellini beans', beans),
  r('kidney-beans', 'Kidney beans', 'g', 439, '15.5 oz can', 129, 'Kidney Beans', 'canned dark red kidney beans', beans),
  r('pinto-beans', 'Pinto beans', 'g', 439, '15.5 oz can', 129, 'Pinto Beans', 'canned pinto beans', beans),
  r('butter-beans', 'Butter beans', 'g', 439, '15.5 oz can', 169, 'Butter Beans', 'canned butter beans', beans),
  r('refried-beans', 'Refried beans', 'g', 454, '16 oz can', 199, 'Refried Beans', 'refried beans', { ...can(454), gPerMl: 1.05 }),
  r('red-lentils', 'Red lentils', 'g', 454, '1 lb', 299, 'Lentils', 'red split lentils', { gPerMl: 0.8 }),
  r('brown-lentils', 'Brown lentils', 'g', 454, '1 lb', 199, 'Brown Lentils', 'dry brown lentils', { gPerMl: 0.8 }),

  // Canned fish, coconut and other cans
  r('canned-tuna', 'Canned tuna', 'g', 142, '5 oz can', 179, 'Tuna', 'solid white albacore tuna in water', { ...can(142), diet: 'fish', allergens: ['fish'], avoid: ['seafood'] }),
  r('anchovies', 'Anchovy fillets', 'g', 56, '2 oz tin', 349, 'Anchovy Fillet', 'anchovy fillets in olive oil', { diet: 'fish', allergens: ['fish'], avoid: ['seafood'], keeping: 'fridge', shelfLifeDays: 30, gPerCount: 4 }),
  r('coconut-milk', 'Coconut milk', 'g', 400, '13.5 fl oz can', 249, 'Coconut Milk', 'full fat coconut milk can', { ...can(400), avoid: ['coconut'], gPerMl: 1.0 }),
  r('coconut-cream', 'Coconut cream', 'g', 400, '13.5 fl oz can', 299, 'Coconut Cream', 'coconut cream can', { ...can(400), avoid: ['coconut'], gPerMl: 1.0 }),
  r('chipotles-in-adobo', 'Chipotle peppers in adobo', 'g', 198, '7 oz can', 249, 'Ancho Chillies', 'chipotle peppers in adobo sauce', { avoid: ['spicy'], keeping: 'fridge', shelfLifeDays: 30, gPerCount: 15, gPerMl: 1.0 }),
  r('green-chiles', 'Diced green chiles', 'g', 113, '4 oz can', 149, 'Green Chilli', 'diced green chiles can', { ...can(113), gPerMl: 1.0 }),
  r('roasted-red-peppers', 'Roasted red peppers', 'g', 340, '12 oz jar', 399, 'Roasted pepper', 'roasted red peppers jar', { keeping: 'fridge', shelfLifeDays: 14, gPerCount: 70, gPerMl: 0.9 }),
  r('kalamata-olives', 'Kalamata olives, pitted', 'g', 170, '6 oz jar', 449, 'Pitted Black Olives', 'pitted kalamata olives', olives),
  r('green-olives', 'Castelvetrano olives', 'g', 170, '6 oz jar', 499, 'Green Olives', 'castelvetrano green olives', olives),
  r('dried-porcini', 'Dried porcini mushrooms', 'g', 28, '1 oz', 599, 'Wild Mushrooms', 'dried porcini mushrooms', { avoid: ['mushrooms'], shelfLifeDays: 365 }),

  // Broth (cartons; freeze leftovers)
  r('chicken-broth', 'Chicken broth', 'ml', 946, '32 fl oz carton', 299, 'Chicken Stock', 'low sodium chicken broth 32 oz', { diet: 'meat', keeping: 'freezer', shelfLifeDays: 90 }),
  r('vegetable-broth', 'Vegetable broth', 'ml', 946, '32 fl oz carton', 299, 'Vegetable Stock', 'low sodium vegetable broth 32 oz', { keeping: 'freezer', shelfLifeDays: 90 }),
  r('beef-broth', 'Beef broth', 'ml', 946, '32 fl oz carton', 329, 'Beef Stock', 'low sodium beef broth 32 oz', { diet: 'meat', avoid: ['beef'], keeping: 'freezer', shelfLifeDays: 90 }),
  r('clam-juice', 'Clam juice', 'ml', 236, '8 fl oz bottle', 299, 'Fish Stock', 'bottled clam juice', { diet: 'fish', allergens: ['shellfish'], avoid: ['seafood'], keeping: 'freezer', shelfLifeDays: 90 }),

  // Nuts, seeds, dried fruit
  r('almonds', 'Whole almonds', 'g', 340, '12 oz', 699, 'Almonds', 'whole raw almonds', nuts(0.6)),
  r('sliced-almonds', 'Sliced almonds', 'g', 170, '6 oz', 499, 'Flaked Almonds', 'sliced almonds', nuts(0.4)),
  r('walnuts', 'Walnuts', 'g', 227, '8 oz', 549, 'Walnuts', 'walnut halves and pieces', nuts(0.5)),
  r('pine-nuts', 'Pine nuts', 'g', 113, '4 oz', 899, 'Pine Nuts', 'pine nuts', nuts(0.6)),
  r('cashews', 'Cashews', 'g', 227, '8 oz', 699, 'Cashew Nuts', 'roasted unsalted cashews', nuts(0.55)),
  r('peanuts', 'Roasted peanuts', 'g', 454, '16 oz', 399, 'Roasted Peanut', 'dry roasted unsalted peanuts', nuts(0.6, ['peanuts'])),
  r('pistachios', 'Shelled pistachios', 'g', 170, '6 oz', 899, 'Unsalted Pistachio', 'shelled pistachios', nuts(0.55)),
  r('pepitas', 'Pepitas (pumpkin seeds)', 'g', 227, '8 oz', 499, 'Seeds', 'roasted pepitas pumpkin seeds', nuts(0.55, [])),
  r('dates', 'Medjool dates', 'g', 227, '8 oz', 499, 'Medjool Dates', 'pitted medjool dates', { shelfLifeDays: 90, gPerCount: 24 }),
  r('dried-cranberries', 'Dried cranberries', 'g', 170, '6 oz', 349, 'Dried cranberries', 'sweetened dried cranberries', { shelfLifeDays: 180, gPerMl: 0.5 }),
  r('raisins', 'Raisins', 'g', 340, '12 oz', 349, 'Raisins', 'seedless raisins', { shelfLifeDays: 180, gPerMl: 0.6 }),
  r('dried-apricots', 'Dried apricots', 'g', 170, '6 oz', 449, 'Dried Apricots', 'dried apricots', { shelfLifeDays: 180, gPerMl: 0.55, gPerCount: 8 }),
  r('pecans', 'Pecans', 'g', 170, '6 oz', 649, 'Pecan Nuts', 'pecan halves', nuts(0.45)),
  r('unsweetened-coconut', 'Unsweetened shredded coconut', 'g', 198, '7 oz', 399, 'Desiccated Coconut', 'unsweetened shredded coconut', { avoid: ['coconut'], shelfLifeDays: 180, gPerMl: 0.35 }),
  r('black-olives', 'Black olives, pitted', 'g', 170, '6 oz can', 249, 'Black Olives', 'pitted ripe black olives', olives),
  r('artichoke-hearts', 'Artichoke hearts', 'g', 396, '14 oz can', 349, 'Artichoke', 'artichoke hearts in water', { ...can(396), gPerMl: 0.7 }),
  r('tamarind-paste', 'Tamarind paste', 'g', 227, '8 oz jar', 399, 'Tamarind Paste', 'tamarind paste concentrate', { keeping: 'fridge', shelfLifeDays: 180, gPerMl: 1.2 }),
  r('nutritional-yeast', 'Nutritional yeast', 'g', 142, '5 oz', 699, 'Yeast', 'nutritional yeast flakes', { shelfLifeDays: 365, gPerMl: 0.2 }),
  r('pearl-barley', 'Pearl barley', 'g', 454, '1 lb', 249, 'Barley', 'pearl barley', { ...gluten, shelfLifeDays: 365, gPerMl: 0.85 }),
]
