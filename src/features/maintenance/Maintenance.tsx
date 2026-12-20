import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, getPrefs, setPrefs } from '../../data/db'
import { daysSince, localDate } from '../../domain/machine'
import type { MaintenanceItem } from '../../domain/types'
import { ConfirmButton, Page, Stepper, TextField } from '../../ui/kit'

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`

function status(m: MaintenanceItem, now = Date.now()) {
  if (!m.lastDone) return { due: false, text: 'No date yet' }
  const left = m.intervalDays - daysSince(m.lastDone, now)
  if (left > 0) return { due: false, text: `Due in ${days(left)}` }
  return { due: true, text: left === 0 ? 'Due today' : `${days(-left)} overdue` }
}

export const useOverdue = () =>
  useLiveQuery(async () => (await db.maintenance.toArray()).filter((m) => status(m).due).length) ?? 0

export function Maintenance() {
  const items = useLiveQuery(() => db.maintenance.toArray())
  const [open, setOpen] = useState<string>()
  if (!items) return null
  return (
    <Page title="Maintenance" back="#/more">
      <p className="sub">Reminders show up here and as a dot on More. The intervals are starting points you can change.</p>
      <ul className="list">
        {items.map((m) => {
          const st = status(m)
          const isOpen = open === m.id
          return (
            <li key={m.id}>
              <button aria-expanded={isOpen} onClick={() => setOpen(isOpen ? undefined : m.id)}>
                <span><strong>{m.name}</strong><small>{m.note}</small></span>
                <span className={`tag ${st.due ? 'due' : ''}`}>{st.text}</span>
              </button>
              {isOpen && (
                <div className="drawer">
                  <button className="btn primary" onClick={() => { void db.maintenance.update(m.id, { lastDone: localDate() }); setOpen(undefined) }}>Done today</button>
                  <TextField label="Last done" type="date" max={localDate()} value={m.lastDone ?? ''} onChange={(v) => void db.maintenance.put({ ...m, lastDone: v || undefined })} />
                  <Stepper label="Every" unit="days" step={5} min={5} max={365} value={m.intervalDays} onChange={(intervalDays) => void db.maintenance.update(m.id, { intervalDays })} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <section className="panel">
        <h2>Moved the upper burr?</h2>
        <p>Grind numbers mean something different after that. Tell Dialed so it stops comparing new shots with old ones.</p>
        <ConfirmButton label="I moved the upper burr" confirm="Tap again to confirm" onConfirm={async () => { await setPrefs({ burrEpoch: (await getPrefs()).burrEpoch + 1 }); location.hash = '#/brew' }} />
      </section>
    </Page>
  )
}
