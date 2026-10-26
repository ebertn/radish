import type { Avoidable, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

const r = aisleRows('Produce', { diet: 'vegan', keeping: 'fridge', shelfLifeDays: 7, staple: false })
const shelf = { keeping: 'shelf', shelfLifeDays: 30 } as const
const herb = { shelfLifeDays: 5 } as const
const spicy: { avoid: Avoidable[] } = { avoid: ['spicy'] }
const mush: { avoid: Avoidable[]; shelfLifeDays: number } = { avoid: ['mushrooms'], shelfLifeDays: 5 }

// Loose produce sold by weight carries gPerCount so "2 carrots" converts; heads and bunches are counted.
export const produce: CatalogItem[] = [
  // Aromatics
  r('yellow-onion', 'Yellow onions', 'g', 1361, '3 lb bag', 399, 'yellow onions 3 lb bag', { ...shelf, gPerCount: 250, gPerMl: 0.6 }),
  r('red-onion', 'Red onions', 'g', 454, '1 lb', 199, 'red onion', { ...shelf, gPerCount: 250, gPerMl: 0.6 }),
  r('white-onion', 'White onions', 'g', 454, '1 lb', 179, 'white onion', { ...shelf, gPerCount: 250, gPerMl: 0.6 }),
  r('shallot', 'Shallots', 'g', 227, '8 oz', 349, 'shallots', { ...shelf, gPerCount: 40, gPerMl: 0.6 }),
  r('garlic', 'Garlic', 'g', 150, '3 heads', 199, 'garlic bulbs 3 count', { ...shelf, gPerCount: 5, gPerMl: 0.6 }),
  r('ginger', 'Fresh ginger', 'g', 113, '4 oz', 149, 'fresh ginger root', { shelfLifeDays: 21, gPerCount: 15, gPerMl: 0.5 }),
  r('scallions', 'Scallions', 'count', 8, '1 bunch', 99, 'green onions bunch', { shelfLifeDays: 7 }),
  r('leek', 'Leeks', 'count', 3, '3 count', 399, 'leeks', { shelfLifeDays: 10 }),
  r('lemongrass', 'Lemongrass', 'count', 3, '3 stalks', 299, 'lemongrass stalks', { shelfLifeDays: 14 }),
  r('makrut-lime-leaves', 'Makrut lime leaves', 'count', 20, '0.5 oz', 349, 'kaffir lime leaves', { shelfLifeDays: 14 }),

  // Citrus and fruit
  r('lemon', 'Lemons', 'count', 1, '1 count', 79, 'lemon', { gPerCount: 110, shelfLifeDays: 21 }),
  r('lime', 'Limes', 'count', 1, '1 count', 50, 'lime', { gPerCount: 65, shelfLifeDays: 21 }),
  r('orange', 'Oranges', 'count', 1, '1 count', 99, 'navel orange', { gPerCount: 200, shelfLifeDays: 21 }),
  r('avocado', 'Avocados', 'count', 1, '1 count', 149, 'hass avocado', { gPerCount: 170, shelfLifeDays: 3 }),
  r('apple', 'Apples', 'count', 1, '1 count', 129, 'honeycrisp apple', { gPerCount: 200, shelfLifeDays: 21 }),

  // Peppers and chiles
  r('red-bell-pepper', 'Red bell peppers', 'count', 1, '1 count', 179, 'red bell pepper', { shelfLifeDays: 10 }),
  r('yellow-bell-pepper', 'Yellow bell peppers', 'count', 1, '1 count', 179, 'yellow bell pepper', { shelfLifeDays: 10 }),
  r('green-bell-pepper', 'Green bell peppers', 'count', 1, '1 count', 119, 'green bell pepper', { shelfLifeDays: 10 }),
  r('jalapeno', 'Jalapeños', 'count', 1, '1 count', 20, 'jalapeno pepper', { gPerCount: 25, ...spicy, shelfLifeDays: 10 }),
  r('serrano-chile', 'Serrano chiles', 'count', 1, '1 count', 15, 'serrano pepper', { gPerCount: 10, ...spicy, shelfLifeDays: 10 }),
  r('thai-chile', 'Thai chiles', 'g', 28, '1 oz', 199, 'thai chili peppers', { ...spicy, shelfLifeDays: 10, gPerCount: 2 }),
  r('poblano', 'Poblano peppers', 'count', 1, '1 count', 79, 'poblano pepper', { gPerCount: 120, shelfLifeDays: 10 }),

  // Tomatoes, cucumbers, squash
  r('tomato', 'Tomatoes', 'g', 454, '1 lb', 229, 'tomatoes on the vine', { shelfLifeDays: 5, gPerCount: 180, gPerMl: 0.75 }),
  r('roma-tomato', 'Roma tomatoes', 'g', 454, '1 lb', 179, 'roma tomatoes', { shelfLifeDays: 5, gPerCount: 100, gPerMl: 0.75 }),
  r('cherry-tomatoes', 'Cherry tomatoes', 'g', 283, '10 oz', 349, 'cherry tomatoes pint', { shelfLifeDays: 5, gPerCount: 15, gPerMl: 0.6 }),
  r('cucumber', 'Cucumbers', 'count', 1, '1 count', 89, 'cucumber', { shelfLifeDays: 7 }),
  r('persian-cucumber', 'Persian cucumbers', 'count', 6, '6 count', 399, 'mini persian cucumbers', { shelfLifeDays: 7 }),
  r('zucchini', 'Zucchini', 'g', 454, '1 lb', 199, 'zucchini', { gPerCount: 200, gPerMl: 0.55 }),
  r('yellow-squash', 'Yellow squash', 'g', 454, '1 lb', 199, 'yellow summer squash', { gPerCount: 200, gPerMl: 0.55 }),
  r('eggplant', 'Eggplant', 'g', 454, '1 lb', 199, 'eggplant', { avoid: ['eggplant'], gPerCount: 450, gPerMl: 0.35 }),
  r('japanese-eggplant', 'Japanese eggplant', 'g', 454, '1 lb', 299, 'japanese eggplant', { avoid: ['eggplant'], gPerCount: 200, gPerMl: 0.35 }),
  r('butternut-squash', 'Butternut squash', 'g', 1134, '1 squash (2.5 lb)', 379, 'butternut squash', { shelfLifeDays: 7, gPerCount: 1134, gPerMl: 0.6 }),

  // Roots and tubers
  r('russet-potato', 'Russet potatoes', 'g', 2268, '5 lb bag', 499, 'russet potatoes 5 lb', { ...shelf, gPerCount: 280, gPerMl: 0.65 }),
  r('yukon-gold-potato', 'Yukon Gold potatoes', 'g', 1361, '3 lb bag', 449, 'yukon gold potatoes 3 lb', { ...shelf, gPerCount: 200, gPerMl: 0.65 }),
  r('red-potato', 'Red potatoes', 'g', 1361, '3 lb bag', 449, 'red potatoes 3 lb', { ...shelf, gPerCount: 170, gPerMl: 0.65 }),
  r('baby-potatoes', 'Baby potatoes', 'g', 680, '1.5 lb', 449, 'baby potatoes 1.5 lb', { ...shelf, gPerCount: 40, gPerMl: 0.65 }),
  r('sweet-potato', 'Sweet potatoes', 'g', 454, '1 lb', 149, 'sweet potatoes', { ...shelf, gPerCount: 250, gPerMl: 0.6 }),
  r('carrot', 'Carrots', 'g', 907, '2 lb bag', 199, 'carrots 2 lb bag', { shelfLifeDays: 21, gPerCount: 60, gPerMl: 0.55 }),
  r('celery', 'Celery', 'g', 454, '1 bunch', 229, 'celery stalks', { shelfLifeDays: 14, gPerCount: 40, gPerMl: 0.5 }),
  r('fennel', 'Fennel', 'count', 1, '1 bulb', 249, 'fennel bulb', { gPerCount: 300, shelfLifeDays: 7 }),
  r('parsnip', 'Parsnips', 'g', 454, '1 lb', 299, 'parsnips', { shelfLifeDays: 21, gPerCount: 120, gPerMl: 0.55 }),
  r('beet', 'Beets', 'g', 454, '1 lb', 299, 'red beets', { shelfLifeDays: 21, gPerCount: 150, gPerMl: 0.6 }),
  r('radish', 'Radishes', 'g', 170, '6 oz bag', 199, 'red radishes', { shelfLifeDays: 10, gPerCount: 15, gPerMl: 0.5 }),

  // Brassicas, beans, stalks
  r('broccoli', 'Broccoli', 'g', 454, '1 lb', 249, 'broccoli crowns', { gPerCount: 350, gPerMl: 0.38 }),
  r('broccolini', 'Broccolini', 'count', 1, '1 bunch', 349, 'broccolini', { shelfLifeDays: 5 }),
  r('cauliflower', 'Cauliflower', 'g', 850, '1 head', 349, 'cauliflower head', { gPerCount: 850, gPerMl: 0.45 }),
  r('green-cabbage', 'Green cabbage', 'g', 1361, '1 head (3 lb)', 299, 'green cabbage', { shelfLifeDays: 21, gPerCount: 1361, gPerMl: 0.3 }),
  r('red-cabbage', 'Red cabbage', 'g', 1134, '1 head (2.5 lb)', 349, 'red cabbage', { shelfLifeDays: 21, gPerCount: 1134, gPerMl: 0.3 }),
  r('napa-cabbage', 'Napa cabbage', 'g', 907, '1 head (2 lb)', 399, 'napa cabbage', { shelfLifeDays: 14, gPerCount: 907, gPerMl: 0.3 }),
  r('brussels-sprouts', 'Brussels sprouts', 'g', 454, '1 lb', 349, 'brussels sprouts', { gPerCount: 20, gPerMl: 0.4 }),
  r('bok-choy', 'Bok choy', 'g', 454, '1 lb', 249, 'bok choy', { shelfLifeDays: 5, gPerCount: 450 }),
  r('green-beans', 'Green beans', 'g', 454, '1 lb', 299, 'fresh green beans', { gPerMl: 0.45 }),
  r('snap-peas', 'Sugar snap peas', 'g', 227, '8 oz', 349, 'sugar snap peas', { gPerMl: 0.4 }),
  r('asparagus', 'Asparagus', 'g', 454, '1 bunch (1 lb)', 399, 'asparagus bunch', { shelfLifeDays: 5, gPerCount: 20 }),
  r('corn', 'Corn on the cob', 'count', 1, '1 ear', 69, 'sweet corn ear', { gPerCount: 250, shelfLifeDays: 3 }),
  r('bean-sprouts', 'Bean sprouts', 'g', 340, '12 oz', 249, 'mung bean sprouts', { shelfLifeDays: 3, gPerMl: 0.3 }),

  // Greens
  r('kale', 'Curly kale', 'count', 1, '1 bunch', 229, 'curly kale bunch', { shelfLifeDays: 5, gPerCount: 280 }),
  r('lacinato-kale', 'Lacinato kale', 'count', 1, '1 bunch', 279, 'lacinato tuscan kale bunch', { shelfLifeDays: 5, gPerCount: 250 }),
  r('swiss-chard', 'Swiss chard', 'count', 1, '1 bunch', 279, 'swiss chard bunch', { shelfLifeDays: 5, gPerCount: 300 }),
  r('spinach', 'Baby spinach', 'g', 142, '5 oz', 349, 'baby spinach 5 oz', { shelfLifeDays: 5, gPerMl: 0.13, gPerCount: 280 }),
  r('arugula', 'Baby arugula', 'g', 142, '5 oz', 399, 'baby arugula 5 oz', { shelfLifeDays: 5, gPerMl: 0.08 }),
  r('mixed-greens', 'Mixed greens', 'g', 142, '5 oz', 399, 'spring mix salad greens', { shelfLifeDays: 5, gPerMl: 0.08 }),
  r('romaine', 'Romaine lettuce', 'count', 1, '1 head', 229, 'romaine lettuce head', { shelfLifeDays: 7, gPerCount: 600 }),
  r('iceberg-lettuce', 'Iceberg lettuce', 'count', 1, '1 head', 199, 'iceberg lettuce head', { shelfLifeDays: 10, gPerCount: 700 }),
  r('radicchio', 'Radicchio', 'count', 1, '1 head', 249, 'radicchio head', { shelfLifeDays: 10, gPerCount: 350 }),
  r('watercress', 'Watercress', 'count', 1, '1 bunch', 249, 'watercress bunch', { shelfLifeDays: 4, gPerCount: 120 }),
  r('collard-greens', 'Collard greens', 'count', 1, '1 bunch', 229, 'collard greens bunch', { shelfLifeDays: 5, gPerCount: 450 }),
  r('tomatillo', 'Tomatillos', 'g', 454, '1 lb', 299, 'fresh tomatillos', { shelfLifeDays: 14, gPerCount: 35, gPerMl: 0.6 }),
  r('turnip', 'Turnips', 'g', 454, '1 lb', 199, 'turnips', { shelfLifeDays: 21, gPerCount: 150, gPerMl: 0.6 }),
  r('daikon', 'Daikon radish', 'g', 454, '1 lb', 199, 'daikon radish', { shelfLifeDays: 14, gPerCount: 450, gPerMl: 0.5 }),
  r('okra', 'Okra', 'g', 454, '1 lb', 399, 'fresh okra', { shelfLifeDays: 4, gPerCount: 12, gPerMl: 0.5 }),
  r('pineapple', 'Pineapple', 'count', 1, '1 each', 349, 'whole pineapple', { shelfLifeDays: 5, gPerCount: 1600 }),
  r('peach', 'Peaches', 'count', 1, '1 each', 99, 'yellow peach', { shelfLifeDays: 4, gPerCount: 150 }),
  r('oregano', 'Oregano', 'count', 1, '0.75 oz', 249, 'fresh oregano', { shelfLifeDays: 7 }),

  // Mushrooms
  r('white-mushrooms', 'White mushrooms', 'g', 227, '8 oz', 249, 'white button mushrooms', { ...mush, gPerCount: 18, gPerMl: 0.3 }),
  r('cremini-mushrooms', 'Cremini mushrooms', 'g', 227, '8 oz', 279, 'baby bella cremini mushrooms', { ...mush, gPerCount: 18, gPerMl: 0.3 }),
  r('shiitake-mushrooms', 'Shiitake mushrooms', 'g', 100, '3.5 oz', 399, 'shiitake mushrooms', { ...mush, gPerCount: 15, gPerMl: 0.25 }),

  // Fresh herbs (one bunch or clamshell; recipes measuring leaves by volume use about 1 cup per bunch)
  r('cilantro', 'Cilantro', 'count', 1, '1 bunch', 99, 'fresh cilantro bunch', { ...herb, avoid: ['cilantro'] }),
  r('parsley', 'Flat-leaf parsley', 'count', 1, '1 bunch', 129, 'italian flat leaf parsley bunch', herb),
  r('dill', 'Dill', 'count', 1, '1 bunch', 199, 'fresh dill bunch', herb),
  r('mint', 'Mint', 'count', 1, '1 bunch', 199, 'fresh mint', herb),
  r('basil', 'Basil', 'count', 1, '1 bunch', 299, 'fresh basil', herb),
  r('thyme', 'Thyme', 'count', 1, '0.75 oz', 249, 'fresh thyme', { shelfLifeDays: 10 }),
  r('rosemary', 'Rosemary', 'count', 1, '0.75 oz', 249, 'fresh rosemary', { shelfLifeDays: 10 }),
  r('sage', 'Sage', 'count', 1, '0.75 oz', 249, 'fresh sage', { shelfLifeDays: 7 }),
  r('chives', 'Chives', 'count', 1, '0.75 oz', 249, 'fresh chives', herb),
  r('tarragon', 'Tarragon', 'count', 1, '0.75 oz', 299, 'fresh tarragon', herb),
]
