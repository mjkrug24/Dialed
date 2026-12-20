import { useRef, useState } from 'react'
import { exportBackup, parseBackup, restoreBackup, type Backup } from '../../data/backup'
import { setPrefs } from '../../data/db'
import { LIMITS, localDate } from '../../domain/machine'
import { useOverdue } from '../maintenance/Maintenance'
import { usePrefs } from '../../ui/hooks'
import { Choice, Page, Stepper } from '../../ui/kit'

export function More() {
  const prefs = usePrefs()
  const overdue = useOverdue()
  if (!prefs) return null
  return (
    <Page title="More">
      <ul className="list">
        <li><a href="#/more/guide"><span><strong>First shot guide</strong><small>From a cold machine to the timer</small></span></a></li>
        <li><a href="#/more/milk"><span><strong>Milk drinks</strong><small>Temperature and froth for each drink</small></span></a></li>
        <li><a href="#/more/maintenance"><span><strong>Maintenance</strong><small>Filter, cleaning and descaling</small></span>{overdue > 0 && <span className="tag due">{overdue} due</span>}</a></li>
      </ul>
      <Choice label="Temperature unit" value={prefs.unit} onChange={(unit) => void setPrefs({ unit })} options={[{ value: 'F', label: '°F' }, { value: 'C', label: '°C' }]} />
      <section className="panel">
        <h2>Timer</h2>
        <Stepper label="Machine lag" unit="s" step={0.5} {...LIMITS.lagSeconds} value={prefs.lagSeconds ?? 0} onChange={(lagSeconds) => void setPrefs({ lagSeconds })} />
        <p className="sub">Use this if the machine’s counter runs behind the app’s. Set it to 0, start both together, and note the app’s time when the machine shows 10 s. The lag is that time minus 10.</p>
        <p className="sub">Changing it affects new shots only.</p>
      </section>
      <BackupPanel />
    </Page>
  )
}

function BackupPanel() {
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const [pending, setPending] = useState<Backup>()
  const save = async () => {
    const blob = new Blob([JSON.stringify(await exportBackup(), null, 1)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: `dialed-${localDate()}.json` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setMsg({ ok: true, text: 'Backup file created.' })
  }
  const read = async (f?: File) => {
    if (!f) return
    setMsg(undefined)
    try { setPending(parseBackup(await f.text())) } catch (e) { setPending(undefined); setMsg({ ok: false, text: (e as Error).message }) }
  }
  const restore = async () => {
    try {
      await restoreBackup(pending!)
      setMsg({ ok: true, text: 'Backup restored.' })
    } catch {
      setMsg({ ok: false, text: 'The restore failed, so your data wasn’t changed.' })
    }
    setPending(undefined)
  }
  return (
    <section className="panel">
      <h2>Backup</h2>
      <p>Everything lives only on this phone. Save a backup now and then, and keep it somewhere else.</p>
      <button className="btn" onClick={() => void save()}>Save a backup</button>
      <button className="btn" onClick={() => file.current?.click()}>Restore a backup</button>
      <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
      {pending && (
        <div className="notice">
          <p>This replaces everything in the app with {pending.beans.length} beans and {pending.shots.length} shots from {new Date(pending.exportedAt).toLocaleDateString()}.</p>
          <button className="btn primary" onClick={() => void restore()}>Replace my data</button>
          <button className="btn quiet" onClick={() => setPending(undefined)}>Cancel</button>
        </div>
      )}
      {msg && <p role="status" className={msg.ok ? 'sub' : 'error'}>{msg.text}</p>}
    </section>
  )
}
