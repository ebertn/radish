// Radish's own simple sides: the rice, bread, salad or seared tofu a main needs to become a dinner.
// They're short enough to write by hand and are priced from the catalog like any recipe.
import type { Recipe, RecipeIngredient, Step } from '../shared/domain.ts'
import type { Family } from './meals.ts'
import { catalogById } from './catalog.ts'
import { deriveAllergens, deriveAvoid, deriveDiet, deriveEquipment, deriveStyles } from './recipes/derive.ts'

export interface Basic {
  recipe: Recipe
  short: string // "Rice": the label on its steps in a combined dinner
  families: Partial<Record<Family, number>> // the cuisines it suits; empty goes with anything
  answers: string[] // words in NYT's "serve with" advice that this basic is
}

// [item, kitchen amount per serving, unit, display name]; the base-unit quantity comes from the catalog.
type Line = [string, number | null, string, string]

const TO_BASE: Record<string, (item: { unit: string; gPerMl?: number; gPerCount?: number }) => number> = {
  g: () => 1,
  oz: () => 28.35,
  cup: (i) => (i.unit === 'ml' ? 240 : 240 * (i.gPerMl ?? 1)),
  tbsp: (i) => (i.unit === 'ml' ? 15 : 15 * (i.gPerMl ?? 1)),
  tsp: (i) => (i.unit === 'ml' ? 5 : 5 * (i.gPerMl ?? 1)),
  '': () => 1,
  wedge: () => 0.125, // of a counted lemon or lime
}

function line([itemId, amount, unit, name]: Line): RecipeIngredient {
  const item = catalogById.get(itemId)
  if (!item) throw new Error(`basics: no catalog item ${itemId}`)
  const qtyPerServing = amount === null ? 0 : amount * (unit === '' && item.unit === 'g' ? (item.gPerCount ?? 1) : TO_BASE[unit]!(item))
  const shown = amount === null ? '' : `${amount} ${unit} `
  return { raw: `${shown}${name}`.trim(), name, amount, unit, itemId, qtyPerServing }
}

const step = (verb: string, text: string, minutes?: number): Step => ({ verb, text, timer: minutes ? { minMinutes: minutes, maxMinutes: minutes } : null })

function basic(
  id: string,
  title: string,
  short: string,
  minutes: number,
  families: Basic['families'],
  answers: string[],
  lines: Line[],
  steps: Step[],
): Basic {
  const ingredients = lines.map(line)
  const items = ingredients.map((i) => catalogById.get(i.itemId!)!)
  const instructions = steps.map((s) => `${s.verb} ${s.text}`).join('\n')
  const phases = [{ title: short, minutes, steps }]
  const avoid = deriveAvoid(items)
  const recipe: Recipe = {
    id: `basic-${id}`,
    url: '',
    title,
    image: `/sides/${id}.webp`,
    rating: 4.5,
    ratingCount: 0,
    published: '2026-01-01',
    totalMinutes: minutes,
    prepMinutes: null,
    cookMinutes: null,
    cuisine: '',
    servings: 1,
    ingredients,
    phases,
    equipment: deriveEquipment(instructions),
    diet: deriveDiet(ingredients, items),
    allergens: deriveAllergens(items),
    avoid,
    styles: deriveStyles({ ingredients, items, instructions, phases, totalMinutes: minutes, cuisine: '', keywords: '', nutrition: { protein: null, carbs: null } }),
    difficulty: 'Easy',
    cleanup: 'Easy',
    kidFriendly: !avoid.includes('spicy'),
    macros: macrosFor(id),
    course: 'basic',
    serveWith: [],
    sides: [],
    roundness: 0,
  }
  return { recipe, short, families, answers }
}

