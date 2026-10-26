import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

// Theme colors from styles.css: knock-outs inside filled glyphs, and the gap stroke that separates
// overlapping shapes from the card behind them.
const CUTOUT = 'var(--cutout)'
const GAP = 'var(--card)'

function Svg({ size = 24, children, ...rest }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  )
}

export const HomeIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} viewBox="0 0 30 26" strokeWidth={2.4}>
    {filled ? (
      <>
        <path d="M15 1.6 1.8 13.2h3.4V25h7.3v-7.4h5V25h7.3V13.2h3.4L23.6 9V3h-3.3v3.1Z" fill="currentColor" stroke="none" />
        <rect x="12.6" y="17.4" width="4.8" height="7.6" style={{ fill: CUTOUT }} stroke="none" />
      </>
    ) : (
      <>
        <path d="M2.5 13 15 2.4 27.5 13M5.8 10.5V24.6h18.4V10.5M22 5V8.6" />
        <rect x="12.4" y="17" width="5.2" height="7.6" fill="currentColor" stroke="none" />
      </>
    )}
  </Svg>
)

export const FridgeIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} viewBox="0 0 20 30" strokeWidth={2.2}>
    {filled ? (
      <>
        <rect x="1.5" y="1.2" width="17" height="27.6" rx="3" fill="currentColor" stroke="none" />
        <path d="M1.5 11.4h17" style={{ stroke: CUTOUT }} strokeWidth={1.6} />
        <path d="M5.4 4.6v3.6M5.4 14.8v5" style={{ stroke: CUTOUT }} strokeWidth={2} />
      </>
    ) : (
      <>
        <rect x="2" y="1.6" width="16" height="26.8" rx="2.8" />
        <path d="M2 11.4h16M5.6 4.8v3.4M5.6 14.8v5" />
      </>
    )}
  </Svg>
)

export const CalendarIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} viewBox="0 0 30 28" strokeWidth={2.2}>
    <rect x="2" y="2.5" width="26" height="23.5" rx="3.6" fill={filled ? 'currentColor' : 'none'} />
    <path d="M2 8.6h26" strokeWidth={filled ? 0 : 2.2} />
    {!filled && <rect x="2" y="2.5" width="26" height="6.4" rx="3" fill="currentColor" stroke="none" />}
    <g style={{ fill: filled ? CUTOUT : 'currentColor' }} stroke="none">
      {[0, 1, 2, 3].map((c) => (
        <circle key={`a${c}`} cx={10.5 + c * 3.4} cy={13} r={1.05} />
      ))}
      {[0, 1, 2, 3, 4].map((c) => (
        <circle key={`b${c}`} cx={7.1 + c * 3.4} cy={16.6} r={1.05} />
      ))}
      {[0, 1, 2, 3].map((c) => (
        <circle key={`c${c}`} cx={7.1 + c * 3.4} cy={20.2} r={1.05} />
      ))}
    </g>
  </Svg>
)

export const CartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} viewBox="0 0 30 28" strokeWidth={2.4}>
    <path d="M1.5 2.5h4.2l3.4 15.3h15.6l2.9-11.3H7" fill={filled ? 'currentColor' : 'none'} />
    <circle cx="10.6" cy="23.6" r="2.1" fill="currentColor" stroke="none" />
    <circle cx="22.6" cy="23.6" r="2.1" fill="currentColor" stroke="none" />
  </Svg>
)

export const PersonIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} viewBox="0 0 24 26" strokeWidth={2.2}>
    {filled ? (
      <>
        <circle cx="12" cy="7" r="5.6" fill="currentColor" stroke="none" />
        <path d="M1.4 24.6c0-4.8 4.4-8.4 10.6-8.4s10.6 3.6 10.6 8.4Z" fill="currentColor" stroke="none" />
      </>
    ) : (
      <>
        <circle cx="12" cy="7" r="5.2" />
        <path d="M1.8 24.2c0-4.6 4.3-7.8 10.2-7.8s10.2 3.2 10.2 7.8Z" />
      </>
    )}
  </Svg>
)

