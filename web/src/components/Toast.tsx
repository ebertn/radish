import { useSyncExternalStore } from 'react'

let message: { text: string; id: number } | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(text: string) {
  message = { text, id: Date.now() }
  clearTimeout(timer)
  timer = setTimeout(() => {
    message = null
    emit()
  }, 2600)
  emit()
}

export function Toast() {
  const m = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => message,
  )
  return (
    <div className={`toast${m ? ' show' : ''}`} role="status" aria-live="polite">
      {m?.text}
    </div>
  )
}
