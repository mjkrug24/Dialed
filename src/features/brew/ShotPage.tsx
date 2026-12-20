import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, deleteShot, getPrefs, setPrefs } from '../../data/db'
import { advise } from '../../domain/advise'
import { tempLabel } from '../../domain/machine'
import type { Bean, Shot } from '../../domain/types'
import { go, useShots } from '../../ui/hooks'
import { ConfirmButton, Empty, Page } from '../../ui/kit'
import { ShotForm } from './ShotForm'

export function ShotPage({ id }: { id: string }) {
  const found = useLiveQuery(async () => {
    const shot = await db.shots.get(id)
    return { shot, bean: shot && (await db.beans.get(shot.beanId)) }
  }, [id])
  const shots = useShots(found?.shot?.beanId)
  const [editing, setEditing] = useState(false)
  if (!found || !shots) return null
  const { shot, bean } = found
  if (!shot || !bean) return <Page title="Shot" back="#/beans"><Empty title="That shot is gone"><p>It may have been deleted.</p></Empty></Page>

  if (editing)
    return (
      <Page title="Edit shot">
        <ShotForm
          initial={shot} basket={shot.basket} saveLabel="Save changes" cancelLabel="Cancel"
          onCancel={() => setEditing(false)}
          onSave={async (r) => {
            await db.shots.put({ ...shot, ...r })
            if (bean.recipe?.shotId === shot.id)
              await db.beans.put({ ...bean, recipe: r.choked ? undefined : { ...bean.recipe, dose: r.dose, yield: r.yield, time: r.time } })
            setEditing(false)
          }}
        />
      </Page>
    )

  // `shots` briefly lags behind while loading; treat this shot as current until it catches up.
  const last = shots.at(-1)
  const latest = !last || last.createdAt <= shot.createdAt
  return (
    <Page title={latest ? 'Your shot' : 'Earlier shot'} back={`#/beans/${bean.id}`}>
      <AdviceCard shot={shot} bean={bean} shots={shots} latest={latest} />
      <section className="panel">
        <div className="panel-head"><h2>This shot</h2><button className="link" onClick={() => setEditing(true)}>Edit</button></div>
        <dl className="facts">
          <Fact k="Coffee in" v={`${shot.dose} g`} />
          <Fact k="Espresso out" v={shot.choked ? 'Choked' : `${shot.yield} g`} />
          <Fact k="Time" v={shot.choked ? '–' : `${shot.time} s`} />
          <Fact k="First drip" v={shot.firstDrip ? `${shot.firstDrip} s` : '–'} />
          <Fact k="Grind size" v={String(shot.settings.grind)} />
          <Fact k="Grind amount" v={`${shot.settings.grindSeconds} s`} />
          <Fact k="Custom brew" v={`${shot.settings.brewSeconds} s`} />
          <Fact k="Brew temp" v={tempLabel(shot.settings.tempOffset)} />
          <Fact k="Taste" v={tasteLabel(shot)} />
          <Fact k="Rating" v={shot.rating ? `${shot.rating} of 5` : '–'} />
        </dl>
        {shot.notes && <p>{shot.notes}</p>}
      </section>
      <ConfirmButton label="Delete shot" confirm="Tap again to delete" onConfirm={async () => { await deleteShot(shot); go(`beans/${bean.id}`) }} />
    </Page>
  )
}

function tasteLabel(s: Shot) {
  const parts = [s.balance === 'both' ? 'sour and bitter' : s.balance, s.strength === 'good' ? undefined : s.strength].filter(Boolean)
  const text = parts.join(', ')
  return text ? text[0].toUpperCase() + text.slice(1) : '–'
}

const Fact = ({ k, v }: { k: string; v: string }) => <div><dt>{k}</dt><dd className="num">{v}</dd></div>

function AdviceCard({ shot, bean, shots, latest }: { shot: Shot; bean: Bean; shots: Shot[]; latest: boolean }) {
  const a = advise(shot, bean, shots)
  const saved = bean.recipe?.shotId === shot.id
  const done = a.kind === 'done'
  const apply = async () => {
    const prefs = await getPrefs()
    const burrEpoch = a.movesBurr ? shot.burrEpoch + 1 : shot.burrEpoch
    await db.beans.update(bean.id, { next: a.settings, targets: a.targets, nextBurrEpoch: burrEpoch })
    await setPrefs({ activeBeanId: bean.id, burrEpoch: Math.max(prefs.burrEpoch, burrEpoch) })
    go('brew')
  }
  const saveRecipe = () =>
    db.beans.update(bean.id, {
      recipe: { ...shot.settings, shotId: shot.id, dose: shot.dose, yield: shot.yield, time: shot.time, burrEpoch: shot.burrEpoch, savedAt: Date.now() },
    })
  const cta = a.movesBurr ? 'I’ve moved the burr' : a.change ? 'Use this next' : 'Pull another'
  return (
    <section className={`advice ${done ? 'done' : ''}`}>
      <h2>{a.title}</h2>
      {a.change && (
        <p className="change">
          <span>{a.change.label}</span>
          <span className="num from">{a.change.from}</span>
          <span aria-label="to">→</span>
          <strong className="num">{a.change.to}</strong>
        </p>
      )}
      <p>{a.why}</p>
      {a.notes.length > 0 && <ul>{a.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      {latest && !done && <button className="btn primary" onClick={() => void apply()}>{cta}</button>}
      {!shot.choked && (
        <button className={`btn ${done && !saved ? 'primary' : ''}`} disabled={saved} onClick={() => void saveRecipe()}>
          {saved ? 'Saved as recipe' : 'Save as recipe'}
        </button>
      )}
    </section>
  )
}
