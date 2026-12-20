import { useState } from 'react'
import { BASKET } from '../../domain/machine'
import type { Balance, Shot, Strength } from '../../domain/types'
import { Choice, NumField, parseNum, TextField } from '../../ui/kit'

export type Result = Pick<Shot, 'dose' | 'yield' | 'time' | 'firstDrip' | 'choked' | 'balance' | 'strength' | 'rating' | 'notes'>

const str = (n?: number) => (n === undefined ? '' : String(n))

export function ShotForm(p: {
  initial: Partial<Result>
  basket: Shot['basket']
  saveLabel: string
  onSave: (r: Result) => void | Promise<void>
  onCancel: () => void
  cancelLabel: string
}) {
  const i = p.initial
  const [dose, setDose] = useState(str(i.dose))
  const [out, setOut] = useState(str(i.yield))
  const [time, setTime] = useState(str(i.time))
  const [drip, setDrip] = useState(str(i.firstDrip))
  const [choked, setChoked] = useState(i.choked ?? false)
  const [balance, setBalance] = useState<Balance | undefined>(i.balance)
  const [strength, setStrength] = useState<Strength | undefined>(i.strength)
  const [rating, setRating] = useState(i.rating)
  const [notes, setNotes] = useState(i.notes ?? '')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  const d = parseNum(dose), y = parseNum(out), t = parseNum(time), f = parseNum(drip)
  const errors = {
    dose: !d || d > 30 ? 'Enter the grams in the basket, up to 30.' : '',
    yield: !choked && (!y || y > 150) ? 'Enter the grams in the cup, up to 150.' : '',
    time: !choked && (!t || t > 180) ? 'Enter the total seconds, up to 180.' : '',
    drip: choked || drip.trim() === '' ? ''
      : f === undefined ? 'Enter seconds, or leave it blank.'
      : t && f >= t ? 'This has to be less than the total time.' : '',
  }
  const bad = Object.values(errors).some(Boolean)
  const show = (e: string) => (tried && e ? e : undefined)
  const b = BASKET[p.basket]

  const save = async () => {
    setTried(true)
    if (bad || busy) return
    setBusy(true)
    try {
      await p.onSave(
        choked
          ? { dose: d!, yield: y ?? 0, time: t ?? 0, choked, notes: notes.trim(), firstDrip: undefined, balance: undefined, strength: undefined, rating: undefined }
          : { dose: d!, yield: y!, time: t!, choked, notes: notes.trim(), firstDrip: f || undefined, balance, strength, rating },
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
      <label className="check">
        <input type="checkbox" checked={choked} onChange={(e) => setChoked(e.target.checked)} />
        Barely dripped, or nothing came out
      </label>
      <div className="two">
        <NumField label="Coffee in" unit="g" value={dose} onChange={setDose} error={show(errors.dose)} placeholder={`${b.min}–${b.max}`} />
        {!choked && <NumField label="Espresso out" unit="g" value={out} onChange={setOut} error={show(errors.yield)} />}
        {!choked && <NumField label="Total time" unit="s" value={time} onChange={setTime} error={show(errors.time)} />}
        {!choked && <NumField label="First drip" unit="s" value={drip} onChange={setDrip} error={show(errors.drip)} placeholder="optional" />}
      </div>
      {!choked && (
        <>
          <Choice<Balance> label="Taste" value={balance} onChange={setBalance} options={[
            { value: 'sour', label: 'Sour' }, { value: 'balanced', label: 'Balanced' }, { value: 'bitter', label: 'Bitter' }, { value: 'both', label: 'Both' },
          ]} />
          <Choice<Strength> label="Strength" value={strength} onChange={setStrength} options={[
            { value: 'weak', label: 'Weak' }, { value: 'good', label: 'Good' }, { value: 'strong', label: 'Too strong' },
          ]} />
          <Choice<number> label="Rating" value={rating} onChange={setRating} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} />
        </>
      )}
      <TextField label="Notes" area value={notes} onChange={setNotes} />
      {tried && bad && <p className="error" role="alert">Check the highlighted fields.</p>}
      <button className="btn primary" disabled={busy}>{p.saveLabel}</button>
      <button type="button" className="btn quiet" onClick={p.onCancel}>{p.cancelLabel}</button>
    </form>
  )
}
