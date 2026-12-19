import { useEffect, useState, type ReactNode } from 'react'
import { Segmented, Toggle } from '../components/Controls'
import { ArrowRight, BookmarkIcon, ChatIcon, ChevronRight, HistoryIcon, PeopleIcon, PlaneIcon, SparklesIcon, TicketIcon, VerifiedIcon } from '../components/Icons'
import { toast } from '../components/Toast'
import { APP_ICONS } from '../appIcon'
import { recommendAgain, undoCourseFix } from '../data'
import { monthDay } from '../dates'
import { openSheet, push, setTab } from '../nav'
import { currentSubscription, disableReminders, enableReminders, reminderSupport, saveSubscription, sendTestReminder } from '../push'
import { setState, useApp, type RecipeRef, type Theme } from '../state'

const WEEK_STARTS: { value: 'sunday' | 'monday'; label: string }[] = [
  { value: 'sunday', label: 'Sunday' },
  { value: 'monday', label: 'Monday' },
]

const THEMES: { value: Theme; label: string }[] = [
  { value: 'halloween', label: 'Halloween' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const FEEDBACK = 'mailto:hello@tapcook.app?subject=Radish%20feedback'

async function shareApp() {
  const data = { title: 'Radish', text: 'Radish plans a week of NYT Cooking dinners priced at the grocery store near you.', url: location.origin }
  try {
    if (navigator.share) await navigator.share(data)
    else {
      await navigator.clipboard.writeText(`${data.text} ${data.url}`)
      toast('Link copied — paste it to a friend')
    }
  } catch {
    // Share sheet dismissed.
  }
}

export function You() {
  const favorites = useApp((s) => s.favorites)
  const blocked = useApp((s) => s.blocked)
  const courseFixes = useApp((s) => s.courseFixes)
  const cooked = useApp((s) => s.cooked)
  const code = useApp((s) => s.creatorCode)
  const theme = useApp((s) => s.theme)
  const weekStartsOn = useApp((s) => s.weekStartsOn)
  const appIcon = useApp((s) => s.appIcon)

  return (
    <section className="screen you">
      <div className="screen-scroll full">
        <h1 className="large-title">Profile</h1>
        <section className="card promo feedback">
          <h2>
            <ChatIcon size={30} /> Help shape Radish
          </h2>
          <p>We're brand new and reading every piece of feedback. Tell us anything — what's missing, what's broken, what you love.</p>
          <a className="dark-btn" href={FEEDBACK}>
            Send feedback <ArrowRight size={20} />
          </a>
        </section>
        <section className="card promo share">
          <h2>
            <PlaneIcon size={24} /> Share Radish
          </h2>
          <p>Know someone who orders in because nothing's planned?</p>
          <button type="button" className="dark-btn" onClick={shareApp}>
            Send to a friend <ArrowRight size={20} />
          </button>
        </section>

        <section className="card theme-card">
          <div className="label">Theme</div>
          <Segmented options={THEMES} value={theme} onChange={(t) => setState({ theme: t })} />
        </section>

        <section className="card theme-card">
          <div className="label">New week starts</div>
          <Segmented options={WEEK_STARTS} value={weekStartsOn} onChange={(v) => setState({ weekStartsOn: v })} />
          <p className="icon-picker-note">
            {weekStartsOn === 'sunday' ? 'On Sundays, This week is the one starting tomorrow, so you can shop for it.' : 'This week turns over on Monday.'} Dinners run Monday to Sunday either way.
          </p>
        </section>

        <FreezerReminder />

        <section className="card theme-card">
          <div className="label">App icon</div>
          <div className="icon-picker" role="radiogroup" aria-label="App icon">
            {APP_ICONS.map((i) => (
              <button key={i.id} type="button" role="radio" aria-checked={appIcon === i.id} aria-label={i.label} onClick={() => setState({ appIcon: i.id })}>
                <img src={`/icons/${i.id}/icon-192.png`} alt="" draggable={false} />
              </button>
            ))}
          </div>
          <p className="icon-picker-note">Shown in the browser tab now. On your home screen, it applies the next time you add Radish.</p>
        </section>

        <h2 className="list-title">Account</h2>
        <ul className="settings-list">
          <Row icon={<VerifiedIcon size={26} />} onClick={() => openSheet('recipe-source')}>
            NYT Cooking · 4★ and up
          </Row>
          <Row icon={<PeopleIcon size={30} />} onClick={() => openSheet('household')}>
            Household
          </Row>
          <Row icon={<SparklesIcon size={26} />} onClick={() => setTab('plan')}>
            Change plan
          </Row>
          <Row icon={<TicketIcon size={30} />} detail={code || undefined} onClick={() => openSheet('creator-code')}>
            Creator code
          </Row>
        </ul>

        <h2 className="list-title">Your dinners</h2>
        <ul className="settings-list">
          <Row icon={<BookmarkIcon size={26} />} detail={String(favorites.length)}>
            Favorites
          </Row>
          {favorites.map((f) => (
            <RecipeLine key={f.recipeId} r={f} />
          ))}
          <Row icon={<HistoryIcon size={26} />} detail={String(cooked.length)}>
            Cooked history
          </Row>
          {cooked.map((c, i) => (
            <RecipeLine key={`${c.recipeId}-${i}`} r={c} sub={`Cooked ${monthDay(c.date)}`} />
          ))}
        </ul>
        {blocked.length > 0 && (
          <>
            <h2 className="list-title">Not recommending</h2>
            <ul className="settings-list">
              {blocked.map((b) => (
                <li key={b.recipeId}>
                  <div className="settings-row recipe-line">
                    <img src={b.image} alt="" />
                    <span className="row-label">{b.title}</span>
                    <button type="button" className="unblock" onClick={() => recommendAgain(b.recipeId)}>
                      Bring back
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {courseFixes.length > 0 && (
          <>
            <h2 className="list-title">Main or side</h2>
            <ul className="settings-list">
              {courseFixes.map((f) => (
                <li key={f.recipeId}>
                  <div className="settings-row recipe-line">
                    <img src={f.image} alt="" />
                    <span className="row-label">
                      {f.title}
                      <small>{f.course === 'side' ? 'Planned as a side' : 'Planned as a main'}</small>
                    </span>
                    <button type="button" className="unblock" onClick={() => undoCourseFix(f.recipeId)}>
                      Undo
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="footer-note">Your plans are saved to your Radish account.</p>
      </div>
    </section>
  )
}

function FreezerReminder() {
  const support = reminderSupport()
  const [on, setOn] = useState<boolean | null>(null) // null while checking this device
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void currentSubscription().then((sub) => {
      setOn(!!sub)
      // Keeps the server's copy current: the phone's time zone, or a subscription it dropped.
      if (sub) void saveSubscription(sub).catch(() => {})
    })
  }, [])

  const change = async (next: boolean) => {
    setBusy(true)
    try {
      if (next) await enableReminders()
      else await disableReminders()
      setOn(next)
      if (next) toast('Reminders are on')
    } catch (err) {
      toast((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const test = async () => {
    try {
      await sendTestReminder()
      toast('Sent. It should arrive in a few seconds.')
    } catch (err) {
      toast((err as Error).message)
    }
  }

  return (
    <section className="card theme-card">
      <div className="toggle-row reminder-row">
        <span className="label">Freezer reminder</span>
        {support === 'ok' && on !== null && <Toggle on={on} label="Freezer reminder" onChange={(v) => !busy && void change(v)} />}
      </div>
      <p className="icon-picker-note">
        {support === 'install'
          ? 'To get reminders on iPhone, tap Share, then Add to Home Screen, and turn this on in the app it adds.'
          : support === 'unsupported'
            ? 'This browser can’t show reminders.'
            : 'At 8 pm on the night of each week’s last dinner, a notification lists what to put in the freezer.'}
      </p>
      {on && (
        <button type="button" className="reminder-test" onClick={test}>
          Send a test
        </button>
      )}
    </section>
  )
}

function Row({ icon, children, detail, onClick }: { icon: ReactNode; children: ReactNode; detail?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span className="row-icon">{icon}</span>
      <span className="row-label">{children}</span>
      {detail && <span className="row-detail">{detail}</span>}
      {onClick && <ChevronRight size={22} className="chev" />}
    </>
  )
  return <li>{onClick ? <button type="button" className="settings-row" onClick={onClick}>{inner}</button> : <div className="settings-row">{inner}</div>}</li>
}

function RecipeLine({ r, sub }: { r: RecipeRef; sub?: string }) {
  return (
    <li>
      <button type="button" className="settings-row recipe-line" onClick={() => push({ kind: 'recipe', id: r.recipeId })}>
        <img src={r.image} alt="" />
        <span className="row-label">
          {r.title}
          <small>{sub ?? r.cuisine}</small>
        </span>
        <ChevronRight size={20} className="chev" />
      </button>
    </li>
  )
}
