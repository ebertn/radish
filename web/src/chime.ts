// Kitchen-timer ring through Web Audio. iOS only lets a page make sound after a tap, so the tap that
// starts a timer calls unlockAudio(); ring() can then play when the timer ends, with no tap.

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } }

let ctx: AudioContext | null = null

export function unlockAudio() {
  ctx ??= new AudioContext()
  void ctx.resume()
  // A silent one-sample buffer, played inside the tap, is what unlocks older iOS.
  const source = ctx.createBufferSource()
  source.buffer = ctx.createBuffer(1, 1, 22050)
  source.connect(ctx.destination)
  source.start()
}

const RINGS = 5 // about 7 seconds
const PATTERN = [0, 0.18, 0.36] // three quick beeps per ring
const RING_GAP = 1.4

// Rings a few times. Returns a function that stops it early.
export function ring(): () => void {
  if (!ctx) return () => {}
  const audio = ctx
  void audio.resume()
  // Ring through the silent switch like the Clock app's timer; back to normal once it's done.
  const session = (navigator as AudioSessionNavigator).audioSession
  if (session) session.type = 'playback'
  const gain = audio.createGain()
  gain.connect(audio.destination)
  const start = audio.currentTime + 0.05
  const oscs: OscillatorNode[] = []
  for (let r = 0; r < RINGS; r++) {
    for (const offset of PATTERN) {
      const t = start + r * RING_GAP + offset
      const osc = audio.createOscillator()
      const env = audio.createGain()
      osc.type = 'sine'
      osc.frequency.value = 1760
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(0.5, t + 0.01)
      env.gain.setValueAtTime(0.5, t + 0.11)
      env.gain.linearRampToValueAtTime(0, t + 0.13)
      osc.connect(env).connect(gain)
      osc.start(t)
      osc.stop(t + 0.14)
      oscs.push(osc)
    }
  }
  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    for (const o of oscs) {
      try {
        o.stop()
      } catch {
        // Already stopped.
      }
    }
    gain.disconnect()
    if (session) session.type = 'auto'
  }
  oscs[oscs.length - 1]!.onended = stop
  return stop
}
