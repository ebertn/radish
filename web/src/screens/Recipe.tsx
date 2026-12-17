import type React from 'react'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { ingredientPhoto, type IsoDate, type Recipe as RecipeT, type Step, type Weekday } from '../../../shared/domain'
import { formatIngredient, scaleAmount } from '../../../shared/quantity'
import { ArrowUp, BookmarkIcon, CheckCircle, ChevronLeft, PencilIcon, QuestionIcon, ShareIcon, ThumbDown, ThumbUp, TimerIcon } from '../components/Icons'
import { SnapPager } from '../components/SnapPager'
import { toast } from '../components/Toast'
import { ensureCatalog, markCooked, toggleFavorite, useRecipe, vote } from '../data'
import { todayIso } from '../dates'
import { minutes, money, plural, titleCase } from '../format'
import { back, openSheet } from '../nav'
import { useApp } from '../state'
import { ring, unlockAudio } from '../chime'
import { askCourseFix, askDontRecommend } from './Sheets'

export function RecipeScreen({ id, weekStart, day }: { id: string; weekStart?: IsoDate; day?: Weekday }) {
  const recipe = useRecipe(id)
  // Opened from a planned night, the recipe cooks for that night's count, the one its groceries were bought for.
  const servings = useApp((s) => {
    const night = weekStart !== undefined && day !== undefined ? s.plans[weekStart]?.plan.dinners.find((d) => d.day === day && d.recipeId === id) : undefined
    return night ? (night.servings ?? s.settings.people) : (s.recipeServings[id] ?? s.settings.people)
  })
  useEffect(ensureCatalog, [])

  return (
    <div className="recipe">
      <button type="button" className="back-btn" aria-label="Back" onClick={back}>
        <ChevronLeft size={22} />
      </button>
      <div className="recipe-scroll">
        {recipe ? <RecipeBody recipe={recipe} servings={servings} weekStart={weekStart} day={day} /> : <RecipeSkeleton />}
      </div>
      {recipe && <CookedBar recipe={recipe} />}
    </div>
  )
}

function RecipeSkeleton() {
  return (
    <>
      <div className="hero sk" />
      <div className="recipe-sheet">
        <div className="sk sk-line big" style={{ width: '70%', height: 30 }} />
        <div className="sk sk-line big" style={{ width: '50%', height: 30 }} />
      </div>
    </>
  )
}

