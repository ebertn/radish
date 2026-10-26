import { useEffect, useRef } from 'react'
import type { IsoDate } from '../../../shared/domain'
import { weekName } from '../dates'

// Week chips; the active chip glides into view whenever the selected week changes.
export function WeekChips({ weeks, index, onSelect }: { weeks: IsoDate[]; index: number; onSelect: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const first = useRef(true)

  useEffect(() => {
    const row = ref.current!
    const chip = row.children[index] as HTMLElement | undefined
    if (!chip) return
    const pad = 18
    const left = chip.offsetLeft - pad
    const right = chip.offsetLeft + chip.offsetWidth + pad - row.clientWidth
    let target = row.scrollLeft
    if (left < row.scrollLeft) target = left
    else if (right > row.scrollLeft) target = right
    row.scrollTo({ left: Math.max(0, target), behavior: first.current ? 'auto' : 'smooth' })
    first.current = false
  }, [index])

  return (
    <div ref={ref} className="week-chips" role="tablist" aria-label="Weeks">
      {weeks.map((w, i) => (
        <button key={w} type="button" role="tab" aria-selected={i === index} className={`chip week-chip${i === index ? ' selected' : ''}`} onClick={() => onSelect(i)}>
          {weekName(w)}
        </button>
      ))}
    </div>
  )
}
