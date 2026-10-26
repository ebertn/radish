import type { Avoidable, CatalogItem } from '../../shared/domain.ts'
import { aisleRows } from './row.ts'

// Shelf life is for the frozen leftover; raw meat and fish keep 1-2 days in the fridge before that.
const r = aisleRows('Meat & seafood', { diet: 'meat', keeping: 'freezer', shelfLifeDays: 90, staple: false })
const beef: { avoid: Avoidable[] } = { avoid: ['beef'] }
const pork: { avoid: Avoidable[] } = { avoid: ['pork'] }
const fish = { diet: 'fish', allergens: ['fish'], avoid: ['seafood'] } satisfies Partial<CatalogItem>
const shellfish = { diet: 'fish', allergens: ['shellfish'], avoid: ['seafood'] } satisfies Partial<CatalogItem>

export const meatSeafood: CatalogItem[] = [
  // Chicken and turkey
  r('chicken-breast', 'Chicken breasts, boneless skinless', 'g', 680, '1.5 lb', 749, 'Chicken Breasts', 'boneless skinless chicken breast', { gPerCount: 225 }),
  r('chicken-thigh', 'Chicken thighs, boneless skinless', 'g', 680, '1.5 lb', 649, 'Chicken Thighs', 'boneless skinless chicken thighs', { gPerCount: 115 }),
  r('chicken-thigh-bone-in', 'Chicken thighs, bone-in skin-on', 'g', 1134, '2.5 lb', 699, 'Chicken Thighs', 'bone in skin on chicken thighs', { gPerCount: 180 }),
  r('chicken-drumsticks', 'Chicken drumsticks', 'g', 1134, '2.5 lb', 549, 'Chicken drumsticks', 'chicken drumsticks', { gPerCount: 120 }),
  r('chicken-wings', 'Chicken wings', 'g', 907, '2 lb', 899, 'Chicken Wings', 'chicken wings', { gPerCount: 90 }),
  r('whole-chicken', 'Whole chicken', 'g', 1814, '1 bird (4 lb)', 849, 'Chicken', 'whole fryer chicken', { gPerCount: 1814, gPerMl: 0.55 }),
  r('ground-chicken', 'Ground chicken', 'g', 454, '1 lb', 599, 'Ground Chicken', 'ground chicken'),
  r('ground-turkey', 'Ground turkey', 'g', 454, '1 lb', 599, 'Turkey Mince', 'ground turkey 93% lean'),

  // Beef
  r('ground-beef', 'Ground beef (80/20)', 'g', 454, '1 lb', 649, 'Ground Beef', 'ground beef 80/20', beef),
  r('lean-ground-beef', 'Lean ground beef (90/10)', 'g', 454, '1 lb', 799, 'Lean Minced Beef', 'ground beef 90/10 lean', beef),
  r('flank-steak', 'Flank steak', 'g', 680, '1.5 lb', 1649, 'Flank Steak', 'beef flank steak', beef),
  r('skirt-steak', 'Skirt steak', 'g', 454, '1 lb', 1399, 'Skirty Steak', 'beef skirt steak', beef),
  r('sirloin-steak', 'Sirloin steak', 'g', 454, '1 lb', 1199, 'Sirloin steak', 'top sirloin steak', { ...beef, gPerCount: 340 }),
  r('strip-steak', 'New York strip steak', 'g', 340, '12 oz', 1499, 'Sirloin steak', 'new york strip steak', { ...beef, gPerCount: 340 }),
  r('beef-chuck-roast', 'Beef chuck roast', 'g', 1361, '3 lb', 2399, 'Chuck Roast', 'beef chuck roast', beef),
  r('beef-stew-meat', 'Beef stew meat', 'g', 454, '1 lb', 899, 'Beef', 'beef stew meat chunks', beef),
  r('short-ribs', 'Beef short ribs, bone-in', 'g', 907, '2 lb', 1999, 'Beef Shin', 'bone in beef short ribs', { ...beef, gPerCount: 300 }),
  r('brisket', 'Beef brisket', 'g', 1361, '3 lb', 2699, 'Beef Brisket', 'beef brisket flat', beef),

  // Pork
  r('ground-pork', 'Ground pork', 'g', 454, '1 lb', 499, 'Ground Pork', 'ground pork', pork),
  r('pork-chops', 'Pork chops, bone-in', 'g', 680, '1.5 lb', 699, 'Pork Chops', 'bone in pork chops', { ...pork, gPerCount: 225 }),
  r('boneless-pork-chops', 'Pork chops, boneless', 'g', 680, '1.5 lb', 749, 'Pork Chops', 'boneless pork loin chops', { ...pork, gPerCount: 170 }),
  r('pork-tenderloin', 'Pork tenderloin', 'g', 567, '1.25 lb', 649, 'Pork Tenderloin', 'pork tenderloin', { ...pork, gPerCount: 567 }),
  r('pork-shoulder', 'Pork shoulder, boneless', 'g', 1361, '3 lb', 1049, 'Pork Shoulder', 'boneless pork shoulder butt', pork),
  r('pork-belly', 'Pork belly', 'g', 454, '1 lb', 799, 'Pork belly slices', 'pork belly', pork),
  r('bacon', 'Bacon', 'g', 340, '12 oz', 699, 'Bacon', 'hickory smoked bacon', { ...pork, gPerCount: 25 }),
  r('pancetta', 'Pancetta, diced', 'g', 113, '4 oz', 499, 'Bacon lardon', 'diced pancetta', pork),
  r('prosciutto', 'Prosciutto', 'g', 85, '3 oz', 549, 'Prosciutto', 'sliced prosciutto', { ...pork, keeping: 'fridge', shelfLifeDays: 5, gPerCount: 14 }),
  r('ham', 'Ham, sliced', 'g', 227, '8 oz', 599, 'Ham', 'sliced deli ham', { ...pork, gPerCount: 28 }),
  r('italian-sausage', 'Italian sausage', 'g', 539, '19 oz (5 links)', 649, 'Italian Fennel Sausages', 'italian pork sausage links', { ...pork, gPerCount: 108 }),
  r('chorizo', 'Spanish chorizo', 'g', 255, '9 oz', 699, 'Chorizo', 'spanish dry cured chorizo', { avoid: ['pork', 'spicy'], gPerCount: 85 }),
  r('mexican-chorizo', 'Mexican chorizo', 'g', 340, '12 oz', 449, 'Chorizo', 'mexican pork chorizo', { avoid: ['pork', 'spicy'] }),
  r('kielbasa', 'Kielbasa', 'g', 397, '14 oz', 499, 'Kielbasa', 'polska kielbasa', pork),
  r('chicken-sausage', 'Chicken sausage', 'g', 340, '12 oz (4 links)', 599, 'Sausages', 'fully cooked chicken sausage', { gPerCount: 85 }),

  // Lamb
  r('ground-lamb', 'Ground lamb', 'g', 454, '1 lb', 999, 'Lamb Mince', 'ground lamb'),
  r('lamb-chops', 'Lamb loin chops', 'g', 454, '1 lb', 1599, 'Lamb Loin Chops', 'lamb loin chops', { gPerCount: 115 }),
  r('lamb-leg', 'Boneless leg of lamb', 'g', 907, '2 lb', 1999, 'Lamb Leg', 'boneless leg of lamb'),

  // Fish
  r('salmon', 'Salmon fillets', 'g', 454, '1 lb', 1299, 'Salmon', 'atlantic salmon fillet', { ...fish, gPerCount: 170 }),
  r('cod', 'Cod fillets', 'g', 454, '1 lb', 1199, 'Cod', 'cod fillets', { ...fish, gPerCount: 170 }),
  r('halibut', 'Halibut fillets', 'g', 454, '1 lb', 2299, 'White Fish Fillets', 'halibut fillet', { ...fish, gPerCount: 170 }),
  r('tilapia', 'Tilapia fillets', 'g', 454, '1 lb', 699, 'White Fish', 'tilapia fillets', { ...fish, gPerCount: 140 }),
  r('white-fish', 'Flaky white fish fillets', 'g', 454, '1 lb', 1099, 'Fish fillet', 'haddock fillets', { ...fish, gPerCount: 170 }),
  r('trout', 'Trout fillets', 'g', 454, '1 lb', 1199, 'Trout', 'rainbow trout fillets', { ...fish, gPerCount: 140 }),
  r('tuna-steak', 'Tuna steaks', 'g', 454, '1 lb', 1799, 'Tuna', 'ahi tuna steaks', { ...fish, gPerCount: 170 }),
  r('smoked-salmon', 'Smoked salmon', 'g', 113, '4 oz', 799, 'Smoked Salmon', 'smoked salmon lox', { ...fish, keeping: 'fridge', shelfLifeDays: 7 }),

  // Shellfish
  r('shrimp', 'Shrimp, peeled and deveined', 'g', 454, '1 lb', 1199, 'Raw King Prawns', 'raw large shrimp peeled deveined', { ...shellfish, gPerCount: 20 }),
  r('scallops', 'Sea scallops', 'g', 454, '1 lb', 2499, 'Clams', 'sea scallops', { ...shellfish, gPerCount: 30 }),
  r('mussels', 'Mussels', 'g', 907, '2 lb', 899, 'Mussels', 'live mussels', { ...shellfish, keeping: 'fridge', shelfLifeDays: 1 }),
  r('clams', 'Littleneck clams', 'g', 907, '2 lb', 1199, 'Clams', 'littleneck clams', { ...shellfish, keeping: 'fridge', shelfLifeDays: 1, gPerCount: 45 }),
  r('squid', 'Squid, cleaned', 'g', 454, '1 lb', 999, 'Squid', 'cleaned squid tubes and tentacles', shellfish),
  r('crab-meat', 'Lump crab meat', 'g', 227, '8 oz', 1599, 'Crab Meay', 'lump crab meat', { ...shellfish, keeping: 'fridge', shelfLifeDays: 3, gPerMl: 0.55 }),

  // Plant proteins (refrigerated case in produce)
  r('extra-firm-tofu', 'Extra-firm tofu', 'g', 397, '14 oz', 249, 'Tofu', 'extra firm tofu', { aisle: 'Produce', diet: 'vegan', allergens: ['soy'], avoid: ['tofu'], keeping: 'fridge', shelfLifeDays: 5, gPerCount: 397, gPerMl: 0.9 }),
  r('silken-tofu', 'Silken tofu', 'g', 349, '12.3 oz', 249, 'Silken Tofu', 'silken tofu', { aisle: 'Produce', diet: 'vegan', allergens: ['soy'], avoid: ['tofu'], keeping: 'fridge', shelfLifeDays: 4 }),
  r('tempeh', 'Tempeh', 'g', 227, '8 oz', 349, 'Tempeh', 'tempeh', { aisle: 'Produce', diet: 'vegan', allergens: ['soy'], keeping: 'fridge', shelfLifeDays: 7 }),
]
