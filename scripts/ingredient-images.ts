// Ingredient photos for the recipe grid are AI-generated 16 at a time on one 4×4 sheet, then cut apart here.
//   pnpm tsx scripts/ingredient-images.ts plan            → painter prompts for catalog items still missing a photo
//   pnpm tsx scripts/ingredient-images.ts crop <png> <ids> → cut a sheet into web/public/ingredients/<id>.webp (ids comma-separated, row-major)
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { catalog } from '../server/catalog'
import { ingredientPhoto } from '../shared/domain'

const OUT = 'web/public/ingredients'
// Give the image model the mockup's ingredient grid (design/recipe-2-ingredient-photos.png, cropped) as image 1.
const SHEET_PROMPT = `Square 2048x2048 image: a strict 4 columns x 4 rows grid of 16 equal square cells on a pure white (#FFFFFF) background, with NO lines, borders, labels or text. Each cell holds exactly one food ingredient, centered, filling about 65% of the cell, never touching or crossing the cell edges. Style must match image 1 exactly: overhead studio product photo, photorealistic, whole raw ingredients, soft natural drop shadow to the lower right, bright even lighting. Never show packaging, cans, jars, bottles, boxes, bags, labels or brands. Liquids, sauces, powders, grains and pastes are shown in a small plain round white ceramic bowl seen from above. Leave unlisted cells empty white. Cells left-to-right, top-to-bottom:`
const [cmd, sheet, ids] = process.argv.slice(2)

if (cmd === 'plan') {
  const missing = catalog.filter((c) => { const p = ingredientPhoto(c); return p && !existsSync(`web/public${p}`) })
  for (let b = 0; b * 16 < missing.length; b++) {
    const batch = missing.slice(b * 16, b * 16 + 16)
    console.log(`\n# batch ${b}\nids: ${batch.map((c) => c.id).join(',')}\nprompt: ${SHEET_PROMPT} ${batch.map((c, i) => `${i + 1} ${c.name}`).join(', ')}.`)
  }
} else if (cmd === 'crop' && sheet && ids) {
  const list = ids.split(',')
  if (list.length > 16) throw new Error('a sheet holds 16 cells')
  mkdirSync(OUT, { recursive: true })
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', sheet]).toString().split(' ').map(Number)
  const cw = w! / 4, ch = h! / 4
  list.forEach((id, i) => {
    // Shave 4% off each cell edge so a neighbour's shadow can't widen the trim box; -level whitens the
    // sheet's off-white so the trim keeps the whole soft shadow instead of clipping it into a visible square.
    const ix = cw * 0.04, iy = ch * 0.04
    const geo = `${Math.floor(cw - 2 * ix)}x${Math.floor(ch - 2 * iy)}+${Math.round((i % 4) * cw + ix)}+${Math.round(Math.floor(i / 4) * ch + iy)}`
    execFileSync('magick', [sheet, '-crop', geo, '+repage', '-level', '0%,98%', '-fuzz', '1%', '-trim', '+repage', '-resize', '300x300>', '-background', 'white', '-gravity', 'center', '-extent', '360x360', '-quality', '82', `${OUT}/${id}.webp`])
  })
  console.log(`cropped ${list.length} → ${OUT}`)
} else {
  console.error('usage: plan | crop <sheet.png> <id,id,...>')
  process.exit(1)
}