export const ThumbUp = ({ filled = true, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} viewBox="0 0 24 24" strokeWidth={1.7}>
    <path
      d="M7.2 10.4 11 3.2c1.6 0 2.7 1.3 2.4 2.9l-.7 3.6h5.6c1.5 0 2.6 1.4 2.2 2.9l-1.8 6.9c-.3 1.1-1.3 1.9-2.4 1.9H7.2ZM2.6 10.4h3v11h-3Z"
      fill={filled ? 'currentColor' : 'none'}
    />
  </Svg>
)

export const ThumbDown = ({ filled = true, ...p }: P & { filled?: boolean }) => (
  <ThumbUp filled={filled} {...p} style={{ transform: 'scale(-1, -1)', ...p.style }} />
)

export const SwapIcon = (p: P) => (
  <Svg {...p} strokeWidth={2.4}>
    <path d="M4.2 11a7.9 7.9 0 0 1 13.6-4.6M19.8 13a7.9 7.9 0 0 1-13.6 4.6" />
    <path d="M18.4 2.6v4.4H14M5.6 21.4V17H10" />
  </Svg>
)

export const DotsIcon = (p: P) => (
  <Svg {...p} viewBox="0 0 18 6">
    <g fill="currentColor" stroke="none">
      <circle cx="2.2" cy="3" r="2" />
      <circle cx="9" cy="3" r="2" />
      <circle cx="15.8" cy="3" r="2" />
    </g>
  </Svg>
)

export const ShareIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.7}>
    <path d="M8.4 9.4H6.6a1.6 1.6 0 0 0-1.6 1.6v9a1.6 1.6 0 0 0 1.6 1.6h10.8a1.6 1.6 0 0 0 1.6-1.6v-9a1.6 1.6 0 0 0-1.6-1.6h-1.8M12 2.4v12M8.2 6 12 2.2 15.8 6" />
  </Svg>
)

export const BookmarkIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p} strokeWidth={1.7}>
    <path d="M6 2.6h12v19l-6-5.2-6 5.2Z" fill={filled ? 'currentColor' : 'none'} />
  </Svg>
)

export const ArrowUp = (p: P) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M12 20V4M6 10l6-6 6 6" />
  </Svg>
)

export const ArrowRight = (p: P) => (
  <Svg {...p} strokeWidth={2.4}>
    <path d="M4 12h15M13 6l6 6-6 6" />
  </Svg>
)

export const PencilIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.8}>
    <path d="m4 20 1-4.4L16.2 4.4a1.9 1.9 0 0 1 2.7 0l.7.7a1.9 1.9 0 0 1 0 2.7L8.4 19Z" />
  </Svg>
)

export const QuestionIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.8}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M9.4 9.2a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.2-2.6 3.9" />
    <circle cx="12" cy="17.2" r=".6" fill="currentColor" />
  </Svg>
)

export const InfoIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.8}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 11v6" />
    <circle cx="12" cy="7.6" r=".7" fill="currentColor" />
  </Svg>
)

export const CheckCircle = (p: P) => (
  <Svg {...p} strokeWidth={2}>
    <circle cx="12" cy="12" r="9.6" />
    <path d="m7.6 12.2 3 3 5.8-6.2" />
  </Svg>
)

export const CheckIcon = (p: P) => (
  <Svg {...p} strokeWidth={2.6}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
)

export const TimerIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.8}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l-3 2" />
  </Svg>
)

export const ChevronLeft = (p: P) => (
  <Svg {...p} strokeWidth={2.6}>
    <path d="M15 4.5 7.5 12l7.5 7.5" />
  </Svg>
)

export const ChevronRight = (p: P) => (
  <Svg {...p} strokeWidth={2}>
    <path d="m9 4.5 7.5 7.5L9 19.5" />
  </Svg>
)

