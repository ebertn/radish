import { useEffect, useRef, type ReactNode } from 'react'
import { attachDrag, haptic, rubberband, spring } from '../gestures'
import { CheckIcon } from './Icons'

// Only one row is open at a time; opening another row, paging, or tapping elsewhere closes it.
let openRow: { close: () => void } | null = null
export function closeOpenRow() {
  openRow?.close()
  openRow = null
}

export interface RowAction {
  label: string
  icon: ReactNode
  tone: 'neutral' | 'danger'
  onPress: () => void
}

const ACTION_W = 78

// Swipe left to reveal trailing actions (Mail-style). A row only claims leftward swipes while
// closed, and rightward ones while open, so the week pager around it still gets the rest.
export function ActionRow({ actions, children, className = '' }: { actions: RowAction[]; children: ReactNode; className?: string }) {
  const content = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const x = useRef(0)
  const isOpen = useRef(false)
  const stop = useRef<() => void>(() => {})
  const width = actions.length * ACTION_W

  const apply = (v: number) => {
    x.current = v
    if (content.current) content.current.style.transform = `translate3d(${v}px, 0, 0)`
    root.current?.style.setProperty('--reveal', String(Math.min(1, -v / width)))
  }

  const handle = useRef({ close: () => {} })
  const settle = (open: boolean, velocity = 0) => {
    stop.current()
    isOpen.current = open
    if (open) {
      if (openRow && openRow !== handle.current) openRow.close()
      openRow = handle.current
    } else if (openRow === handle.current) openRow = null
    stop.current = spring(x.current, open ? -width : 0, velocity, apply, undefined, { stiffness: 420, damping: 40 })
  }
  const close = () => settle(false)
  handle.current.close = close

  useEffect(() => {
    const el = root.current!
    return attachDrag(el, {
      axis: 'x',
      shouldLock: (dx) => (isOpen.current ? dx > 0 : dx < 0),
      onStart: () => {
        stop.current()
        if (openRow && openRow !== handle.current) closeOpenRow()
      },
      onMove: ({ dx }) => {
        let v = (isOpen.current ? -width : 0) + dx
        if (v > 0) v = rubberband(v, 200, 0.3)
        else if (v < -width) v = -width + rubberband(v + width, 200, 0.4)
        apply(v)
      },
      onEnd: ({ vx }) => {
        const projected = x.current + vx * 140
        settle(projected < -width / 2, vx)
      },
    })
  }, [width])

  // A tap on an open row closes it rather than opening the recipe.
  const onClickCapture = (e: React.MouseEvent) => {
    if (isOpen.current && !(e.target as Element).closest('.row-actions')) {
      e.stopPropagation()
      e.preventDefault()
      close()
    }
  }

  return (
    <div ref={root} className={`swipe-row ${className}`} onClickCapture={onClickCapture}>
      <div className="row-actions" style={{ width }}>
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            className={`row-action ${a.tone}`}
            onClick={() => {
              close()
              a.onPress()
            }}
          >
            {a.icon}
            <span>{a.label}</span>
          </button>
        ))}
      </div>
      <div ref={content} className="swipe-content">
        {children}
      </div>
    </div>
  )
}

const CHECK_AT = 84

// Swipe right to check off (or un-check). Leftward swipes pass through to the pager.
export function CheckRow({ checked, onToggle, children, className = '' }: { checked: boolean; onToggle: () => void; children: ReactNode; className?: string }) {
  const content = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const x = useRef(0)
  const armed = useRef(false)
  const stop = useRef<() => void>(() => {})
  const latest = useRef(onToggle)
  latest.current = onToggle

  const apply = (v: number) => {
    x.current = v
    if (content.current) content.current.style.transform = `translate3d(${v}px, 0, 0)`
    root.current?.style.setProperty('--pull', String(Math.min(1, v / CHECK_AT)))
  }

  useEffect(() => {
    const el = root.current!
    return attachDrag(el, {
      axis: 'x',
      shouldLock: (dx) => dx > 0,
      onStart: () => {
        stop.current()
        closeOpenRow()
      },
      onMove: ({ dx }) => {
        const v = Math.max(0, dx > CHECK_AT * 1.6 ? CHECK_AT * 1.6 + rubberband(dx - CHECK_AT * 1.6, 300, 0.5) : dx)
        apply(v)
        const nowArmed = v >= CHECK_AT
        if (nowArmed !== armed.current) {
          armed.current = nowArmed
          root.current?.classList.toggle('armed', nowArmed)
          haptic(nowArmed ? 10 : 4)
        }
      },
      onEnd: ({ vx }) => {
        const commit = armed.current || (vx > 0.6 && x.current > 30)
        armed.current = false
        root.current?.classList.remove('armed')
        if (commit) latest.current()
        stop.current = spring(x.current, 0, vx, apply, undefined, { stiffness: 380, damping: 36 })
      },
    })
  }, [])

  return (
    <div ref={root} className={`swipe-row check-row ${checked ? 'is-checked' : ''} ${className}`}>
      <div className="row-check-bg" aria-hidden="true">
        <CheckIcon size={22} />
        <span>{checked ? 'Put back' : 'Got it'}</span>
      </div>
      <div ref={content} className="swipe-content">
        {children}
      </div>
    </div>
  )
}
