// Pointer-gesture plumbing shared by the custom swipes: axis locking, gesture ownership between
// nested swipe areas, velocity tracking, iOS rubber-banding, and spring settling.

const SLOP = 8

// Which handler owns each active pointer. Inner areas (rows) see pointer events before outer ones
// (pagers) because events bubble, so the innermost area that locks wins.
const owners = new Map<number, object>()

export interface DragInfo {
  dx: number
  dy: number
  vx: number // px/ms
  vy: number
  event: PointerEvent
}

export interface DragOptions {
  axis: 'x' | 'y'
  // Filter at pointerdown (e.g. edge swipes only start near the edge).
  accept?: (e: PointerEvent) => boolean
  // Called once the gesture has moved past the slop along `axis`; return false to let it go
  // (an outer area may take it).
  shouldLock?: (dx: number, dy: number, e: PointerEvent) => boolean
  onStart?: (e: PointerEvent) => void
  onMove: (d: DragInfo) => void
  onEnd: (d: DragInfo) => void
  onCancel?: () => void
}

class VelocityTracker {
  private samples: { t: number; x: number; y: number }[] = []
  reset() {
    this.samples = []
  }
  add(e: PointerEvent) {
    const t = e.timeStamp
    this.samples.push({ t, x: e.clientX, y: e.clientY })
    while (this.samples.length > 2 && t - this.samples[0]!.t > 100) this.samples.shift()
  }
  velocity(): { vx: number; vy: number } {
    const s = this.samples
    if (s.length < 2) return { vx: 0, vy: 0 }
    const a = s[0]!
    const b = s[s.length - 1]!
    const dt = Math.max(b.t - a.t, 1)
    return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt }
  }
}

// Attaches an axis-locked drag gesture to `el`. Returns a cleanup function.
export function attachDrag(el: HTMLElement, opts: DragOptions): () => void {
  let pointerId: number | null = null
  let startX = 0
  let startY = 0
  let locked = false
  const tracker = new VelocityTracker()
  const self = {}

  const info = (e: PointerEvent): DragInfo => ({ dx: e.clientX - startX, dy: e.clientY - startY, ...tracker.velocity(), event: e })

  function down(e: PointerEvent) {
    if (pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (opts.accept && !opts.accept(e)) return
    pointerId = e.pointerId
    startX = e.clientX
    startY = e.clientY
    locked = false
    tracker.reset()
    tracker.add(e)
  }

  function move(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    tracker.add(e)
    const dx = e.clientX - startX
    const dy = e.clientY - startY
    if (!locked) {
      if (Math.hypot(dx, dy) < SLOP) return
      const along = opts.axis === 'x' ? Math.abs(dx) : Math.abs(dy)
      const across = opts.axis === 'x' ? Math.abs(dy) : Math.abs(dx)
      const owner = owners.get(e.pointerId)
      if (along <= across || (owner && owner !== self) || (opts.shouldLock && !opts.shouldLock(dx, dy, e))) {
        pointerId = null // not ours: let native scrolling or an outer area have it
        return
      }
      locked = true
      owners.set(e.pointerId, self)
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // Pointer already released.
      }
      // Re-base so the content picks up from where it is instead of jumping by the slop distance.
      if (opts.axis === 'x') startX = e.clientX
      else startY = e.clientY
      opts.onStart?.(e)
    }
    if (e.cancelable) e.preventDefault()
    opts.onMove(info(e))
  }

  function up(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    pointerId = null
    if (owners.get(e.pointerId) === self) owners.delete(e.pointerId)
    // Sample the release too, so a finger that stopped before lifting reads as still, not as a flick.
    tracker.add(e)
    if (locked) {
      swallowNextClick(el)
      opts.onEnd(info(e))
    }
    locked = false
  }

  function cancel(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    pointerId = null
    if (owners.get(e.pointerId) === self) owners.delete(e.pointerId)
    if (locked) opts.onCancel ? opts.onCancel() : opts.onEnd(info(e))
    locked = false
  }

  // Touch scrolling still starts natively along the other axis; block it only once we've locked.
  function touchmove(e: TouchEvent) {
    if (locked && e.cancelable) e.preventDefault()
  }

  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  el.addEventListener('lostpointercapture', cancel)
  el.addEventListener('touchmove', touchmove, { passive: false })
  return () => {
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    el.removeEventListener('lostpointercapture', cancel)
    el.removeEventListener('touchmove', touchmove)
  }
}