function RecipeBody({ recipe, servings, weekStart, day }: { recipe: RecipeT; servings: number; weekStart?: IsoDate; day?: Weekday }) {
  const thumbs = useApp((s) => s.thumbs[recipe.id]) ?? { up: 0, down: 0, mine: 0 }
  const favorite = useApp((s) => s.favorites.some((f) => f.recipeId === recipe.id))
  const catalog = useApp((s) => s.catalog)
  const cost = useApp((s) => {
    const plans = weekStart ? [s.plans[weekStart]] : Object.values(s.plans)
    for (const r of plans) {
      const d = r?.plan.dinners.find((x) => x.recipeId === recipe.id && (day === undefined || x.day === day))
      if (d) return d.costPerServing
    }
    return null
  })
  const sides = recipe.sides ?? []
  const photos = useMemo(() => {
    const byId = new Map((catalog ?? []).map((c) => [c.id, c]))
    const seen = new Map<string, { name: string; src: string }>()
    for (const i of recipe.ingredients) {
      const item = i.itemId ? byId.get(i.itemId) : undefined
      const src = item && ingredientPhoto(item)
      if (item && src && !seen.has(item.id)) seen.set(item.id, { name: i.name, src })
    }
    return [...seen.values()]
  }, [catalog, recipe])
  const stepCount = recipe.phases.reduce((n, p) => n + p.steps.length, 0)
  // Every part of the dinner that has an NYT page. Radish's own basic sides have none.
  const links = [{ title: recipe.title, url: recipe.url }, ...sides.filter((x) => x.url)].map(({ title, url }) => ({ title, url }))

  const share = async () => {
    const also = links.slice(1).map((l) => `\n${l.title}: ${l.url}`).join('')
    const data = { title: recipe.title, text: `${recipe.title} — tonight's dinner${also}`, url: recipe.url }
    try {
      if (navigator.share) await navigator.share(data)
      else {
        await navigator.clipboard.writeText(links.map((l) => l.url).join('\n'))
        toast(links.length > 1 ? 'Links copied' : 'Link copied')
      }
    } catch {
      // Share sheet dismissed.
    }
  }

  return (
    <>
      <Hero main={recipe.image} sides={sides.slice(0, 2).map((x) => x.image)} />
      <article className="recipe-sheet">
        <div className="recipe-title-row">
          <div>
            <h1 className="recipe-title">{recipe.title}</h1>
            {sides.length > 0 && <p className="recipe-sides">with {sides.map((x) => x.title.toLowerCase()).join(' & ')}</p>}
          </div>
          <div className="recipe-actions">
            <div className="recipe-icons">
              <button type="button" aria-label="Share" onClick={share}>
                <ShareIcon size={26} />
              </button>
              <button type="button" aria-label={favorite ? 'Remove from favorites' : 'Save to favorites'} aria-pressed={favorite} className={favorite ? 'on' : ''} onClick={() => toggleFavorite(recipe)}>
                <BookmarkIcon size={26} filled={favorite} />
              </button>
            </div>
            <button type="button" className="print-link" onClick={() => openSheet('print', { links })}>
              <ArrowUp size={11} /> Print recipe
            </button>
          </div>
        </div>

        <div className="make-row">
          <div>
            <div className="label">Make in</div>
            <div className="make-time">{minutes(recipe.totalMinutes)}</div>
          </div>
          <div className="make-thumbs">
            <span className="thumb up">
              <ThumbUp size={14} />
              {thumbs.up}
            </span>
            <span className="thumb down">
              <ThumbDown size={14} />
              {thumbs.down}
            </span>
          </div>
          <button type="button" className="serv-pill" onClick={() => openSheet('servings', { id: recipe.id, weekStart, day })}>
            <b>{servings}</b> serv. <PencilIcon size={15} />
          </button>
        </div>

        <SnapPager label="Recipe stats" className="stats">
          <div className="stats-page">
            <Stat label="Difficulty" value={recipe.difficulty} />
            <Stat label="Items" value={String(recipe.ingredients.length)} />
            <Stat
              label={
                <>
                  Cleanup{' '}
                  <button type="button" className="q-btn" aria-label="About cleanup" onClick={() => toast('Cleanup counts the pans, bowls and boards you’ll wash.')}>
                    <QuestionIcon size={16} />
                  </button>
                </>
              }
              value={recipe.cleanup}
            />
          </div>
          <div className="stats-page">
            <Stat label="Per serving" value={cost !== null ? money(cost) : '—'} />
            <Stat label="NYT rating" value={`${recipe.rating.toFixed(1)}★ (${compact(recipe.ratingCount)})`} />
            <Stat label="Cuisine" value={recipe.cuisine || '—'} />
          </div>
          {recipe.cookMinutes !== null && (
            <div className="stats-page">
              <Stat label="Prep" value={recipe.prepMinutes !== null ? minutes(recipe.prepMinutes) : '—'} />
              <Stat label="Cook" value={minutes(recipe.cookMinutes)} />
              <Stat label="Total" value={minutes(recipe.totalMinutes)} />
            </div>
          )}
        </SnapPager>

        <h2 className="caps-heading">Ingredients</h2>
        <div className="ing-grid">
          {photos.map((p) => (
            <img key={p.src} src={p.src} alt={p.name} loading="lazy" draggable={false} />
          ))}
        </div>
        <table className="ing-table">
          <tbody>
            {recipe.ingredients.map((i, n) => {
              const [amount, name] = formatIngredient(i.name, scaleAmount(i.amount, servings), i.unit)
              return (
                <Fragment key={`${i.part ?? ''}|${i.raw}`}>
                  {sides.length > 0 && i.part !== recipe.ingredients[n - 1]?.part && (
                    <tr className="ing-part">
                      <th colSpan={2}>{i.part}</th>
                    </tr>
                  )}
                  <tr>
                    <td className="amt">{i.amount === null ? 'to taste' : amount}</td>
                    <td className="name">{titleCase(name)}</td>
                  </tr>
                </Fragment>
              )
            })}
          </tbody>
        </table>
        <p className="measure-note">
          Measurements are for {plural(servings, 'serving')}.
          {/* NYT's steps say "drizzle with 2 tablespoons oil" for its own yield; the list above is what to use. */}
          {recipe.servings !== servings && ` Amounts in the steps are NYT's, for ${plural(recipe.servings, 'serving')}.`}
        </p>

        <div className="directions-head">
          <h2>Directions</h2>
          <span className="label">
            {plural(recipe.phases.length, 'phase')} · {plural(stepCount, 'step')}
          </span>
        </div>
        {recipe.phases.map((p, n) => (
          <section key={`${n}:${p.title}`} className="phase">
            <header>
              <h3>{p.title}</h3>
              {p.minutes > 0 && <span>{minutes(p.minutes)}</span>}
            </header>
            <ol>
              {p.steps.map((s, k) => (
                <li key={k}>
                  <span className="step-n">{String(k + 1).padStart(2, '0')}</span>
                  <div>
                    <p>
                      <b>{s.verb}</b> {s.text}
                    </p>
                    {s.timer && <TimerChip timer={s.timer} />}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}

        <div className="rate">
          <p>
            Was this recipe good? <span className="new-badge">New</span>
          </p>
          <div className="rate-btns">
            <button type="button" className={thumbs.mine === 1 ? 'on' : ''} aria-pressed={thumbs.mine === 1} aria-label="Thumbs up" onClick={() => vote(recipe.id, 1)}>
              <ThumbUp size={24} filled={thumbs.mine === 1} /> {thumbs.up}
            </button>
            <button type="button" className={thumbs.mine === -1 ? 'on' : ''} aria-pressed={thumbs.mine === -1} aria-label="Thumbs down" onClick={() => vote(recipe.id, -1)}>
              <ThumbDown size={24} filled={thumbs.mine === -1} /> {thumbs.down}
            </button>
          </div>
          <button type="button" className="dont-recommend" onClick={() => askDontRecommend({ recipeId: recipe.id.split('+')[0]!, title: recipe.title, image: recipe.image, cuisine: recipe.cuisine }, sides)}>
            Don’t recommend this
          </button>
          <button type="button" className="dont-recommend" onClick={() => askCourseFix({ recipeId: recipe.id.split('+')[0]!, title: recipe.title, image: recipe.image, cuisine: recipe.cuisine }, sides)}>
            Main or side?
          </button>
          <p className="footnote">Ratings are new — the counts are still filling in.</p>
          {links.map((l) => (
            <a key={l.url} className="nyt-link" href={l.url} target="_blank" rel="noreferrer">
              {links.length > 1 ? `${l.title} on NYT Cooking` : 'Original recipe on NYT Cooking'}
            </a>
          ))}
          {recipe.macros && (
            <p className="macros">
              Per serving · {recipe.macros.calories} cal · {recipe.macros.protein}g protein · {recipe.macros.carbs}g carbs · {recipe.macros.fat}g fat ({recipe.macros.satFat}g sat) ·{' '}
              {recipe.macros.fiber}g fiber · {recipe.macros.sodium.toLocaleString()}mg sodium
            </p>
          )}
        </div>
      </article>
    </>
  )
}

function compact(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n)
}

function Stat({ label, value }: { label: React.ReactNode; value: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  )
}

function TimerChip({ timer }: { timer: NonNullable<Step['timer']> }) {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [silence, setSilence] = useState<(() => void) | null>(null)
  useEffect(() => {
    if (endsAt === null) return
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= endsAt) {
        clearInterval(t)
        setEndsAt(null)
        navigator.vibrate?.([200, 100, 200])
        const stop = ring()
        setSilence(() => () => {
          stop()
          setSilence(null)
        })
        toast('Timer done')
      }
    }, 250)
    return () => clearInterval(t)
  }, [endsAt])

  const label = timer.minMinutes === timer.maxMinutes ? `${timer.maxMinutes} m` : `${timer.minMinutes}-${timer.maxMinutes} m`
  const left = endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000))
  return (
    <button
      type="button"
      className={`timer-chip${endsAt !== null || silence ? ' running' : ''}`}
      aria-label={silence ? 'Silence timer' : endsAt !== null ? 'Stop timer' : `Start ${label} timer`}
      onClick={() => {
        // A tap while it rings only silences it.
        if (silence) return silence()
        if (endsAt === null) unlockAudio()
        setNow(Date.now())
        setEndsAt(endsAt === null ? Date.now() + timer.maxMinutes * 60_000 : null)
      }}
    >
      <TimerIcon size={13} />
      {silence ? 'Done' : endsAt !== null ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : label}
    </button>
  )
}