export const UpDownIcon = (p: P) => (
  <Svg {...p} strokeWidth={2}>
    <path d="m7.5 9 4.5-4.5L16.5 9M7.5 15l4.5 4.5 4.5-4.5" />
  </Svg>
)

export const LockIcon = (p: P) => (
  <Svg {...p} strokeWidth={2.2}>
    <rect x="4.5" y="10.4" width="15" height="11" rx="2" fill="currentColor" />
    <path d="M8 10.4V7.4a4 4 0 0 1 8 0v3" />
  </Svg>
)

export const SearchIcon = (p: P) => (
  <Svg {...p} strokeWidth={2.4}>
    <circle cx="10.5" cy="10.5" r="6.8" />
    <path d="m15.6 15.6 5 5" />
  </Svg>
)

export const TruckIcon = (p: P) => (
  <Svg {...p} viewBox="0 0 28 24" strokeWidth={2}>
    <path d="M2 4.5h14v12.6H2ZM16 9h5.2l4 4.6v3.5H16" />
    <circle cx="6.6" cy="18.4" r="2.4" style={{ fill: CUTOUT }} />
    <circle cx="20.6" cy="18.4" r="2.4" style={{ fill: CUTOUT }} />
  </Svg>
)

export const SnowflakeIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.8}>
    <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" />
    <path d="m9.4 3.6 2.6 2.6 2.6-2.6M9.4 20.4l2.6-2.6 2.6 2.6M3.4 10.4l3.6-1-1-3.6M20.6 13.6l-3.6 1 1 3.6M6 18.2l1-3.6-3.6-1M18 5.8l-1 3.6 3.6 1" />
  </Svg>
)

export const DropIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 2.6c3.6 4.6 6.2 8.4 6.2 12a6.2 6.2 0 0 1-12.4 0c0-3.6 2.6-7.4 6.2-12Z" fill="currentColor" stroke="none" />
  </Svg>
)

export const LeafIcon = (p: P) => (
  <Svg {...p}>
    <path d="M20 3.6C9.6 3.6 4 8.6 4 15.2c0 1.6.4 3 1 4.2 5-6.6 8.6-8.2 11-8.8-3.6 2-7.8 5.4-10 9.8 1 .6 2.4.8 3.6.8 7 0 10.4-6.2 10.4-17.6Z" fill="currentColor" stroke="none" />
  </Svg>
)

export const JarIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7.4 2.8h9.2v3H7.4ZM6.6 7.4h10.8a1.6 1.6 0 0 1 1.6 1.6v10.6a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 19.6V9a1.6 1.6 0 0 1 1.6-1.6Z" fill="currentColor" stroke="none" />
  </Svg>
)

export const ChatIcon = (p: P) => (
  <Svg {...p} viewBox="0 0 28 24">
    <path d="M3.6 2h11.6a2.4 2.4 0 0 1 2.4 2.4v6.4a2.4 2.4 0 0 1-2.4 2.4H8.2L4.4 16.6v-3.4h-.8A2.4 2.4 0 0 1 1.2 10.8V4.4A2.4 2.4 0 0 1 3.6 2Z" fill="#5cb85c" stroke="none" />
    <path d="M11.4 6.6h12.2a2.6 2.6 0 0 1 2.6 2.6v7a2.6 2.6 0 0 1-2.6 2.6h-.8v3.6L19 18.8h-7.6a2.6 2.6 0 0 1-2.6-2.6v-7a2.6 2.6 0 0 1 2.6-2.6Z" fill="#4caa50" style={{ stroke: GAP }} strokeWidth={1.4} />
    <path d="M13.8 11.2h7.6M13.8 14.4h5" stroke="#fff" strokeWidth={1.6} />
  </Svg>
)

export const PlaneIcon = (p: P) => (
  <Svg {...p}>
    <path d="M21.6 2.4 2.4 10.2l7.4 3.2Zm0 0-11.8 11 3.2 7.4Z" style={{ fill: 'var(--link)' }} stroke="none" />
    <path d="M9.8 13.4 21.6 2.4" style={{ stroke: GAP }} strokeWidth={1.2} />
  </Svg>
)

