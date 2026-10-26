import { useApp } from '../state'

// The chosen app icon beside the wordmark; the mark is an alpha mask so it takes the theme's ink color.
export function Logo() {
  const icon = useApp((s) => s.appIcon)
  return (
    <div className="logo" role="img" aria-label="TapCook">
      <span className="logo-mark" aria-hidden="true" style={{ ['--mark' as string]: `url(/icons/${icon}/mark.png)` }} />
      <span className="logo-word">TapCook</span>
    </div>
  )
}