// Per serving, estimated from USDA values for the amounts below, lightly salted:
// [calories, protein g, carbs g, fat g, fiber g, saturated fat g, sodium mg].
const MACROS: Record<string, [number, number, number, number, number, number, number]> = {
  'jasmine-rice': [225, 4, 50, 0, 1, 0, 150], 'basmati-rice': [260, 5, 50, 6, 1, 3, 200], 'crusty-bread': [230, 6, 36, 7, 2, 1, 380],
  tortillas: [160, 4, 33, 2, 3, 0, 200], 'roast-potatoes': [270, 4, 36, 14, 4, 2, 300], couscous: [330, 8, 44, 14, 3, 2, 250],
  naan: [260, 9, 45, 5, 2, 1, 420], pita: [165, 5, 33, 1, 1, 0, 320], 'egg-noodles': [270, 8, 40, 7, 2, 4, 220],
  'green-salad': [135, 1, 3, 14, 1, 2, 150], 'arugula-salad': [165, 4, 3, 16, 1, 3, 200], 'roast-broccoli': [170, 4, 10, 14, 4, 2, 250],
  'garlicky-spinach': [135, 3, 4, 14, 3, 2, 250], 'cucumber-salad': [45, 2, 6, 2, 1, 0, 300], 'green-beans': [160, 2, 9, 14, 4, 2, 220],
  'lime-slaw': [150, 1, 8, 14, 3, 2, 200], 'bok-choy': [70, 3, 5, 5, 2, 1, 350], 'cucumber-tomato': [155, 2, 8, 14, 2, 2, 200],
  'fried-eggs': [260, 13, 1, 23, 0, 6, 300], 'seared-tofu': [230, 12, 6, 18, 2, 2, 350], 'crispy-chickpeas': [260, 9, 26, 15, 7, 2, 350],
  'garlic-shrimp': [160, 23, 1, 7, 0, 1, 550], 'chicken-cutlets': [330, 38, 6, 17, 0, 3, 400], 'white-beans': [240, 9, 23, 14, 6, 2, 320],
}

function macrosFor(id: string) {
  const m = MACROS[id]
  if (!m) return null
  const [calories, protein, carbs, fat, fiber, satFat, sodium] = m
  return { calories, protein, carbs, fat, fiber, satFat, sodium }
}

const salt: Line = ['kosher-salt', null, '', 'Kosher salt']
const oil: Line = ['olive-oil', 1, 'tbsp', 'Olive oil']

