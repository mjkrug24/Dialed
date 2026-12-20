import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, newId } from '../../data/db'
import { LIMITS, MILK_C } from '../../domain/machine'
import type { MilkDrink, Prefs } from '../../domain/types'
import { usePrefs } from '../../ui/hooks'
import { ConfirmButton, Page, Stepper, TextField } from '../../ui/kit'

const toF = (c: number) => Math.round((c * 9) / 5 + 32)
const toC = (f: number) => ((f - 32) * 5) / 9
const show = (c: number, u: Prefs['unit']) => `${u === 'F' ? toF(c) : Math.round(c)}°${u}`

export function Milk() {
  const drinks = useLiveQuery(() => db.milk.orderBy('name').toArray())
  const prefs = usePrefs()
  const [editing, setEditing] = useState<MilkDrink>()
  if (!drinks || !prefs) return null
  if (editing) return <Edit drink={editing} unit={prefs.unit} isNew={!drinks.some((d) => d.id === editing.id)} onDone={() => setEditing(undefined)} />
  return (
    <Page title="Milk drinks" back="#/more" action={<button className="btn small" onClick={() => setEditing({ id: newId(), name: '', tempC: 60, froth: 4, notes: '' })}>Add drink</button>}>
      <p className="sub">What to set under the Milk button. Breville recommends {show(MILK_C.min, prefs.unit)} to {show(MILK_C.max, prefs.unit)}.</p>
      {drinks.length === 0 && <p>No drinks saved.</p>}
      <ul className="list">
        {drinks.map((d) => (
          <li key={d.id}>
            <button onClick={() => setEditing(d)}>
              <span><strong>{d.name}</strong>{d.notes && <small>{d.notes}</small>}</span>
              <span className="tag num">{show(d.tempC, prefs.unit)}, froth {d.froth}</span>
            </button>
          </li>
        ))}
      </ul>
    </Page>
  )
}

function Edit({ drink, unit, isNew, onDone }: { drink: MilkDrink; unit: Prefs['unit']; isNew: boolean; onDone: () => void }) {
  const [d, setD] = useState(drink)
  const [tried, setTried] = useState(false)
  const F = unit === 'F'
  const save = async () => {
    setTried(true)
    if (!d.name.trim()) return
    await db.milk.put({ ...d, name: d.name.trim(), notes: d.notes.trim() })
    onDone()
  }
  return (
    <Page title={isNew ? 'Add drink' : 'Edit drink'}>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
        <TextField label="Name" value={d.name} onChange={(name) => setD({ ...d, name })} error={tried && !d.name.trim() ? 'Give this drink a name.' : undefined} />
        <div className="panel">
          <Stepper
            label="Milk temp" unit={`°${unit}`} step={F ? 5 : 1} value={F ? toF(d.tempC) : Math.round(d.tempC)}
            min={F ? toF(LIMITS.milkC.min) : LIMITS.milkC.min} max={F ? toF(LIMITS.milkC.max) : LIMITS.milkC.max}
            onChange={(n) => setD({ ...d, tempC: F ? toC(n) : n })}
          />
          <Stepper label="Froth level" hint="Lower is silkier" value={d.froth} {...LIMITS.froth} onChange={(froth) => setD({ ...d, froth })} />
        </div>
        <TextField label="Notes" area value={d.notes} onChange={(notes) => setD({ ...d, notes })} />
        <button className="btn primary">Save drink</button>
        <button type="button" className="btn quiet" onClick={onDone}>Cancel</button>
      </form>
      {!isNew && <ConfirmButton label="Delete drink" confirm="Tap again to delete" onConfirm={async () => { await db.milk.delete(d.id); onDone() }} />}
    </Page>
  )
}
