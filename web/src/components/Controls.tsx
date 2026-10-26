import { useEffect, useRef, type ReactNode } from 'react'
import { haptic } from '../gestures'
import { MinusIcon, PlusIcon } from './Icons'

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`toggle${on ? ' on' : ''}`}
      onClick={() => {
        haptic()
        onChange(!on)
      }}
    >
      <span className="toggle-knob" />
    </button>
  )
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  children,
  label,
}: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  children: ReactNode
  label: string
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="round-btn" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <MinusIcon size={20} />
      </button>
      {children}
      <button type="button" className="round-btn" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <PlusIcon size={20} />
      </button>
    </div>
  )
}

export function Chip({
  selected,
  onClick,
  children,
  className = '',
}: {
  selected?: boolean
  onClick?: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button type="button" className={`chip${selected ? ' selected' : ''} ${className}`} aria-pressed={selected} onClick={onClick}>
      {children}
    </button>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  className?: string
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div className={`segmented ${className}`} role="tablist" style={{ ['--n' as string]: options.length, ['--i' as string]: index }}>
      <span className="segmented-thumb" />
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// iOS-style slider: a dark track with a white capsule thumb you can grab anywhere along the track.
export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  label: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const frac = (Math.min(max, Math.max(min, value)) - min) / (max - min)
  const latest = useRef({ min, max, step, onChange })
  latest.current = { min, max, step, onChange }

  useEffect(() => {
    const el = ref.current!
    let active: number | null = null
    const thumbW = 37
    const set = (clientX: number) => {
      const { min, max, step, onChange } = latest.current
      const r = el.getBoundingClientRect()
      const f = Math.min(1, Math.max(0, (clientX - r.left - thumbW / 2) / (r.width - thumbW)))
      onChange(Math.round((min + f * (max - min)) / step) * step)
    }
    const down = (e: PointerEvent) => {
      active = e.pointerId
      el.setPointerCapture(e.pointerId)
      el.classList.add('dragging')
      set(e.clientX)
    }
    const move = (e: PointerEvent) => e.pointerId === active && set(e.clientX)
    const up = (e: PointerEvent) => {
      if (e.pointerId !== active) return
      active = null
      el.classList.remove('dragging')
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [])

  return (
    <div
      ref={ref}
      className="slider"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      style={{ ['--f' as string]: frac }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(Math.min(max, value + step))
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(Math.max(min, value - step))
      }}
    >
      <span className="slider-track">
        <span className="slider-fill" />
      </span>
      <span className="slider-thumb" />
    </div>
  )
}

export function PageDots({ count, index, onSelect, label }: { count: number; index: number; onSelect?: (i: number) => void; label: string }) {
  return (
    <div className="page-dots" role="tablist" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <button key={i} type="button" role="tab" aria-selected={i === index} aria-label={`${label} ${i + 1}`} className={i === index ? 'active' : ''} onClick={() => onSelect?.(i)} />
      ))}
    </div>
  )
}
