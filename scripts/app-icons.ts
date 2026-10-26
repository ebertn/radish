// Renders each home-screen icon source (design/app-icons/<id>.png, 1024px, drawing inside the middle
// two thirds) into the favicon, Apple touch icon, PWA icons, manifest, and the transparent header mark
// (mark.png, lines in its alpha so CSS can tint it) under web/public/icons/<id>/.
//   pnpm tsx scripts/app-icons.ts
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { APP_ICONS } from '../web/src/appIcon'

const SIZES: [file: string, px: number][] = [
  ['icon-512.png', 512],
  ['icon-192.png', 192],
  ['apple-touch-icon.png', 180],
  ['favicon-32.png', 32],
]

for (const { id } of APP_ICONS) {
  const out = `web/public/icons/${id}`
  mkdirSync(out, { recursive: true })
  for (const [file, px] of SIZES) {
    // Favicons drop the safe-area margin so the drawing is legible at tab size.
    const crop = px <= 32 ? ['-gravity', 'center', '-crop', '800x800+0+0', '+repage'] : []
    execFileSync('magick', [`design/app-icons/${id}.png`, ...crop, '-resize', `${px}x${px}`, '-background', 'white', '-flatten', '-strip', `${out}/${file}`])
  }
  execFileSync('magick', [`design/app-icons/${id}.png`, '-trim', '+repage', '-resize', '160x160', '-colorspace', 'Gray', '-negate', '-background', 'black', '-alpha', 'shape', '-strip', `${out}/mark.png`])
  const manifest = {
    name: 'TapCook',
    short_name: 'TapCook',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: `/icons/${id}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: `/icons/${id}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  }
  writeFileSync(`${out}/manifest.webmanifest`, `${JSON.stringify(manifest, null, 2)}\n`)
}
console.log(`rendered ${APP_ICONS.length} icons → web/public/icons`)
