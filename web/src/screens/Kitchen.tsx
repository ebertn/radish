import { useEffect, useMemo, useState } from 'react'
import type { Aisle, CatalogItem } from '../../../shared/domain'
import { CheckIcon, DropIcon, JarIcon, LeafIcon, SearchIcon, SnowflakeIcon } from '../components/Icons'
import { ensureCatalog } from '../data'
import { monthDay } from '../dates'
import { fractionWords, money } from '../format'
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
      .map((s) => ({ ...s, items: [...s.items].sort((a, b) => a.name.localeCompare(b.name)) }))
      .filter((s) => s.items.length)
  }, [catalog, q])
  const freezerShown = freezer.filter((f) => !q || f.name.toLowerCase().includes(q))

  const setAll = (items: CatalogItem[], on: boolean) =>
    setState((s) => {
      const ids = new Set(items.map((i) => i.id))
      return { owned: on ? [...new Set([...s.owned, ...ids])] : s.owned.filter((id) => !ids.has(id)) }
    })

  return (
    <section className="screen kitchen">
      <div className="screen-scroll full">
        <h1 className="large-title kitchen-title">Kitchen</h1>
        <h2 className="group-label">Freezer</h2>
        <section className="card list-card freezer">
          {freezerShown.length === 0 ? (
            <p className="caption pad">{q ? 'Nothing in the freezer matches.' : 'Leftovers from dinners you cook land here.'}</p>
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
                  <button type="button" className="used-btn" aria-label={`Used up ${f.name}`} onClick={() => setState((s) => ({ freezer: s.freezer.filter((x) => x.itemId !== f.itemId) }))}>
                    Used
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <label className="search-field">
          <SearchIcon size={18} />
          <input type="search" placeholder="Search any ingredient" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>

        {!catalog && <div className="card list-card sk-card" />}
        {sections.map((s) => {
          const allOwned = s.items.every((i) => owned.includes(i.id))
          return (
            <div key={s.aisle} className="pantry-section">
              <div className="sticky-head">
                <span className="sticky-icon">{s.icon}</span>
                <h2>{s.aisle}</h2>
                <button type="button" onClick={() => setAll(s.items, !allOwned)}>
                  {allOwned ? 'None' : 'All'}
                </button>
              </div>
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
            </div>
          )
        })}
        <p className="footer-note">Tick what you already have. It comes off every grocery list.</p>
      </div>
    </section>
  )
}
