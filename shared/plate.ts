// What a recipe puts on the plate: grams per serving of protein, vegetables and starch, from its matched
// ingredients. A dinner is well rounded when it has a protein and at least one of the other two.
import type { CatalogItem, ItemId, Macros } from './domain.ts'

export type Part = 'protein' | 'veg' | 'starch'
export const PARTS: Part[] = ['protein', 'veg', 'starch']
export type Plate = Record<Part, number>

/** Grams per serving that count as a real portion of each part (starch in cooked weight). */
export const PORTION: Plate = { protein: 75, veg: 100, starch: 130 }
/** NYT's protein grams per serving that count as a protein portion even when the ingredients don't show it. */
const MACRO_PROTEIN = 22
/** The same, when the protein ingredient itself went unmatched ("2 bone-in pork rib chops"). Higher, since nothing confirms it. */
const MACRO_PROTEIN_UNMATCHED = 30

type Weights = Partial<Plate>
const P = (protein: number, extra: Weights = {}): Weights => ({ protein, ...extra })

// How much of an item's weight counts toward each part. Dry pasta, rice and grains roughly
// triple when cooked; aromatics, herbs and citrus are flavor, not vegetables.
const BY_ID: Record<ItemId, Weights> = {
  bacon: P(0.3), pancetta: P(0.3), prosciutto: P(0.4), anchovies: {}, 'smoked-salmon': P(1),
  'chicken-thigh-bone-in': P(0.7), 'chicken-drumsticks': P(0.6), 'chicken-wings': P(0.5), 'whole-chicken': P(0.6), 'short-ribs': P(0.5),
  'extra-firm-tofu': P(1), 'silken-tofu': P(0.7), tempeh: P(1), paneer: P(1), halloumi: P(1), ricotta: P(0.5), 'canned-tuna': P(1),
  eggs: P(1), edamame: P(1, { veg: 0.5 }),
  chickpeas: P(0.8, { starch: 0.4 }), 'black-beans': P(0.8, { starch: 0.4 }), 'cannellini-beans': P(0.8, { starch: 0.4 }),
  'kidney-beans': P(0.8, { starch: 0.4 }), 'pinto-beans': P(0.8, { starch: 0.4 }), 'butter-beans': P(0.8, { starch: 0.4 }),
  'refried-beans': P(0.6, { starch: 0.4 }), 'red-lentils': P(2.2, { starch: 1 }), 'brown-lentils': P(2.2, { starch: 1 }),
  'yellow-onion': { veg: 0.4 }, 'red-onion': { veg: 0.5 }, 'white-onion': { veg: 0.4 }, shallot: { veg: 0.3 }, leek: { veg: 0.7 },
  scallions: { veg: 0.2 }, celery: { veg: 0.6 }, 'cherry-tomatoes': { veg: 1 },
  'whole-tomatoes': { veg: 0.6 }, 'crushed-tomatoes': { veg: 0.5 }, 'diced-tomatoes': { veg: 0.6 }, 'fire-roasted-tomatoes': { veg: 0.6 },
  passata: { veg: 0.4 }, marinara: { veg: 0.4 }, 'roasted-red-peppers': { veg: 0.8 }, 'artichoke-hearts': { veg: 0.8 },
  'frozen-peas': { veg: 1 }, 'frozen-corn': { veg: 0.8, starch: 0.3 }, 'frozen-spinach': { veg: 1.5 }, 'frozen-broccoli': { veg: 1 },
  'frozen-stir-fry-vegetables': { veg: 1 }, 'frozen-cauliflower-rice': { veg: 1 }, kimchi: { veg: 0.6 },
  arugula: { veg: 2 }, 'mixed-greens': { veg: 2 }, watercress: { veg: 2 }, radicchio: { veg: 1.5 },
  avocado: { veg: 0.6 }, apple: { veg: 0.4 }, pineapple: { veg: 0.4 }, peach: { veg: 0.4 }, corn: { veg: 0.7, starch: 0.4 },
  'russet-potato': { starch: 1 }, 'yukon-gold-potato': { starch: 1 }, 'red-potato': { starch: 1 }, 'baby-potatoes': { starch: 1 },
  'sweet-potato': { starch: 0.8, veg: 0.4 }, 'butternut-squash': { veg: 0.8, starch: 0.3 }, parsnip: { veg: 0.6, starch: 0.4 },
  gnocchi: { starch: 1 }, 'rice-cakes': { starch: 1 }, polenta: { starch: 4 }, 'pizza-dough': { starch: 1.6 }, 'puff-pastry': { starch: 1 }, phyllo: { starch: 1 },
  'pie-crust': { starch: 1 }, 'rolled-oats': { starch: 2.5 }, couscous: { starch: 2.5 }, 'pearl-couscous': { starch: 2.5 },
  'pearl-barley': { starch: 3 }, 'rice-paper': { starch: 1.5 }, 'wonton-wrappers': { starch: 1.5 }, flour: {}, panko: {}, cornstarch: {},
}
const NO_VEG = /garlic|ginger|lemongrass|makrut|lemon|lime|orange|jalapeno|serrano|thai-chile|curry-leaves|^(cilantro|parsley|dill|mint|basil|thyme|rosemary|sage|chives|tarragon|oregano)$/
const DRY_STARCH = /pasta|spaghetti|linguine|fettuccine|penne|rigatoni|farfalle|macaroni|orzo|lasagna|pappardelle|rice|quinoa|farro|bulgur|noodles|vermicelli|udon|soba|ramen/
const BREAD_ISH = /bread|baguette|ciabatta|buns|muffins|pita|naan|tortillas|taco-shells/
const PROTEIN_CHEESE = /cheese|mozzarella|cheddar|parmesan|pecorino|gruyere|manchego|provolone|feta|cotija|queso|jack|blend/