function CookedBar({ recipe }: { recipe: RecipeT }) {
  const cookedToday = useApp((s) => s.cooked.some((c) => c.recipeId === recipe.id && c.date === todayIso()))
  const [done, setDone] = useState(false)
  return (
    <div className="cooked-bar">
      <button
        type="button"
        className={`cooked-btn${done || cookedToday ? ' done' : ''}`}
        onClick={() => {
          if (done) return
          markCooked(recipe)
          setDone(true)
          navigator.vibrate?.(12)
          toast('Nice. Leftovers moved to your Kitchen.')
        }}
      >
        <CheckCircle size={22} /> {done ? 'Cooked' : 'I cooked it'}
      </button>
    </div>
  )
}

// The main fills the left of the photo; each side gets a wedge on the right, its photo centered in that wedge.
// Shapes are in percent of the hero box; the white lines trace the same edges.
const WEDGES: Record<number, { clip: string; box: React.CSSProperties }[]> = {
  1: [{ clip: 'polygon(100% 0, 100% 100%, 30% 100%)', box: { left: '30%', width: '70%', top: 0, height: '100%' } }],
  2: [
    { clip: 'polygon(100% 0, 100% 100%, 65% 50%)', box: { left: '62%', width: '38%', top: 0, height: '100%' } },
    { clip: 'polygon(65% 50%, 100% 100%, 30% 100%)', box: { left: '30%', width: '70%', top: '45%', height: '55%' } },
  ],
}
const CUTS: Record<number, string[]> = { 1: ['M100 0 L30 100'], 2: ['M100 0 L30 100', 'M65 50 L100 100'] }

function Hero({ main, sides }: { main: string; sides: string[] }) {
  const wedges = WEDGES[sides.length] ?? []
  return (
    <div className="hero">
      <img src={main} alt="" draggable={false} style={sides.length ? { clipPath: 'polygon(0 0, 100% 0, 30% 100%, 0 100%)' } : undefined} />
      {sides.map((src, n) => (
        <div key={n} className="hero-side" style={{ clipPath: wedges[n]!.clip }}>
          <img src={src} alt="" draggable={false} style={wedges[n]!.box} />
        </div>
      ))}
      {sides.length > 0 && (
        <svg className="hero-cuts" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {CUTS[sides.length]!.map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      )}
    </div>
  )
}
