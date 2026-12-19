import { useEffect, useMemo, useState } from 'react'
import type { Aisle, CatalogItem } from '../../../shared/domain'
import { CheckIcon, ChevronRight, DropIcon, JarIcon, LeafIcon, SearchIcon, SnowflakeIcon } from '../components/Icons'
import { ensureCatalog } from '../data'
import { monthDay } from '../dates'
import { money } from '../format'
import { fractionWords } from '../../../shared/quantity'
import { setState, toggleIn, useApp } from '../state'

const SECTIONS: { aisle: Aisle; icon: React.ReactNode }[] = [
  { aisle: 'Oils, sauces & staples', icon: <DropIcon size={18} /> },
  { aisle: 'Spices', icon: <LeafIcon size={18} /> },
  { aisle: 'Pantry', icon: <JarIcon size={18} /> },
]

export function Kitchen() {
  const catalog = useApp((s) => s.catalog)
  const owned = useApp((s) => s.owned)
  const freezer = useApp((s) => s.freezer)
  const [query, setQuery] = useState('')
  // Sections start closed; a search opens every section with a match.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  useEffect(ensureCatalog, [])

  const q = query.trim().toLowerCase()
  const sections = useMemo(() => {
    const staples = (catalog ?? []).filter((c) => c.staple && (!q || c.name.toLowerCase().includes(q)))
    const known = new Set(SECTIONS.map((s) => s.aisle))
    const rest = staples.filter((c) => !known.has(c.aisle))
    return [
      ...SECTIONS.map((s) => ({ ...s, items: staples.filter((c) => c.aisle === s.aisle) })),
      { aisle: 'Other' as Aisle, icon: <JarIcon size={18} />, items: rest },
    ]
      .map((s) => ({ ...s, items: [...s.items].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) }))
      .filter((s) => s.items.length)
  }, [catalog, q])
  const freezerShown = freezer.filter((f) => !q || f.name.toLowerCase().includes(q))
  const isOpen = (name: string) => !!q || open.has(name)
  const toggle = (name: string, e: React.MouseEvent) => {
    const closing = isOpen(name)
    setOpen((o) => {
      const next = new Set(o)
      if (closing) next.delete(name)
      else next.add(name)
      return next
    })
    // Closing a long section from its pinned header would leave the page scrolled past it: bring the header back.
    const section = (e.currentTarget as HTMLElement).closest('.pantry-section')
    if (closing && section && section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: 'start' })
  }

  const setAll = (items: CatalogItem[], on: boolean) =>
    setState((s) => {
      const ids = new Set(items.map((i) => i.id))
      return { owned: on ? [...new Set([...s.owned, ...ids])] : s.owned.filter((id) => !ids.has(id)) }
    })

  return (
    <section className="screen kitchen">
      <div className="screen-scroll full">
        <h1 className="large-title kitchen-title">Kitchen</h1>
        {(!q || freezerShown.length > 0) && (
          <div className="pantry-section">
            <div className="sticky-head">
              <SectionToggle name="Freezer" icon={<SnowflakeIcon size={18} />} count={`${freezer.length}`} open={isOpen('Freezer')} onClick={(e) => toggle('Freezer', e)} />
            </div>
            {isOpen('Freezer') && (
              <section className="card list-card freezer">
                {freezerShown.length === 0 ? (
                  <p className="caption pad">Leftovers from dinners you cook land here.</p>
                ) : (
                  <ul>
                    {freezerShown.map((f) => (
                      <li key={f.itemId} className="list-row">
                        <span className="freeze-icon">
                          <SnowflakeIcon size={20} />
                        </span>
                        <div className="row-text">
                          <div className="row-name">{f.name}</div>
                          <div className="row-sub">
                            {fractionWords(f.fraction)}, frozen {monthDay(f.frozenOn)}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}

        <label className="search-field">
          <SearchIcon size={18} />
          <input type="search" placeholder="Search any ingredient" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>

        {!catalog && <div className="card list-card sk-card" />}
        {sections.map((s) => {
          const have = s.items.filter((i) => owned.includes(i.id)).length
          const allOwned = have === s.items.length
          const expanded = isOpen(s.aisle)
          return (
            <div key={s.aisle} className="pantry-section">
              <div className="sticky-head">
                <SectionToggle name={s.aisle} icon={s.icon} count={`${have} of ${s.items.length}`} open={expanded} onClick={(e) => toggle(s.aisle, e)} />
                {/* Only on an open section, so nobody ticks a whole aisle they can't see. */}
                {expanded && (
                  <button type="button" className="all-btn" onClick={() => setAll(s.items, !allOwned)}>
                    {allOwned ? 'None' : 'All'}
                  </button>
                )}
              </div>
              {expanded && (
                <section className="card list-card">
                  <ul>
                    {s.items.map((c) => {
                      const on = owned.includes(c.id)
                      return (
                        <li key={c.id}>
                          <button type="button" className={`list-row pantry-row${on ? ' owned' : ''}`} aria-pressed={on} onClick={() => setState((st) => ({ owned: toggleIn(st.owned, c.id) }))}>
                            <span className="check-circle">{on && <CheckIcon size={14} />}</span>
                            <span className="row-text">
                              <span className="row-name">{c.name}</span>
                              <span className="row-sub">{c.packageLabel}</span>
                            </span>
                            <span className="row-price">{money(c.basePrice)}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
            </div>
          )
        })}
        <p className="footer-note">Tick what you already have. It comes off every grocery list.</p>
      </div>
    </section>
  )
}

function SectionToggle(props: { name: string; icon: React.ReactNode; count: string; open: boolean; onClick: (e: React.MouseEvent) => void }) {
  return (
    <button type="button" className={`section-toggle${props.open ? ' open' : ''}`} aria-expanded={props.open} onClick={props.onClick}>
      <span className="sticky-icon">{props.icon}</span>
      <h2>{props.name}</h2>
      <span className="section-count">{props.count}</span>
      <ChevronRight size={16} />
    </button>
  )
}