function weightsOf(item: CatalogItem): Weights {
  const w = BY_ID[item.id]
  if (w) return w
  if (item.aisle === 'Meat & seafood') return P(1)
  if (DRY_STARCH.test(item.id) && item.aisle === 'Pantry') return { starch: 2.7 }
  if (BREAD_ISH.test(item.id)) return { starch: 1 }
  if (PROTEIN_CHEESE.test(item.id)) return P(0.35)
  if (item.aisle === 'Produce') return NO_VEG.test(item.id) ? {} : { veg: 1 }
  return {}
}

/** Grams in an item's base unit: counted items use their piece weight. */
function gramsOf(item: CatalogItem, qty: number): number {
  if (item.unit === 'g') return qty
  if (item.unit === 'ml') return qty * (item.gPerMl ?? 1)
  return qty * (item.gPerCount ?? (item.id === 'eggs' ? 50 : 80))
}

export interface PlateIngredient {
  itemId: ItemId | null
  qtyPerServing: number
  unmatched?: true
}

export function plateOf(ingredients: PlateIngredient[], catalog: Map<ItemId, CatalogItem>, macros: Macros | null = null): Plate {
  const plate: Plate = { protein: 0, veg: 0, starch: 0 }
  for (const ing of ingredients) {
    const item = ing.itemId ? catalog.get(ing.itemId) : undefined
    if (!item || !ing.qtyPerServing) continue
    const g = gramsOf(item, ing.qtyPerServing)
    const w = weightsOf(item)
    for (const part of PARTS) plate[part] += g * (w[part] ?? 0)
  }
  // NYT's nutrition sees protein the ingredient table undercounts (cheese-heavy bakes, eggs in a sauce), but
  // only on top of a real protein ingredient: a bowl of pasta and parmesan clears the macro alone.
  // An unmatched line is the other case: the macros are the only sign of a pork chop the matcher missed.
  if (macros && macros.protein >= MACRO_PROTEIN && plate.protein >= PORTION.protein * 0.4) plate.protein = Math.max(plate.protein, PORTION.protein)
  else if (macros && macros.protein >= MACRO_PROTEIN_UNMATCHED && ingredients.some((i) => i.unmatched)) plate.protein = Math.max(plate.protein, PORTION.protein)
  for (const part of PARTS) plate[part] = Math.round(plate[part])
  return plate
}

/** Each part as a share of a portion, capped at 1: 0.5 is half a portion. */
export const coverage = (plate: Plate): Plate => ({
  protein: Math.min(1, plate.protein / PORTION.protein),
  veg: Math.min(1, plate.veg / PORTION.veg),
  starch: Math.min(1, plate.starch / PORTION.starch),
})

/** The parts with at least `share` of a portion. */
export const partsOf = (plate: Plate, share = 0.7): Part[] => PARTS.filter((p) => coverage(plate)[p] >= share)

/** A dinner on its own: a protein, and vegetables or a starch to go with it. */
export function isRounded(plate: Plate, lowCarb = false): boolean {
  const has = partsOf(plate)
  if (!has.includes('protein')) return false
  return lowCarb ? has.includes('veg') : has.length >= 2
}

/** 0..1, how close a plate is to all three parts. Low-carb eaters aren't asked for a starch. */
export function balance(plate: Plate, lowCarb = false): number {
  const c = coverage(plate)
  return lowCarb ? c.protein * 0.55 + c.veg * 0.45 : c.protein * 0.45 + c.veg * 0.3 + c.starch * 0.25
}