export const BASICS: Basic[] = [
  // ---------- Starch ----------
  basic('jasmine-rice', 'Steamed jasmine rice', 'Rice', 25, { eastAsian: 1, southeastAsian: 1, latin: 0.4, southAsian: 0.4 }, ['rice', 'jasmine rice', 'white rice', 'steamed rice'],
    [['jasmine-rice', 0.33, 'cup', 'Jasmine rice'], salt],
    [step('Rinse', 'the rice in a sieve until the water runs clear.'), step('Simmer', 'with 1½ times as much water and a pinch of salt, covered, over low heat.', 15), step('Rest', 'off the heat, still covered, then fluff with a fork.', 10)]),
  basic('basmati-rice', 'Fluffy basmati rice', 'Rice', 25, { southAsian: 1, middleEastern: 0.8 }, ['rice', 'basmati', 'basmati rice'],
    [['basmati-rice', 0.33, 'cup', 'Basmati rice'], ['butter', 0.5, 'tbsp', 'Butter'], salt],
    [step('Rinse', 'the rice until the water runs clear.'), step('Simmer', 'with 1½ times as much water, the butter and a pinch of salt, covered, over low heat.', 15), step('Rest', 'off the heat, covered, then fluff.', 10)]),
  basic('crusty-bread', 'Warm crusty bread', 'Bread', 10, { italian: 1, mediterranean: 0.8, american: 0.6 }, ['bread', 'crusty bread', 'baguette', 'toast'],
    [['baguette', 70, 'g', 'Baguette'], ['butter', 0.5, 'tbsp', 'Butter']],
    [step('Warm', 'the baguette in a 350-degree oven until the crust crackles.', 8), step('Slice', 'and serve with soft butter.')]),
  basic('tortillas', 'Warm corn tortillas', 'Tortillas', 5, { latin: 1 }, ['tortillas', 'corn tortillas', 'warm tortillas'],
    [['corn-tortillas', 3, '', 'Corn tortillas']],
    [step('Char', 'the tortillas one at a time in a dry skillet or over a gas flame, about 30 seconds a side.'), step('Stack', 'in a clean towel to keep warm.')]),
  basic('roast-potatoes', 'Crispy roasted potatoes', 'Potatoes', 40, { american: 1, mediterranean: 0.6, italian: 0.5 }, ['potatoes', 'roasted potatoes', 'potato'],
    [['yukon-gold-potato', 200, 'g', 'Yukon Gold potatoes'], oil, salt],
    [step('Heat', 'the oven to 425 degrees.'), step('Cut', 'the potatoes into 1-inch chunks and toss with the oil and salt on a sheet pan.'), step('Roast', 'until deeply golden, turning once halfway.', 35)]),
  basic('couscous', 'Lemony couscous', 'Couscous', 10, { middleEastern: 1, mediterranean: 0.8 }, ['couscous'],
    [['couscous', 0.33, 'cup', 'Couscous'], ['lemon', 0.25, '', 'Lemon'], oil, salt],
    [step('Pour', 'an equal amount of boiling salted water over the couscous, cover and let stand.', 5), step('Fluff', 'with a fork, the oil and a squeeze of lemon.')]),
  basic('naan', 'Warm naan', 'Naan', 5, { southAsian: 1 }, ['naan', 'roti', 'flatbread', 'chapati'],
    [['naan', 1, '', 'Naan']],
    [step('Warm', 'the naan in a dry skillet until puffed and spotty, about 1 minute a side.')]),
  basic('pita', 'Warm pita', 'Pita', 5, { middleEastern: 1, mediterranean: 0.6 }, ['pita', 'flatbread', 'pita bread'],
    [['pita', 1, '', 'Pita']],
    [step('Warm', 'the pita in a dry skillet or straight over a gas flame until soft and charred in spots.')]),
  basic('egg-noodles', 'Buttered egg noodles', 'Noodles', 15, { american: 1 }, ['egg noodles', 'noodles', 'buttered noodles'],
    [['egg-noodles', 2, 'oz', 'Wide egg noodles'], ['butter', 0.5, 'tbsp', 'Butter'], salt],
    [step('Boil', 'the noodles in salted water until tender.', 7), step('Toss', 'with the butter and a little cooking water.')]),

  // ---------- Vegetables ----------
  basic('green-salad', 'Simple green salad', 'Salad', 5, {}, ['salad', 'green salad', 'greens', 'simple salad', 'leafy salad'],
    [['mixed-greens', 1.5, 'oz', 'Mixed greens'], oil, ['red-wine-vinegar', 1, 'tsp', 'Red wine vinegar'], ['dijon-mustard', 0.25, 'tsp', 'Dijon mustard'], salt],
    [step('Whisk', 'the vinegar, mustard and a pinch of salt, then the oil.'), step('Toss', 'the greens with the dressing right before eating.')]),
  basic('arugula-salad', 'Arugula with lemon and Parmesan', 'Salad', 5, { italian: 1, mediterranean: 0.7 }, ['salad', 'arugula', 'arugula salad', 'greens'],
    [['arugula', 1.5, 'oz', 'Baby arugula'], ['lemon', 0.25, '', 'Lemon'], oil, ['parmesan', 0.25, 'oz', 'Parmesan'], salt],
    [step('Toss', 'the arugula with the oil, a squeeze of lemon and a pinch of salt.'), step('Shave', 'Parmesan over the top.')]),
  basic('roast-broccoli', 'Roasted broccoli', 'Broccoli', 25, { italian: 0.5, american: 0.6 }, ['broccoli', 'roasted vegetables', 'vegetables', 'a vegetable'],
    [['broccoli', 150, 'g', 'Broccoli'], oil, ['red-pepper-flakes', 0.125, 'tsp', 'Red pepper flakes'], salt],
    [step('Heat', 'the oven to 425 degrees.'), step('Toss', 'the florets with the oil, salt and pepper flakes on a sheet pan.'), step('Roast', 'until browned at the edges.', 20)]),
  basic('garlicky-spinach', 'Garlicky sautéed spinach', 'Spinach', 10, { italian: 0.7, mediterranean: 0.7, american: 0.4 }, ['spinach', 'greens', 'sautéed greens', 'wilted greens'],
    [['spinach', 4, 'oz', 'Baby spinach'], ['garlic', 1, '', 'Garlic clove'], oil, salt],
    [step('Sizzle', 'the sliced garlic in the oil until fragrant.', 1), step('Wilt', 'the spinach in handfuls, tossing, then salt it.', 3)]),
  basic('cucumber-salad', 'Smashed cucumber salad', 'Cucumbers', 10, { eastAsian: 1, southeastAsian: 0.5 }, ['cucumber', 'cucumbers', 'cucumber salad'],
    [['persian-cucumber', 1.5, '', 'Persian cucumbers'], ['rice-vinegar', 2, 'tsp', 'Rice vinegar'], ['soy-sauce', 1, 'tsp', 'Soy sauce'], ['sesame-oil', 0.5, 'tsp', 'Toasted sesame oil'], ['garlic', 0.5, '', 'Garlic clove']],
    [step('Smash', 'the cucumbers with the side of a knife and break into bite-size pieces.'), step('Toss', 'with the vinegar, soy sauce, sesame oil and grated garlic.')]),
  basic('green-beans', 'Blistered green beans', 'Green beans', 12, { american: 0.5, mediterranean: 0.4 }, ['green beans', 'vegetables', 'a vegetable'],
    [['green-beans', 120, 'g', 'Green beans'], oil, ['lemon', 0.125, '', 'Lemon'], salt],
    [step('Blister', 'the beans in the oil in a hot skillet, tossing now and then.', 8), step('Finish', 'with salt and a squeeze of lemon.')]),
  basic('lime-slaw', 'Lime and cilantro slaw', 'Slaw', 10, { latin: 1 }, ['slaw', 'cabbage', 'coleslaw'],
    [['green-cabbage', 100, 'g', 'Green cabbage'], ['lime', 0.5, '', 'Lime'], ['cilantro', 0.1, '', 'Cilantro'], oil, salt],
    [step('Shred', 'the cabbage as thin as you can.'), step('Toss', 'with lime juice, oil, salt and chopped cilantro.')]),
  basic('bok-choy', 'Garlic bok choy', 'Bok choy', 10, { eastAsian: 1, southeastAsian: 0.6 }, ['bok choy', 'greens', 'stir-fried greens'],
    [['bok-choy', 150, 'g', 'Bok choy'], ['garlic', 1, '', 'Garlic clove'], ['soy-sauce', 1, 'tsp', 'Soy sauce'], ['vegetable-oil', 1, 'tsp', 'Neutral oil']],
    [step('Stir-fry', 'the garlic in the oil for a few seconds, then the halved bok choy.', 3), step('Splash', 'in the soy sauce and a spoonful of water and cover until tender.', 2)]),
  basic('cucumber-tomato', 'Cucumber-tomato salad', 'Salad', 10, { middleEastern: 1, mediterranean: 1, southAsian: 0.6 }, ['salad', 'tomato salad', 'cucumber salad', 'chopped salad'],
    [['persian-cucumber', 1, '', 'Persian cucumber'], ['cherry-tomatoes', 3, 'oz', 'Cherry tomatoes'], ['red-onion', 0.25, 'oz', 'Red onion'], ['lemon', 0.25, '', 'Lemon'], oil, salt],
    [step('Chop', 'the cucumber, halve the tomatoes and slice the onion thin.'), step('Dress', 'with lemon, oil and salt.')]),

  // ---------- Protein ----------
  basic('fried-eggs', 'Crispy fried eggs', 'Eggs', 6, { eastAsian: 0.6, southeastAsian: 0.6, latin: 0.5, italian: 0.4, american: 0.6 }, ['egg', 'fried egg', 'an egg', 'eggs'],
    [['eggs', 2, '', 'Large eggs'], oil, salt],
    [step('Heat', 'the oil in a skillet until shimmering.'), step('Fry', 'the eggs until the edges are lacy and brown and the yolks still runny.', 3)]),
  basic('seared-tofu', 'Seared tofu', 'Tofu', 20, { eastAsian: 1, southeastAsian: 0.8 }, ['tofu'],
    [['extra-firm-tofu', 4, 'oz', 'Extra-firm tofu'], ['cornstarch', 1, 'tsp', 'Cornstarch'], ['vegetable-oil', 1, 'tbsp', 'Neutral oil'], ['soy-sauce', 1, 'tsp', 'Soy sauce']],
    [step('Press', 'the tofu dry and cut into cubes, then toss with the cornstarch.'), step('Sear', 'in the hot oil until crisp on two sides.', 10), step('Toss', 'with the soy sauce.')]),
  basic('crispy-chickpeas', 'Crispy chickpeas', 'Chickpeas', 30, { middleEastern: 1, mediterranean: 0.8, southAsian: 0.6 }, ['chickpeas'],
    [['chickpeas', 4.5, 'oz', 'Canned chickpeas, drained and rinsed'], oil, ['smoked-paprika', 0.25, 'tsp', 'Smoked paprika'], salt],
    [step('Heat', 'the oven to 425 degrees.'), step('Pat', 'the drained chickpeas very dry with a towel, then toss on a sheet pan with the oil, paprika and a pinch of salt.'), step('Roast', 'in one layer until crunchy, shaking the pan once halfway.', 25)]),
  basic('garlic-shrimp', 'Garlicky shrimp', 'Shrimp', 10, { italian: 1, mediterranean: 0.8, latin: 0.5, american: 0.5 }, ['shrimp'],
    [['shrimp', 4, 'oz', 'Peeled and deveined shrimp'], ['garlic', 1, '', 'Garlic clove'], ['butter', 0.5, 'tbsp', 'Butter'], ['lemon', 1, 'wedge', 'Lemon'], salt],
    [step('Pat', 'the shrimp dry, season with salt and thinly slice the garlic.'), step('Melt', 'the butter in a skillet over medium-high heat.'), step('Cook', 'the shrimp and garlic, turning once, until the shrimp are pink and just opaque.', 3), step('Squeeze', 'the lemon wedge over the top.')]),
  basic('chicken-cutlets', 'Lemony chicken cutlets', 'Chicken', 20, { italian: 0.8, american: 0.8, mediterranean: 0.7 }, ['chicken'],
    [['chicken-breast', 5, 'oz', 'Chicken breast'], ['flour', 1, 'tbsp', 'Flour'], oil, ['lemon', 0.25, '', 'Lemon'], salt],
    [step('Slice', 'the breast in half horizontally, season with salt and dust with flour.'), step('Sear', 'in the oil until golden and cooked through.', 8), step('Squeeze', 'lemon over the cutlets.')]),
  basic('white-beans', 'Garlicky white beans', 'Beans', 10, { italian: 1, mediterranean: 1 }, ['white beans', 'beans', 'cannellini'],
    [['cannellini-beans', 4.5, 'oz', 'Canned cannellini beans, drained and rinsed'], ['garlic', 1, '', 'Garlic clove'], oil, salt],
    [step('Slice', 'the garlic and warm it in the oil in a small pot over medium-low heat until fragrant.', 1), step('Add', 'the beans, a splash of water and a pinch of salt, and simmer until warmed through and creamy.', 5)]),
]
