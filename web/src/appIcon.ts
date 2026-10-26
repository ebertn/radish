// Home-screen icons the user can choose on the You screen. Sources are design/app-icons/<id>.png;
// scripts/app-icons.ts renders each into web/public/icons/<id>/.
export const APP_ICONS = [
  { id: 'radish', label: 'Radish' },
  { id: 'egg', label: 'Egg' },
  { id: 'spaghetti', label: 'Spaghetti' },
  { id: 'pot', label: 'Pot' },
  { id: 'bag', label: 'Groceries' },
] as const

export type AppIcon = (typeof APP_ICONS)[number]['id']
export const DEFAULT_APP_ICON: AppIcon = 'radish'

const LINKS: [rel: string, file: string][] = [
  ['icon', 'favicon-32.png'],
  ['apple-touch-icon', 'apple-touch-icon.png'],
  ['manifest', 'manifest.webmanifest'],
]

// iOS and Android read these when the app is added to the home screen, so a new choice applies to the
// tab right away and to the next install.
export function applyAppIcon(icon: AppIcon) {
  for (const [rel, file] of LINKS) {
    let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
    if (!link) {
      link = document.createElement('link')
      link.rel = rel
      document.head.append(link)
    }
    link.href = `/icons/${icon}/${file}`
  }
}
