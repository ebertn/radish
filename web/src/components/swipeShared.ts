// State shared by WeekPager and the swipe rows inside it. Kept in its own module so the two don't
// import each other.
import { createContext, useContext } from 'react'

// Only one row is open at a time; opening another row, paging, or tapping elsewhere closes it.
let openRow: { close: () => void } | null = null
export const getOpenRow = () => openRow
export const setOpenRow = (row: { close: () => void } | null) => {
  openRow = row
}
export function closeOpenRow() {
  openRow?.close()
  openRow = null
}

// A swipeable row inside a pager can hand its gesture over mid-drag ("drag past the actions and
// the page follows"). `begin` returns null when no pager can move in that direction.
export interface PagerHandle {
  move: (clientX: number) => void
  end: (clientX: number, vx: number) => void
}
export interface PagerBridge {
  begin: (clientX: number, dir: 1 | -1) => PagerHandle | null
}
export const BridgeContext = createContext<PagerBridge | null>(null)
export const usePagerBridge = () => useContext(BridgeContext)