export const VerifiedIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.8}>
    <path d="M12 2.2 14.3 4l2.9-.3.9 2.8 2.6 1.4-.6 2.9 1.4 2.6-2.1 2 .1 2.9-2.8.8-1.5 2.5-2.8-.9L12 21.8l-2.4-1.7-2.8.9-1.5-2.5-2.8-.8.1-2.9-2.1-2 1.4-2.6-.6-2.9 2.6-1.4.9-2.8 2.9.3Z" />
    <path d="m8.4 12.2 2.4 2.4 4.8-5.2" />
  </Svg>
)

export const PeopleIcon = (p: P) => (
  <Svg {...p} viewBox="0 0 26 24" strokeWidth={1.7}>
    <circle cx="8" cy="7.4" r="3.4" />
    <path d="M1.4 19.6c0-3.4 3-5.8 6.6-5.8s6.6 2.4 6.6 5.8Z" />
    <circle cx="17.6" cy="7.4" r="3.4" />
    <path d="M14.4 14.1c1-.2 2-.3 3.2-.3 3.6 0 6.6 2.4 6.6 5.8h-9.6" />
  </Svg>
)

export const SparklesIcon = (p: P) => (
  <Svg {...p}>
    <g fill="currentColor" stroke="none">
      <path d="M13 6.5c.6 4.4 2.1 5.9 6.5 6.5-4.4.6-5.9 2.1-6.5 6.5-.6-4.4-2.1-5.9-6.5-6.5 4.4-.6 5.9-2.1 6.5-6.5Z" />
      <path d="M6 2c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3Z" />
      <path d="M10.2 1c.15.9.5 1.25 1.4 1.4-.9.15-1.25.5-1.4 1.4-.15-.9-.5-1.25-1.4-1.4.9-.15 1.25-.5 1.4-1.4Z" />
    </g>
  </Svg>
)

export const TicketIcon = (p: P) => (
  <Svg {...p} viewBox="0 0 26 24" strokeWidth={1.7}>
    <path d="M3.6 5.4h18.8a1.4 1.4 0 0 1 1.4 1.4v2.6a2.6 2.6 0 0 0 0 5.2v2.6a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4v-2.6a2.6 2.6 0 0 0 0-5.2V6.8a1.4 1.4 0 0 1 1.4-1.4Z" />
    <rect x="6.4" y="8.4" width="13.2" height="7.2" rx="1" />
    <path d="M9 8.4v7.2M17 8.4v7.2" />
  </Svg>
)

export const HistoryIcon = (p: P) => (
  <Svg {...p} strokeWidth={1.7}>
    <path d="M3.6 12a8.4 8.4 0 1 0 2.5-6M3.4 3.6v3.6H7" />
    <path d="M12 7.6V12l3 2" />
  </Svg>
)

export const MinusIcon = (p: P) => (
  <Svg {...p} strokeWidth={2.6}>
    <path d="M6 12h12" />
  </Svg>
)

export const PlusIcon = (p: P) => (
  <Svg {...p} strokeWidth={2.6}>
    <path d="M12 6v12M6 12h12" />
  </Svg>
)

export const CloseIcon = (p: P) => (
  <Svg {...p} strokeWidth={2.4}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
)

export const TrashIcon = (p: P) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M4 6.5h16M9.5 6.5V4.2h5v2.3M6.4 6.5l.9 13.3a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5l.9-13.3" />
  </Svg>
)

export const LinkOutIcon = (p: P) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v4.4a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 18.4V7.6A1.6 1.6 0 0 1 5.6 6H10" />
  </Svg>
)

export const StarIcon = (p: P) => (
  <Svg {...p}>
    <path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9Z" fill="currentColor" stroke="none" />
  </Svg>
)