// A drag must not also count as a tap on whatever is under the finger. Listen on window in the
// capture phase so this runs before React's delegated handlers on #root.
export function swallowNextClick(el: HTMLElement) {
  const stop = (e: MouseEvent) => {
    if (!el.contains(e.target as Node)) return
    e.stopPropagation()
    e.preventDefault()
    window.removeEventListener('click', stop, true)
  }
  window.addEventListener('click', stop, true)
  setTimeout(() => window.removeEventListener('click', stop, true), 0)
}

// iOS-style resistance past an edge: the further you pull, the less it moves.
export function rubberband(overshoot: number, dimension: number, c = 0.55): number {
  const sign = Math.sign(overshoot)
  const x = Math.abs(overshoot)
  return sign * (1 - 1 / ((x * c) / dimension + 1)) * dimension
}

// Damped spring from `from` to `to`, seeded with the release velocity (px/ms). Returns a cancel fn.
export function spring(
  from: number,
  to: number,
  velocity: number,
  onUpdate: (x: number) => void,
  onDone?: () => void,
  { stiffness = 380, damping = 38 } = {},
): () => void {
  let x = from
  let v = velocity * 1000 // px/s
  let last = performance.now()
  let raf = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    onUpdate(to)
    onDone?.()
    return () => {}
  }
  const tick = (now: number) => {
    let dt = Math.min((now - last) / 1000, 1 / 30)
    last = now
    // Integrate in small steps for stability.
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240)
      const a = -stiffness * (x - to) - damping * v
      v += a * h
      x += v * h
      dt -= h
    }
    if (Math.abs(x - to) < 0.4 && Math.abs(v) < 8) {
      onUpdate(to)
      onDone?.()
      return
    }
    onUpdate(x)
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(raf)
}

// Where a flick should settle among pages: project the release velocity forward, then snap.
export function settleIndex(current: number, offsetPx: number, width: number, vx: number, count: number): number {
  const projected = -offsetPx / width + (-vx * 180) / width
  let target = current
  if (projected > 0.5 || (vx < -0.3 && offsetPx < 0)) target = current + 1
  else if (projected < -0.5 || (vx > 0.3 && offsetPx > 0)) target = current - 1
  return Math.max(0, Math.min(count - 1, target))
}

export function haptic(ms = 8) {
  navigator.vibrate?.(ms)
}

// Touch swipes on a scroll-snap pager are native. Mouse and pen drags don't scroll natively, so map
// them onto scrollLeft and snap on release. Returns a cleanup function.
export function attachMouseSwipe(el: HTMLElement): () => void {
  let id: number | null = null
  let startX = 0
  let startLeft = 0
  let lastX = 0
  let lastT = 0
  let vx = 0
  let dragging = false
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || (e.pointerType === 'mouse' && e.button !== 0)) return
    // Controls that drag sideways themselves (the budget slider) keep their drags.
    if ((e.target as Element).closest('.slider, input, textarea')) return
    id = e.pointerId
    startX = lastX = e.clientX
    startLeft = el.scrollLeft
    lastT = e.timeStamp
    dragging = false
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    const dx = e.clientX - startX
    if (!dragging && Math.abs(dx) > 6) {
      // Dragging past the first or last page has nothing to scroll: leave it to an outer gesture
      // (the recipe's swipe back).
      const max = el.scrollWidth - el.clientWidth
      if ((dx > 0 && startLeft <= 0) || (dx < 0 && startLeft >= max - 1)) {
        id = null
        return
      }
      dragging = true
      el.setPointerCapture(e.pointerId)
      el.style.scrollSnapType = 'none'
    }
    if (!dragging) return
    const dt = Math.max(1, e.timeStamp - lastT)
    vx = 0.8 * ((e.clientX - lastX) / dt) + 0.2 * vx
    lastX = e.clientX
    lastT = e.timeStamp
    el.scrollLeft = startLeft - dx
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    id = null
    if (!dragging) return
    const w = el.clientWidth
    const current = Math.round(startLeft / w)
    const target = settleIndex(current, startLeft - el.scrollLeft, w, vx, Math.round(el.scrollWidth / w))
    el.scrollTo({ left: target * w, behavior: 'smooth' })
    setTimeout(() => (el.style.scrollSnapType = ''), 400)
    swallowNextClick(el)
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
}
