import { describe, expect, it } from 'vitest'
import { advise, timeToYield } from './advise'
import { daysSince, defaultSettings, defaultTargets, freshness } from './machine'
import type { Settings, Shot } from './types'

let clock = 1_800_000_000_000
type Over = Partial<Omit<Shot, 'settings'>> & { settings?: Partial<Settings> }
const shot = (o: Over = {}): Shot => {
  clock += 60_000
  return {
    id: String(clock), beanId: 'b', createdAt: clock, basket: 'double', targets: defaultTargets('double'),
    burrEpoch: 0, dose: 18, yield: 36, time: 30, firstDrip: 9, choked: false, notes: '',
    ...o,
    settings: { ...defaultSettings('double'), ...o.settings },
  }
}
const run = (s: Shot, past: Shot[] = [], bean = {}) => advise(s, bean, [...past, s])

describe('flow', () => {
  it('projects the time to target yield regardless of where the shot stopped', () => {
    expect(timeToYield(shot({ yield: 18, time: 20, firstDrip: 10 }), 36)).toBe(30)
  })
  it('fast shot goes finer', () => {
    const a = run(shot({ time: 18, firstDrip: 5 }))
    expect(a.kind).toBe('grind')
    expect(a.settings.grind).toBe(12)
    expect(a.notes.join()).toMatch(/less coffee/)
  })
  it('slow shot goes coarser, capped at 3 steps', () => {
    expect(run(shot({ time: 37 })).settings.grind).toBe(15)
    expect(run(shot({ time: 80, firstDrip: 15 })).settings.grind).toBe(17)
  })
  it('changes one setting only', () => {
    const s = shot({ time: 18, firstDrip: 5 })
    expect(run(s).settings).toEqual({ ...s.settings, grind: 12 })
  })
  it('flags a missing or impossible first drip as an estimate', () => {
    expect(run(shot({ time: 18, firstDrip: undefined })).why).toMatch(/rough estimate/)
    expect(run(shot({ time: 18, firstDrip: 20 })).why).toMatch(/rough estimate/)
  })
  it('learns seconds per step from this bag', () => {
    const first = shot({ settings: { grind: 14 }, time: 12, firstDrip: 5 })
    const a = run(shot({ settings: { grind: 12 }, time: 22, firstDrip: 7 }), [first])
    expect(a.settings.grind).toBe(10) // 5 s per step, 8 s from centre
    expect(a.why).toMatch(/5 s/)
  })
})

describe('order', () => {
  it('choked goes 3 coarser and flags an overfilled basket', () => {
    const a = run(shot({ choked: true, yield: 0, dose: 20 }))
    expect(a.settings.grind).toBe(17)
    expect(a.notes.join()).toMatch(/19 g limit/)
  })
  it('fixes dose before flow', () => {
    const a = run(shot({ dose: 15, time: 15 }))
    expect(a.kind).toBe('dose')
    expect(a.settings).toMatchObject({ grindSeconds: 18, grind: 14 })
  })
  it('leaves a sub-second dose miss to the hand and moves on', () => {
    const a = run(shot({ dose: 18.6, time: 18, firstDrip: 5, settings: { grindSeconds: 10 } }))
    expect(a.kind).toBe('grind')
    expect(a.notes.join()).toMatch(/trim it by hand/)
  })
  it('changes brew seconds when only yield is off', () => {
    const a = run(shot({ yield: 27, time: 25, firstDrip: 10 }))
    expect(a.kind).toBe('brew')
    expect(a.settings).toMatchObject({ brewSeconds: 35, grind: 14 })
  })
})

describe('taste', () => {
  it('asks for taste when missing', () => expect(run(shot()).kind).toBe('taste'))
  it('great taste wins over off-target numbers', () => {
    expect(run(shot({ time: 18, balance: 'balanced', strength: 'good', rating: 5 })).kind).toBe('done')
  })
  it('sour runs longer and moves the yield target but not the time reference', () => {
    const a = run(shot({ balance: 'sour' }))
    expect(a.kind).toBe('yield')
    expect(a.targets).toMatchObject({ yield: 40, refYield: 36 })
    expect(a.settings.brewSeconds).toBe(32)
  })
  it('sour then finer, then hotter', () => {
    const targets = { ...defaultTargets('double'), yield: 45 }
    const s = shot({ balance: 'sour', targets, yield: 45, time: 35, firstDrip: 9 })
    expect(run(s).kind).toBe('grind')
    expect(run(s).settings.grind).toBe(13)
    const slow = shot({ balance: 'sour', targets, yield: 45, time: 41, firstDrip: 9 })
    expect(run(slow).settings.tempOffset).toBe(1)
  })
  it('bitter stops sooner, then coarser, then cooler', () => {
    expect(run(shot({ balance: 'bitter' })).targets.yield).toBe(32)
    const targets = { ...defaultTargets('double'), yield: 29 }
    expect(run(shot({ balance: 'bitter', targets, yield: 29, time: 26 })).settings.grind).toBe(15)
    expect(run(shot({ balance: 'bitter', targets, yield: 29, time: 22 })).settings.tempOffset).toBe(-1)
  })
  it('sour and bitter together changes no settings', () => {
    const s = shot({ balance: 'both' })
    const a = run(s)
    expect(a.kind).toBe('technique')
    expect(a.settings).toEqual(s.settings)
  })
  it('weak shortens and strong lengthens', () => {
    expect(run(shot({ balance: 'balanced', strength: 'weak', rating: 5 })).targets.yield).toBe(32)
    expect(run(shot({ balance: 'balanced', strength: 'strong' })).targets.yield).toBe(40)
  })
  it('halves a yield reversal', () => {
    const t = defaultTargets('double')
    const past = [shot({ balance: 'sour' })]
    const a = run(shot({ balance: 'bitter', targets: { ...t, yield: 40 }, yield: 40, time: 32 }), past)
    expect(a.targets.yield).toBe(38)
  })
})

