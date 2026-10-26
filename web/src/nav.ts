// Screen stack on top of the tab bar, mirrored into the History API so the browser and Android back
// buttons close sheets and recipe pages.
import { useSyncExternalStore } from 'react'
import type { IsoDate, RecipeId, Weekday } from '../../shared/domain'

export type Tab = 'home' | 'kitchen' | 'plan' | 'grocery' | 'you'

export type Overlay =
  | { kind: 'recipe'; id: RecipeId; weekStart?: IsoDate; day?: Weekday }
  | { kind: 'sheet'; id: string; data?: unknown }

interface Nav {
  tab: Tab
  overlays: Overlay[]
  week: number // selected week index, shared by Home, Plan and Grocery
}

const TABS: Tab[] = ['home', 'kitchen', 'plan', 'grocery', 'you']

function initialTab(): Tab {
  const fromUrl = new URLSearchParams(location.search).get('tab') as Tab | null
  if (fromUrl && TABS.includes(fromUrl)) return fromUrl
  const saved = sessionStorage.getItem('tapcook:tab') as Tab | null
  return saved && TABS.includes(saved) ? saved : 'home'
}

let nav: Nav = { tab: initialTab(), overlays: [], week: -1 }
const listeners = new Set<() => void>()

function set(next: Partial<Nav>) {
  nav = { ...nav, ...next }
  for (const l of listeners) l()
}

export function useNav<T>(select: (n: Nav) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => select(nav),
  )
}

export const getNav = () => nav

export function setTab(tab: Tab) {
  sessionStorage.setItem('tapcook:tab', tab)
  set({ tab })
}

export function setWeek(week: number) {
  if (week !== nav.week) set({ week })
}

export function push(overlay: Overlay) {
  const overlays = [...nav.overlays, overlay]
  history.pushState({ tapcook: overlays.length }, '')
  set({ overlays })
}

// Close the top screen the same way the system back button would.
export function back() {
  if (nav.overlays.length) history.back()
}

export function closeSheet(id: string) {
  const top = nav.overlays[nav.overlays.length - 1]
  if (top?.kind === 'sheet' && top.id === id) back()
}

export function openSheet(id: string, data?: unknown) {
  push({ kind: 'sheet', id, data })
}

if (typeof window !== 'undefined') {
  history.replaceState({ tapcook: 0 }, '')
  window.addEventListener('popstate', (e) => {
    const depth = typeof e.state?.tapcook === 'number' ? (e.state.tapcook as number) : 0
    if (depth < nav.overlays.length) set({ overlays: nav.overlays.slice(0, depth) })
    else if (depth > nav.overlays.length) history.go(nav.overlays.length - depth) // forward into a closed screen
  })
}

export function topSheet(n: Nav): Extract<Overlay, { kind: 'sheet' }> | null {
  const top = n.overlays[n.overlays.length - 1]
  return top?.kind === 'sheet' ? top : null
}

export { TABS }
