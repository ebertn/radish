import { todayIso } from '../dates'

// Halloween dressing for October: spider web with a hanging spider over a full moon, bats, and
// drifting embers. Drawn in SVG; the gradient behind it stays all year (see base.css).

const ORIGIN = { x: 414, y: -16 }
const SPOKES: [angle: number, length: number][] = [
  [174, 160],
  [158, 182],
  [142, 198],
  [126, 206],
  [111, 214],
  [98, 226],
  [88, 236],
]
const RINGS = [24, 46, 68, 90, 112, 134, 156, 178]

function point(angleDeg: number, r: number) {
  const a = (angleDeg * Math.PI) / 180
  return { x: ORIGIN.x + Math.cos(a) * r, y: ORIGIN.y + Math.sin(a) * r }
}

function webPath(): string {
  let d = ''
  for (const [angle, len] of SPOKES) {
    const end = point(angle, len)
    d += `M${ORIGIN.x} ${ORIGIN.y}L${end.x.toFixed(1)} ${end.y.toFixed(1)}`
  }
  RINGS.forEach((r, k) => {
    for (let i = 0; i < SPOKES.length - 1; i++) {
      const [a1, l1] = SPOKES[i]!
      const [a2, l2] = SPOKES[i + 1]!
      const rr = r + (k % 2 ? 3 : 0) * (i % 2 ? 1 : -1)
      if (rr > l1 - 4 || rr > l2 - 4) continue
      const p = point(a1, rr)
      const q = point(a2, rr)
      const c = point((a1 + a2) / 2, rr * 0.86)
      d += `M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${c.x.toFixed(1)} ${c.y.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`
    }
  })
  return d
}

const WEB = webPath()

const EMBERS = [
  { x: 28, y: 663, d: 0 },
  { x: 30, y: 682, d: 5 },
  { x: 71, y: 660, d: 9 },
  { x: 140, y: 648, d: 3 },
  { x: 160, y: 692, d: 11 },
  { x: 247, y: 744, d: 7 },
  { x: 287, y: 626, d: 13 },
  { x: 307, y: 762, d: 2 },
  { x: 320, y: 691, d: 6 },
  { x: 347, y: 698, d: 10 },
  { x: 160, y: 830, d: 4 },
]

const DUST = Array.from({ length: 70 }, (_, i) => ({
  x: (i * 97.13) % 402,
  y: (i * 211.7 + (i % 7) * 37) % 874,
  r: 0.45 + ((i * 13) % 5) * 0.12,
}))

function Bat({ x, y, scale = 1, className }: { x: number; y: number; scale?: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} className={className}>
      <path
        d="M0 0c-2.2-2.6-5.6-3.6-9.4-3.4 1.4.9 2 2 2 3.2-2.4-.9-4.6-.6-6.6.9 2 .1 3.2.9 3.6 2.4-1.8-.2-3.4.3-4.6 1.4 4.6.3 9.6.8 14.8 4.2.2-1.6.2-3-.2-4.4.3-.8.3-1.6.4-2.4.1.8.1 1.6.4 2.4-.4 1.4-.4 2.8-.2 4.4 5.2-3.4 10.2-3.9 14.8-4.2-1.2-1.1-2.8-1.6-4.6-1.4.4-1.5 1.6-2.3 3.6-2.4-2-1.5-4.2-1.8-6.6-.9 0-1.2.6-2.3 2-3.2C5.6-3.6 2.2-2.6 0 0Z"
        fill="#6f6578"
      />
      <path d="M-1.6 -1.4l.4-2 1.2 1.3 1.2-1.3.4 2Z" fill="#6f6578" />
    </g>
  )
}

export function Decor() {
  const october = todayIso().slice(5, 7) === '10'
  return (
    <div className="decor" aria-hidden="true">
      {october && (
        <svg className="decor-svg" viewBox="0 0 402 874" preserveAspectRatio="xMaxYMin slice">
          <defs>
            <radialGradient id="moon" cx="42%" cy="40%" r="62%">
              <stop offset="0" stopColor="#f9f0cf" />
              <stop offset=".7" stopColor="#f1e3b2" />
              <stop offset="1" stopColor="#e8d49c" />
            </radialGradient>
            <radialGradient id="moonGlow">
              <stop offset=".55" stopColor="#f6e9bf" stopOpacity=".55" />
              <stop offset="1" stopColor="#f6e9bf" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="ember">
              <stop offset="0" stopColor="#e9a067" stopOpacity=".45" />
              <stop offset="1" stopColor="#e9a067" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g fill="#b9b2c0">
            {DUST.map((d, i) => (
              <circle key={i} cx={d.x} cy={d.y} r={d.r} opacity={0.5} />
            ))}
          </g>
          <circle cx="336" cy="70" r="40" fill="url(#moonGlow)" />
          <circle cx="336" cy="70" r="31" fill="url(#moon)" />
          <g fill="#e6d29b" opacity=".55">
            <circle cx="345" cy="82" r="6" />
            <circle cx="326" cy="60" r="4" />
            <circle cx="350" cy="62" r="3" />
            <circle cx="331" cy="84" r="2.6" />
          </g>
          <path d={WEB} stroke="#a7a1ad" strokeWidth=".75" fill="none" opacity=".95" />
          <g className="spider">
            <path d="M336 0V56" stroke="#8d8596" strokeWidth=".6" />
            <g transform="translate(336 62)" stroke="#55495e" strokeWidth="1" fill="none" strokeLinecap="round">
              <path d="M-2.5 -2-6-5.5-8-2.5M-2.8 0-7.4-1.6-9.4 1.4M-2.8 1.4-7 2.2-8.4 6M-2.2 2.6-5 5.6-5.6 8.6" />
              <path d="M2.5 -2 6-5.5 8-2.5M2.8 0 7.4-1.6 9.4 1.4M2.8 1.4 7 2.2 8.4 6M2.2 2.6 5 5.6 5.6 8.6" />
              <ellipse cx="0" cy="2.4" rx="3.6" ry="4.6" fill="#4f4458" stroke="none" />
              <circle cx="0" cy="-3" r="2.4" fill="#4f4458" stroke="none" />
            </g>
          </g>
          <Bat x={297} y={112} scale={1.15} className="bat bat-a" />
          <Bat x={10} y={206} scale={0.9} className="bat bat-b" />
          {EMBERS.map((e, i) => (
            <g key={i} className="ember" style={{ animationDelay: `-${e.d}s` }}>
              <circle cx={e.x} cy={e.y} r="5.5" fill="url(#ember)" />
              <circle cx={e.x} cy={e.y} r="1.6" fill="#e59a5c" />
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}
