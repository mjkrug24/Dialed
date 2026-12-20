import { useState } from 'react'
import { addShot, db, keepData, newId, setPrefs } from '../../data/db'
import { FIRST_DRIP, freshness, GRIND, LIMITS, tempLabel } from '../../domain/machine'
import type { Bean, Prefs, Settings } from '../../domain/types'
import { go, useBeans, useNow, usePrefs, useWakeLock } from '../../ui/hooks'
import { Empty, Page, r1, Stepper } from '../../ui/kit'
import { ShotForm } from './ShotForm'
import { useTimer } from './timer'

export function Brew() {
  const beans = useBeans()
  const prefs = usePrefs()
  if (!beans || !prefs) return null
  const bean = beans.find((b) => b.id === prefs.activeBeanId) ?? beans[0]
  if (!bean)
    return (
      <Page title="Dialed">
        <Empty title="Start with a bag of beans">
          <p>Add what’s in your hopper. You’ll get starting settings for the Barista Touch, then one change to make after each shot.</p>
          <a className="btn primary" href="#/beans/new">Add beans</a>
          <a className="btn quiet" href="#/more/guide">Walk me through a first shot</a>
        </Empty>
      </Page>
    )
  return <Station bean={bean} beans={beans} prefs={prefs} />
}

function Station({ bean, beans, prefs }: { bean: Bean; beans: Bean[]; prefs: Prefs }) {
  const timer = useTimer()
  const { startedAt, dripAt, stoppedAt } = timer.t
  const running = !!startedAt && !stoppedAt
  const [manual, setManual] = useState(false)
  const now = useNow(running)
  useWakeLock(running)
  // Everything below runs on the machine's count, which starts `lag` seconds after the touch.
  const lag = prefs.lagSeconds ?? 0
  const count = (at: number) => Math.max(0, (at - startedAt!) / 1000 - lag)
  const secs = startedAt ? count(stoppedAt ?? now) : 0
  const drip = startedAt && dripAt ? count(dripAt) : undefined
  const waiting = running && lag > 0 && secs === 0
  const s = bean.next
  const t = bean.targets
  const set = (p: Partial<Settings>) => void db.beans.update(bean.id, { next: { ...s, ...p } })
  const fresh = freshness(bean.roastDate, Date.now())

  if (manual || stoppedAt)
    return (
      <Page title="How was it?">
        <p className="sub">{bean.name}. Grind {s.grind}, {s.grindSeconds} s of coffee, {s.brewSeconds} s brew.</p>
        <ShotForm
          initial={{ dose: t.dose, time: stoppedAt && secs > 0 ? r1(secs) : undefined, firstDrip: drip === undefined ? undefined : r1(drip) }}
          basket={bean.basket}
          saveLabel="Save and see what to change"
          cancelLabel="Discard this shot"
          onCancel={() => { timer.reset(); setManual(false) }}
          onSave={async (r) => {
            const id = newId()
            await addShot({ ...r, id, beanId: bean.id, createdAt: Date.now(), basket: bean.basket, settings: s, targets: t, burrEpoch: prefs.burrEpoch })
            keepData()
            timer.reset()
            go(`shot/${id}`)
          }}
        />
      </Page>
    )

  return (
    <Page title="Brew">
      <div className="bean-pick">
        <label className="label" htmlFor="bean">Beans</label>
        <select id="bean" value={bean.id} disabled={running} onChange={(e) => void setPrefs({ activeBeanId: e.target.value })}>
          {beans.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        {fresh && <p className={fresh.ok ? 'sub' : 'sub warn'}>{fresh.text}</p>}
      </div>

      {bean.nextBurrEpoch < prefs.burrEpoch && (
        <p className="notice">These settings are from before you moved the upper burr, so the grind number may be off.</p>
      )}

      <Gauge secs={secs} drip={drip} running={running} waiting={waiting} lag={lag} min={t.timeMin} max={t.timeMax} />

      {running ? (
        <div className="timer-actions">
          <button className="btn tall" onClick={timer.drip} disabled={!!dripAt || waiting}>{drip === undefined ? 'First drip' : `Dripped at ${r1(drip)} s`}</button>
          <button className="btn tall primary" onClick={timer.stop}>Stop</button>
        </div>
      ) : (
        <>
          <button className="btn tall primary" onClick={timer.start}>Start</button>
          <button className="btn quiet" onClick={() => setManual(true)}>Log without the timer</button>
          <section className="panel" aria-label="Machine settings">
            <div className="panel-head">
              <h2>Set on the machine</h2>
              <span className="num">{t.dose} g in, {t.yield} g out</span>
            </div>
            <Stepper label="Grind size" hint="Side dial, 1 is finest" value={s.grind} {...GRIND} onChange={(grind) => set({ grind })} />
            <Stepper label="Grind amount" hint="Grind button" unit="s" value={s.grindSeconds} {...LIMITS.grindSeconds} onChange={(grindSeconds) => set({ grindSeconds })} />
            <Stepper label="Custom brew" hint="Brew button" unit="s" value={s.brewSeconds} {...LIMITS.brewSeconds} onChange={(brewSeconds) => set({ brewSeconds })} />
            <Stepper label="Brew temp" hint="In Settings" value={s.tempOffset} {...LIMITS.tempOffset} format={tempLabel} onChange={(tempOffset) => set({ tempOffset })} />
          </section>
        </>
      )}
    </Page>
  )
}

/** The shot as a track: where drips should start, where it should end, and where you are. */
function Gauge({ secs, drip, running, waiting, lag, min, max }: { secs: number; drip?: number; running: boolean; waiting: boolean; lag: number; min: number; max: number }) {
  const span = Math.max(45, max + 10)
  const pct = (n: number) => `${Math.min(100, (n / span) * 100)}%`
  const phase = !running
    ? `Press Start as you touch Brew on the machine.${lag > 0 ? ` Counting begins ${lag} s later.` : ''}`
    : waiting ? 'Waiting for the machine’s count'
    : secs < min
      ? drip === undefined ? 'Waiting for the first drip' : 'Flowing'
      : secs <= max ? 'In the target window' : 'Past the target window'
  return (
    <section className={`gauge ${running && secs >= min && secs <= max ? 'hit' : ''}`}>
      <div className="clock num" role="timer">{secs.toFixed(1)}<i>s</i></div>
      <p aria-live="polite">{phase}</p>
      <div className="track" aria-hidden="true">
        <span className="zone" style={{ left: pct(FIRST_DRIP.min), width: pct(FIRST_DRIP.max - FIRST_DRIP.min) }} />
        <span className="zone end" style={{ left: pct(min), width: pct(max - min) }} />
        {secs > 0 && <span className="fill" style={{ width: pct(secs) }} />}
        {drip !== undefined && <span className="mark" style={{ left: pct(drip) }} />}
      </div>
      <div className="track-labels" aria-hidden="true">
        <span style={{ left: pct((FIRST_DRIP.min + FIRST_DRIP.max) / 2) }}>First drip {FIRST_DRIP.min}–{FIRST_DRIP.max}</span>
        <span style={{ left: pct((min + max) / 2) }}>Finish {min}–{max}</span>
      </div>
    </section>
  )
}
