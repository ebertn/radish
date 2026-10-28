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
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', sheet]).toString().split(' ').map(Number) as [number, number]
  // Items often spill past their grid cell, so a fixed cell crop slices bowls flat. Instead, find each object
  // (with its soft shadow) as a connected blob on a 4x-coarser grid, which also bridges small gaps, and give
  // it to the cell holding its centre. Each item is cropped to its own blobs with everything else whitened.
  const rgb = execFileSync('magick', [sheet, '-depth', '8', 'rgb:-'], { maxBuffer: w * h * 3 + 1024 })
  const S = 4
  const gw = Math.ceil(w / S), gh = Math.ceil(h / S)
  const ink = new Uint8Array(gw * gh)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3
      if (Math.min(rgb[o]!, rgb[o + 1]!, rgb[o + 2]!) < 244) ink[Math.floor(y / S) * gw + Math.floor(x / S)] = 1
    }
  const label = new Int32Array(gw * gh).fill(-1)
  const blobs: { cells: number[]; sx: number; sy: number; x0: number; y0: number; x1: number; y1: number }[] = []
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start] || label[start]! >= 0) continue
    const b = { cells: [] as number[], sx: 0, sy: 0, x0: gw, y0: gh, x1: 0, y1: 0 }
    const stack = [start]
    label[start] = blobs.length
    while (stack.length) {
      const c = stack.pop()!
      const cx = c % gw, cy = Math.floor(c / gw)
      b.cells.push(c), (b.sx += cx), (b.sy += cy)
      ;[b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, cx), Math.min(b.y0, cy), Math.max(b.x1, cx), Math.max(b.y1, cy)]
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy, n = ny * gw + nx
          if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && ink[n] && label[n]! < 0) (label[n] = blobs.length), stack.push(n)
        }
    }
    blobs.push(b)
  }
  const cw = w / 4, ch = h / 4
  list.forEach((id, i) => {
    const mine = blobs.map((b, k) => ({ b, k })).filter(({ b }) => b.cells.length >= 20 && Math.floor(((b.sy / b.cells.length) * S) / ch) * 4 + Math.floor(((b.sx / b.cells.length) * S) / cw) === i)
    if (!mine.length) throw new Error(`cell ${i + 1} (${id}) is empty`)
    const keep = new Set(mine.map(({ k }) => k))
    const x0 = Math.max(0, Math.min(...mine.map(({ b }) => b.x0)) * S - 4), y0 = Math.max(0, Math.min(...mine.map(({ b }) => b.y0)) * S - 4)
    const x1 = Math.min(w, (Math.max(...mine.map(({ b }) => b.x1)) + 1) * S + 4), y1 = Math.min(h, (Math.max(...mine.map(({ b }) => b.y1)) + 1) * S + 4)
    if (x0 === 0 || y0 === 0 || x1 === w || y1 === h) console.warn(`${id} touches the sheet edge: regenerate it`)
    const cut = Buffer.alloc((x1 - x0) * (y1 - y0) * 3, 255)
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++)
        if (keep.has(label[Math.floor(y / S) * gw + Math.floor(x / S)]!)) rgb.copy(cut, ((y - y0) * (x1 - x0) + (x - x0)) * 3, (y * w + x) * 3, (y * w + x) * 3 + 3)
    // -level whitens the sheet's off-white so the trim keeps the whole soft shadow.
    execFileSync('magick', ['-size', `${x1 - x0}x${y1 - y0}`, '-depth', '8', 'rgb:-', '-level', '0%,98%', '-fuzz', '1%', '-trim', '+repage', '-resize', '300x300>', '-background', 'white', '-gravity', 'center', '-extent', '360x360', '-quality', '82', `${OUT}/${id}.webp`], { input: cut })
  })
  console.log(`cropped ${list.length} → ${OUT}`)
} else {
  console.error('usage: plan | crop <sheet.png> <id,id,...>')
  process.exit(1)
}
