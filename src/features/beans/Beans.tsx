import { useState } from 'react'
import { db, deleteBean, keepData, makeBean, setPrefs } from '../../data/db'
import { defaultSettings, defaultTargets, freshness, localDate, tempLabel } from '../../domain/machine'
import type { Basket, Bean, Roast, Shot } from '../../domain/types'
import { go, useBeans, usePrefs, useShots } from '../../ui/hooks'
import { Choice, ConfirmButton, Empty, NumField, Page, parseNum, TextField } from '../../ui/kit'

export function Beans() {
  const beans = useBeans()
  if (!beans) return null
  return (
    <Page title="Beans" action={beans.length > 0 && <a className="btn small" href="#/beans/new">Add beans</a>}>
      {beans.length === 0 ? (
        <Empty title="No beans yet">
          <p>Each bag keeps its own settings, shots and recipe.</p>
          <a className="btn primary" href="#/beans/new">Add beans</a>
        </Empty>
      ) : (
        <ul className="list">
          {beans.map((b) => (
            <li key={b.id}>
              <a href={`#/beans/${b.id}`}>
                <span>
                  <strong>{b.name}</strong>
                  <small>{[b.roaster, freshness(b.roastDate, Date.now())?.text.split('.')[0]].filter(Boolean).join(', ') || `${b.roast} roast`}</small>
                </span>
                <span className="tag">{b.recipe ? `Grind ${b.recipe.grind}` : 'Dialing in'}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}

const Gone = () => <Page title="Beans" back="#/beans"><Empty title="Those beans are gone"><p>They may have been deleted.</p></Empty></Page>

export function BeanPage({ id }: { id: string }) {
  const beans = useBeans()
  const prefs = usePrefs()
  const shots = useShots(id)
  if (!beans || !prefs || !shots) return null
  const bean = beans.find((b) => b.id === id)
  if (!bean) return <Gone />
  const fresh = freshness(bean.roastDate, Date.now())
  const r = bean.recipe
  const brew = async (change?: Partial<Bean>) => {
    if (change) await db.beans.update(id, change)
    await setPrefs({ activeBeanId: id })
    go('brew')
  }
  return (
    <Page title={bean.name} back="#/beans" action={<a className="link" href={`#/beans/${id}/edit`}>Edit</a>}>
      <p className="sub">
        {[bean.roaster, `${bean.roast} roast`, `${bean.basket === 'double' ? 2 : 1} cup basket`].filter(Boolean).join(', ')}
      </p>
      {fresh && <p className={fresh.ok ? 'sub' : 'sub warn'}>{fresh.text}</p>}
      {r && (
        <section className="panel">
          <div className="panel-head"><h2>Recipe</h2><span className="num">{r.dose} g in, {r.yield} g out, {r.time} s</span></div>
          <dl className="facts">
            <div><dt>Grind size</dt><dd className="num">{r.grind}</dd></div>
            <div><dt>Grind amount</dt><dd className="num">{r.grindSeconds} s</dd></div>
            <div><dt>Custom brew</dt><dd className="num">{r.brewSeconds} s</dd></div>
            <div><dt>Brew temp</dt><dd className="num">{tempLabel(r.tempOffset)}</dd></div>
          </dl>
          {r.burrEpoch < prefs.burrEpoch && <p className="notice">Saved before you moved the upper burr, so the grind number may be off.</p>}
          <button className="btn primary" onClick={() => void brew({
            next: { grind: r.grind, grindSeconds: r.grindSeconds, brewSeconds: r.brewSeconds, tempOffset: r.tempOffset },
            nextBurrEpoch: r.burrEpoch,
          })}>Brew this recipe</button>
        </section>
      )}
      {!r && <button className="btn primary" onClick={() => void brew()}>{shots.length ? 'Keep dialing in' : 'Pull the first shot'}</button>}
      <h2>Shots</h2>
      {shots.length === 0
        ? <p className="sub">Shots you log will show up here.</p>
        : <ul className="list">{[...shots].reverse().map((s) => <ShotRow key={s.id} s={s} recipe={r?.shotId === s.id} />)}</ul>}
    </Page>
  )
}

const when = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

const ShotRow = ({ s, recipe }: { s: Shot; recipe: boolean }) => (
  <li>
    <a href={`#/shot/${s.id}`}>
      <span>
        <strong className="num">{s.choked ? `${s.dose} g in, choked` : `${s.dose} g in, ${s.yield} g out, ${s.time} s`}</strong>
        <small>{when(s.createdAt)}{s.rating ? `, rated ${s.rating}` : ''}{recipe ? ', recipe' : ''}</small>
      </span>
      <span className="tag">Grind {s.settings.grind}</span>
    </a>
  </li>
)

export function BeanForm({ id }: { id?: string }) {
  const beans = useBeans()
  const prefs = usePrefs()
  if (!beans || !prefs) return null
  const bean = id ? beans.find((b) => b.id === id) : undefined
  if (id && !bean) return <Gone />
  return <Form key={id ?? 'new'} bean={bean} burrEpoch={prefs.burrEpoch} />
}

const asText = (t: { dose: number; yield: number; timeMin: number; timeMax: number }) => ({
  dose: `${t.dose}`, yield: `${t.yield}`, timeMin: `${t.timeMin}`, timeMax: `${t.timeMax}`,
})

function Form({ bean, burrEpoch }: { bean?: Bean; burrEpoch: number }) {
  const [name, setName] = useState(bean?.name ?? '')
  const [roaster, setRoaster] = useState(bean?.roaster ?? '')
  const [roast, setRoast] = useState<Roast>(bean?.roast ?? 'medium')
  const [roastDate, setRoastDate] = useState(bean?.roastDate ?? '')
  const [basket, setBasket] = useState<Basket>(bean?.basket ?? 'double')
  const [t, setT] = useState(asText(bean?.targets ?? defaultTargets('double')))
  const [tried, setTried] = useState(false)
  const v = { dose: parseNum(t.dose), yield: parseNum(t.yield), timeMin: parseNum(t.timeMin), timeMax: parseNum(t.timeMax) }
  const targetErr = {
    dose: v.dose && v.dose >= 5 && v.dose <= 25 ? '' : 'Between 5 and 25 g.',
    yield: v.yield && v.yield >= 5 && v.yield <= 120 ? '' : 'Between 5 and 120 g.',
    timeMin: v.timeMin && v.timeMin >= 5 && v.timeMin <= 90 ? '' : 'Between 5 and 90 s.',
    timeMax: v.timeMax && v.timeMin && v.timeMax > v.timeMin && v.timeMax <= 120 ? '' : 'Later than the earliest, up to 120 s.',
  }
  const nameErr = name.trim() ? '' : 'Give these beans a name.'
  const badTargets = Object.values(targetErr).some(Boolean)
  const show = (e: string) => (tried && e ? e : undefined)

  const save = async () => {
    setTried(true)
    if (nameErr || badTargets) return
    const base = { name: name.trim(), roaster: roaster.trim(), roast, roastDate: roastDate || undefined, basket }
    const b: Bean = bean ? { ...bean, ...base } : makeBean(base, burrEpoch)
    if (bean && bean.basket !== basket) b.next = defaultSettings(basket)
    // Changing yield or time by hand resets what the time window refers to.
    const same = v.yield === b.targets.yield && v.timeMin === b.targets.timeMin && v.timeMax === b.targets.timeMax
    b.targets = { dose: v.dose!, yield: v.yield!, timeMin: v.timeMin!, timeMax: v.timeMax!, refYield: same ? b.targets.refYield : v.yield! }
    await db.beans.put(b)
    keepData()
    if (bean) return go(`beans/${bean.id}`)
    await setPrefs({ activeBeanId: b.id })
    go('brew')
  }

  return (
    <Page title={bean ? 'Edit beans' : 'Add beans'} back={bean ? `#/beans/${bean.id}` : '#/beans'}>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
        <TextField label="Name" value={name} onChange={setName} error={show(nameErr)} />
        <TextField label="Roaster" value={roaster} onChange={setRoaster} placeholder="optional" />
        <TextField label="Roasted on" type="date" value={roastDate} onChange={setRoastDate} max={localDate()} />
        <Choice<Roast> label="Roast" value={roast} onChange={setRoast} options={[
          { value: 'light', label: 'Light' }, { value: 'medium', label: 'Medium' }, { value: 'dark', label: 'Dark' },
        ]} />
        <Choice<Basket> label="Basket" value={basket} options={[{ value: 'single', label: '1 cup' }, { value: 'double', label: '2 cup' }]}
          onChange={(b) => { if (b !== basket) { setBasket(b); setT(asText(defaultTargets(b))) } }} />
        <details open={tried && badTargets ? true : undefined}>
          <summary>Targets: {t.dose} g in, {t.yield} g out, {t.timeMin}–{t.timeMax} s</summary>
          <div className="two">
            <NumField label="Coffee in" unit="g" value={t.dose} onChange={(x) => setT({ ...t, dose: x })} error={show(targetErr.dose)} />
            <NumField label="Espresso out" unit="g" value={t.yield} onChange={(x) => setT({ ...t, yield: x })} error={show(targetErr.yield)} />
            <NumField label="Earliest finish" unit="s" value={t.timeMin} onChange={(x) => setT({ ...t, timeMin: x })} error={show(targetErr.timeMin)} />
            <NumField label="Latest finish" unit="s" value={t.timeMax} onChange={(x) => setT({ ...t, timeMax: x })} error={show(targetErr.timeMax)} />
          </div>
          <p className="sub">Time counts from touching Brew, so it includes pre-infusion.</p>
        </details>
        <button className="btn primary">{bean ? 'Save changes' : 'Add and start brewing'}</button>
      </form>
      {bean && <ConfirmButton label="Delete beans and their shots" confirm="Tap again to delete everything"
        onConfirm={async () => { await deleteBean(bean.id); go('beans') }} />}
    </Page>
  )
}
