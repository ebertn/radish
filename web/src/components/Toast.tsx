import { useEffect, useRef, useSyncExternalStore } from 'react'
import { attachDrag, rubberband } from '../gestures'

let message: { text: string; id: number } | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function dismiss() {
  clearTimeout(timer)
  message = null
  emit()
}

export function toast(text: string) {
  message = { text, id: Date.now() }
  clearTimeout(timer)
  timer = setTimeout(dismiss, 2600)
  emit()
}

// Swipe it down to put it away early. Holding it keeps it up until you let go.
export function Toast() {
  const ref = useRef<HTMLDivElement>(null)
  const m = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => message,
  )

  useEffect(() => {
    const el = ref.current!
    const place = (dy: number | null) => {
      el.style.transition = dy === null ? '' : 'none'
      el.style.transform = dy === null ? '' : `translate(-50%, ${dy}px)`
      el.style.opacity = dy === null ? '' : String(Math.max(0, 1 - dy / 60))
    }
    return attachDrag(el, {
      axis: 'y',
      onStart: () => clearTimeout(timer),
      onMove: ({ dy }) => place(dy > 0 ? dy : rubberband(dy, 60, 0.3)),
      onEnd: ({ dy, vy }) => {
        if (dy > 24 || vy > 0.3) {
          // Keep going down from where the finger let go, then fade, instead of springing back first.
          el.style.transition = 'opacity 0.2s, transform 0.2s ease-out'
          el.style.transform = `translate(-50%, ${Math.max(dy, 0) + 30}px)`
          el.style.opacity = '0'
          dismiss()
          setTimeout(() => place(null), 220)
        } else {
          place(null)
          timer = setTimeout(dismiss, 1600)
        }
      },
    })
  }, [])

  return (
    <div ref={ref} className={`toast${m ? ' show' : ''}`} role="status" aria-live="polite">
      {m?.text}
    </div>
  )
}