describe('guards', () => {
  it('halves a grind reversal', () => {
    const past = [shot({ settings: { grind: 14 }, time: 14, firstDrip: 5 })]
    const a = run(shot({ settings: { grind: 11 }, time: 60 }), past)
    expect(a.settings.grind).toBe(12)
  })
  it('uses dose when the answer is between two clicks', () => {
    const past = [shot({ settings: { grind: 14 }, time: 22 })]
    const a = run(shot({ settings: { grind: 13 }, time: 38 }), past)
    expect(a.kind).toBe('dose')
    expect(a.targets.dose).toBe(17.5)
    expect(a.settings.grind).toBe(13)
  })
  it('moves the burr at either end of the dial', () => {
    const fine = run(shot({ settings: { grind: 1 }, time: 15, firstDrip: 5 }))
    expect(fine).toMatchObject({ kind: 'burr', movesBurr: true })
    expect(fine.title).toMatch(/finer/)
    expect(run(shot({ settings: { grind: 30 }, choked: true })).title).toMatch(/coarser/)
  })
  it('ignores shots from before a burr move, other beans, and later shots', () => {
    const s = shot({ settings: { grind: 11 }, time: 60 })
    const past = [
      shot({ settings: { grind: 14 }, time: 14, burrEpoch: 1 }),
      shot({ settings: { grind: 14 }, time: 14, beanId: 'x' }),
      shot({ settings: { grind: 14 }, time: 14 }),
    ]
    expect(run(s, past).settings.grind).toBe(14)
  })
  it('notes stale beans', () => {
    const s = shot({ time: 18 })
    const d = new Date(s.createdAt - 40 * 86_400_000).toISOString().slice(0, 10)
    expect(run(s, [], { roastDate: d }).notes.join()).toMatch(/Past its best/)
  })
  it('always returns finite, in-range settings', () => {
    for (const dose of [0, 5, 18, 30]) for (const y of [0, 0.1, 36, 120]) for (const time of [0, 1, 8, 30, 90])
      for (const grind of [1, 14, 30]) for (const balance of [undefined, 'sour', 'bitter', 'both', 'balanced'] as const) {
        const a = run(shot({ dose, yield: y, time, firstDrip: undefined, balance, settings: { grind } }))
        for (const v of [...Object.values(a.settings), ...Object.values(a.targets)]) expect(Number.isFinite(v)).toBe(true)
        expect(a.settings.grind).toBeGreaterThanOrEqual(1)
        expect(a.settings.grind).toBeLessThanOrEqual(30)
      }
  })
})

/** A toy machine: checks the rules settle rather than oscillate. */
describe('convergence', () => {
  it.each([[7, 2.2], [20, 3.5], [25, 1.5], [12, 5]])('settles when the ideal grind is %i (%f s per step)', (ideal, slope) => {
    const past: Shot[] = []
    let settings = defaultSettings('double')
    let targets = defaultTargets('double')
    for (let i = 0; i < 12; i++) {
      const total = Math.max(8, 30.4 + (ideal - settings.grind) * slope) // seconds to 36 g
      const firstDrip = total * 0.3
      const time = settings.brewSeconds
      const y = Math.max(0, Math.round(((time - firstDrip) * 36) / (total - firstDrip)))
      const onTarget = total >= 25 && total <= 35 && Math.abs(y - 36) <= 2
      const s = shot({ settings, targets, time, firstDrip, yield: y, choked: y < 3, ...(onTarget ? { balance: 'balanced', strength: 'good', rating: 5 } : {}) })
      const a = run(s, past)
      if (a.kind === 'done') return
      past.push(s)
      settings = a.settings
      targets = a.targets
    }
    throw new Error('did not settle in 12 shots')
  })
})

describe('dates', () => {
  it('counts local calendar days', () => {
    expect(daysSince('2026-03-01', new Date(2026, 2, 11, 23, 59).getTime())).toBe(10)
    expect(freshness('2026-03-01', new Date(2026, 2, 11).getTime())?.ok).toBe(true)
    expect(freshness(undefined, 0)).toBeNull()
  })
})
