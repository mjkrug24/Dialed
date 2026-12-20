import { useState } from 'react'
import type { Bean, Shot } from '../../domain/types'
import { useBeans, usePrefs, useShots } from '../../ui/hooks'
import { Empty, Page } from '../../ui/kit'

export function Progress() {
  const beans = useBeans()
  const prefs = usePrefs()
  const [picked, setPicked] = useState<string>()
  const bean = beans?.find((b) => b.id === (picked ?? prefs?.activeBeanId)) ?? beans?.[0]
  const shots = useShots(bean?.id)
  if (!beans || !prefs || !shots) return null
  if (!bean) return <Page title="Progress"><Empty title="Nothing to chart yet"><p>Add beans and log a couple of shots to see how they’re changing.</p><a className="btn primary" href="#/beans/new">Add beans</a></Empty></Page>
  return (
    <Page title="Progress">
      <div className="bean-pick">
        <label className="label" htmlFor="chart-bean">Beans</label>
        <select id="chart-bean" value={bean.id} onChange={(e) => setPicked(e.target.value)}>
          {beans.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
      {shots.length < 2
        ? <Empty title={shots.length ? 'One shot so far' : 'No shots yet'}><p>Charts start once these beans have two shots.</p></Empty>
        : <Charts key={bean.id} bean={bean} shots={shots} />}
    </Page>
  )
}

const MAX = 20

function Charts({ bean, shots: all }: { bean: Bean; shots: Shot[] }) {
  const shots = all.slice(-MAX)
  const first = all.length - shots.length + 1
  const [sel, setSel] = useState(shots.length - 1)
  const i = Math.min(sel, shots.length - 1)
  const s = shots[i]
  const grinds = shots.map((x) => x.settings.grind)
  const times = shots.map((x) => (x.choked ? null : x.time))
  const t = bean.targets
  const timeVals = [...times.filter((x) => x !== null), t.timeMin, t.timeMax]
  const common = { i, onPick: setSel, first, epochs: shots.map((x) => x.burrEpoch) }
  return (
    <>
      <section className="panel readout" aria-live="polite">
        <div className="panel-head"><h2>Shot {first + i}</h2><a className="link" href={`#/shot/${s.id}`}>Open</a></div>
        <p className="num">{s.choked ? 'Choked' : `${s.time} s, ${s.yield} g out`}, grind {s.settings.grind}{s.rating ? `, rated ${s.rating}` : ''}</p>
      </section>
      <Chart {...common} title="Shot time" unit="s" values={times} lo={Math.max(0, Math.min(...timeVals) - 4)} hi={Math.max(...timeVals) + 4} ticks={[t.timeMin, t.timeMax]} band={[t.timeMin, t.timeMax]} note={`Shaded area is your ${t.timeMin}–${t.timeMax} s target.`} />
      <Chart {...common} title="Grind size" values={grinds} lo={Math.min(...grinds) - 1} hi={Math.max(...grinds) + 1} ticks={[...new Set([Math.min(...grinds), Math.max(...grinds)])]} breakOnBurr note="Lower is finer." />
      <Chart {...common} title="Rating" values={shots.map((x) => x.rating ?? null)} lo={0.5} hi={5.5} ticks={[1, 3, 5]} note="Out of 5." />
      <p className="sub">Tap a chart to pick a shot. Every shot is listed under <a href={`#/beans/${bean.id}`}>{bean.name}</a>.</p>
    </>
  )
}

const W = 340, H = 120, L = 30, R = 12, T = 8, B = 20

function Chart(p: {
  title: string; unit?: string; values: (number | null)[]; lo: number; hi: number; ticks: number[]; band?: [number, number]
  note: string; i: number; onPick: (i: number) => void; first: number; epochs: number[]; breakOnBurr?: boolean
}) {
  const n = p.values.length
  const x = (k: number) => L + (n === 1 ? 0 : (k * (W - L - R)) / (n - 1))
  const y = (v: number) => T + ((p.hi - v) / (p.hi - p.lo)) * (H - T - B)
  let d = ''
  p.values.forEach((v, k) => {
    if (v === null) return
    const joined = k > 0 && p.values[k - 1] !== null && !(p.breakOnBurr && p.epochs[k] !== p.epochs[k - 1])
    d += `${joined ? 'L' : 'M'}${x(k)} ${y(v)}`
  })
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    p.onPick(Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1)))))
  }
  const cur = p.values[p.i]
  return (
    <figure className="chart">
      <figcaption>
        <strong>{p.title}</strong><span className="num">{cur === null ? '–' : `${cur}${p.unit ? ` ${p.unit}` : ''}`}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`} role="slider" tabIndex={0} aria-label={`${p.title} by shot`} aria-valuemin={p.first} aria-valuemax={p.first + n - 1}
        aria-valuenow={p.first + p.i} aria-valuetext={`Shot ${p.first + p.i}: ${cur === null ? 'no value' : `${cur} ${p.unit ?? ''}`}`}
        onPointerDown={pick} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e) }}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
          if (step) { e.preventDefault(); p.onPick(Math.max(0, Math.min(n - 1, p.i + step))) }
        }}
      >
        {p.band && <rect className="band" x={L} width={W - L - R} y={y(p.band[1])} height={y(p.band[0]) - y(p.band[1])} />}
        {p.ticks.map((t) => (
          <g key={t}><line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>
        ))}
        <line className="cross" x1={x(p.i)} x2={x(p.i)} y1={T} y2={H - B} />
        <path className="line" d={d} />
        {p.values.map((v, k) => v !== null && <circle key={k} className={k === p.i ? 'dot on' : 'dot'} cx={x(k)} cy={y(v)} r={k === p.i ? 6 : 4} />)}
        <text x={L} y={H - 4}>Shot {p.first}</text>
        <text x={W - R} y={H - 4} textAnchor="end">{p.first + n - 1}</text>
      </svg>
      <small>{p.note}</small>
    </figure>
  )
}
