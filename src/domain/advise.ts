import { BASKET, clamp, freshness, GRIND, LIMITS, tempLabel } from './machine'
import type { Bean, Settings, Shot, Targets } from './types'

export type AdviceKind = 'grind' | 'dose' | 'brew' | 'yield' | 'temp' | 'burr' | 'technique' | 'taste' | 'done'

export interface Advice {
  kind: AdviceKind
  title: string
  /** The single control to change. */
  change?: { label: string; from: string; to: string }
  why: string
  notes: string[]
  settings: Settings
  targets: Targets
  /** True when accepting this means the upper burr has moved. */
  movesBurr?: boolean
}

const DOSE_TOLERANCE = 0.5
const YIELD_TOLERANCE = 2
const ASSUMED_FIRST_DRIP = 8
const MAX_STEPS = 3
const r1 = (n: number) => Math.round(n * 10) / 10
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** When flow began, and how fast it ran after that. */
function flow(s: Shot) {
  const known = s.firstDrip !== undefined && s.firstDrip > 0 && s.firstDrip < s.time
  const start = known ? s.firstDrip! : Math.min(ASSUMED_FIRST_DRIP, s.time / 2)
  return { start, rate: s.yield / Math.max(s.time - start, 1), known }
}

/** Seconds this shot would have taken to reach `grams`, wherever it was actually stopped. */
export function timeToYield(s: Shot, grams: number): number {
  const f = flow(s)
  return f.start + grams / f.rate
}

const flowed = (s: Shot) => !s.choked && s.yield > 0 && s.time > 0

export function advise(shot: Shot, bean: Pick<Bean, 'roastDate'>, allShots: Shot[]): Advice {
  const { settings, targets } = shot
  const basket = BASKET[shot.basket]
  // Newest first, only shots whose grind numbers mean the same thing.
  const past = allShots
    .filter(
      (s) =>
        s.id !== shot.id &&
        s.beanId === shot.beanId &&
        s.burrEpoch === shot.burrEpoch &&
        s.basket === shot.basket &&
        s.createdAt < shot.createdAt,
    )
    .sort((a, b) => b.createdAt - a.createdAt)

  const notes: string[] = []
  const fresh = freshness(bean.roastDate, shot.createdAt)
  if (fresh && !fresh.ok) notes.push(`${fresh.text}.`)

  const make = (a: Pick<Advice, 'kind' | 'title' | 'why'> & Partial<Advice>): Advice => ({
    settings,
    targets,
    ...a,
    notes: [...(a.notes ?? []), ...notes],
  })

  /** The most recent change made to a value over the last few shots; 0 if it was steady. */
  const lastMove = (get: (s: Shot) => number) => {
    const run = [shot, ...past].slice(0, 4).map(get)
    for (let i = 0; i + 1 < run.length; i++) if (run[i] !== run[i + 1]) return run[i] - run[i + 1]
    return 0
  }
  /** Going back the way we came: only ever go half as far. Returns 0 if there's no room left. */
  const damp = (delta: number, last: number) =>
    Math.sign(delta) === -Math.sign(last)
      ? Math.sign(delta) * Math.min(Math.abs(delta), Math.floor(Math.abs(last) / 2))
      : delta

  const moveGrind = (delta: number, why: string, extra: string[] = []): Advice => {
    const word = delta < 0 ? 'finer' : 'coarser'
    const to = clamp(settings.grind + delta, GRIND)
    if (to === settings.grind) {
      return make({
        kind: 'burr',
        title: `Move the upper burr one position ${word}`,
        change: { label: 'Upper burr', from: 'Current', to: `1 ${word}` },
        why: `${why} The dial is already at ${settings.grind}, so it can't go any ${word}.`,
        movesBurr: true,
        notes: [
          'Leave the dial where it is. Unplug the machine and empty the hopper before you lift out the burr.',
          'Old grind numbers won’t match after this, so the app starts a fresh comparison.',
          ...extra,
        ],
      })
    }
    return make({
      kind: 'grind',
      title: `Grind ${plural(Math.abs(to - settings.grind), 'step')} ${word}`,
      change: { label: 'Grind size', from: String(settings.grind), to: String(to) },
      why,
      settings: { ...settings, grind: to },
      notes: [
        'Run a little coffee through and discard it. Grounds left from the old setting will skew the next shot.',
        `Weigh your dose again: the same grind time gives ${delta < 0 ? 'less' : 'more'} coffee at a ${word} setting.`,
        ...extra,
      ],
    })
  }

  // 1. Nothing came through.
  if (!flowed(shot)) {
    const last = lastMove((s) => s.settings.grind)
    const steps = Math.max(1, damp(MAX_STEPS, last))
    return moveGrind(
      steps,
      'Water couldn’t get through the puck, so the grind is too fine.',
      shot.dose > basket.max
        ? [`${shot.dose} g is also over this basket’s ${basket.max} g limit. Trim it with the Razor.`]
        : [],
    )
  }

  // You like it. Taste outranks the numbers.
  if (shot.balance === 'balanced' && shot.strength !== 'weak' && shot.strength !== 'strong' && (shot.rating ?? 0) >= 4) {
    return make({
      kind: 'done',
      title: 'Dialed in',
      why: 'Balanced, and you rated it highly. Save these settings as the recipe and change nothing.',
    })
  }

  // 2. Dose.
  const doseMiss = shot.dose - targets.dose
  if (Math.abs(doseMiss) > DOSE_TOLERANCE) {
    const to = clamp(Math.round((settings.grindSeconds * targets.dose) / Math.max(shot.dose, 1)), LIMITS.grindSeconds)
    if (to !== settings.grindSeconds) {
      return make({
        kind: 'dose',
        title: `Grind for ${plural(Math.abs(to - settings.grindSeconds), 'second')} ${to > settings.grindSeconds ? 'longer' : 'less'}`,
        change: { label: 'Grind amount', from: `${settings.grindSeconds} s`, to: `${to} s` },
        why: `You had ${shot.dose} g in the basket and want ${targets.dose} g. Fix the dose first, because it changes how the shot flows.`,
        settings: { ...settings, grindSeconds: to },
      })
    }
    notes.push(
      doseMiss > 0
        ? `Dose was ${r1(doseMiss)} g over. That’s less than a second of grinding, so trim it by hand.`
        : `Dose was ${r1(-doseMiss)} g short. That’s less than a second of grinding, so top it up by hand.`,
    )
  }

  // 3. Flow rate.
  const f = flow(shot)
  const est = timeToYield(shot, targets.refYield)
  const about = f.known ? '' : ' This is a rough estimate because first drip wasn’t timed.'

  // Seconds gained per step finer, measured on this bag if possible.
  let perStep: number | null = null
  const other = past.find(
    (s) => flowed(s) && s.settings.grind !== settings.grind && Math.abs(s.dose - shot.dose) <= 1,
  )
  if (other) {
    const slope = (timeToYield(other, targets.refYield) - est) / (settings.grind - other.settings.grind)
    if (slope >= 0.3) perStep = slope
  }

  const tooFast = est < targets.timeMin
  const tooSlow = est > targets.timeMax
  if (tooFast || tooSlow) {
    const edge = tooFast ? targets.timeMin - est : est - targets.timeMax
    const size = perStep
      ? clamp(Math.round(Math.abs((targets.timeMin + targets.timeMax) / 2 - est) / perStep), { min: 1, max: MAX_STEPS })
      : edge <= 4 ? 1 : edge <= 9 ? 2 : MAX_STEPS
    const want = tooFast ? -size : size
    const why =
      `At this flow, ${targets.refYield} g takes about ${Math.round(est)} s. You want ${targets.timeMin}–${targets.timeMax} s, so it’s running too ${tooFast ? 'fast' : 'slowly'}.${about}` +
      (perStep ? ` On this bag, one step is worth about ${r1(perStep)} s.` : '')
    const delta = damp(want, lastMove((s) => s.settings.grind))
    if (delta !== 0) return moveGrind(delta, why)

    // The right grind sits between two clicks: use dose as the fine adjustment.
    const dose = clamp(r1(targets.dose + (tooFast ? 0.5 : -0.5)), basket)
    if (dose !== targets.dose) {
      return make({
        kind: 'dose',
        title: `Use ${dose} g of coffee`,
        change: { label: 'Dose', from: `${targets.dose} g`, to: `${dose} g` },
        why: `${why} The step next to this one overshot the other way, so keep the grind and nudge the dose.`,
        targets: { ...targets, dose },
        notes: ['Half a gram is less than a second of grinding. Trim or top up by hand.'],
      })
    }
    return moveGrind(want, why)
  }

  // 4. Flow is right but the machine stopped at the wrong moment.
  const brewFor = (grams: number) =>
    clamp(Math.round(settings.brewSeconds + (f.start + grams / f.rate - shot.time)), LIMITS.brewSeconds)
  const yieldMiss = shot.yield - targets.yield
  if (Math.abs(yieldMiss) > YIELD_TOLERANCE) {
    const to = brewFor(targets.yield)
    if (to !== settings.brewSeconds) {
      return make({
        kind: 'brew',
        title: `Brew ${plural(Math.abs(to - settings.brewSeconds), 'second')} ${to > settings.brewSeconds ? 'longer' : 'shorter'}`,
        change: { label: 'Custom brew', from: `${settings.brewSeconds} s`, to: `${to} s` },
        why: `The flow is right, but you got ${shot.yield} g and want ${targets.yield} g. Leave the grind alone.${about}`,
        settings: { ...settings, brewSeconds: to },
      })
    }
  }

  // 5. The numbers are fine, so go by taste.
  if (!shot.balance) {
    return make({
      kind: 'taste',
      title: 'On target. How does it taste?',
      why: 'Dose, flow and yield all look right. Edit this shot to add how it tasted, and the next step will follow from that.',
    })
  }
  if (shot.balance === 'both') {
    return make({
      kind: 'technique',
      title: 'Keep the settings, fix the puck',
      change: undefined,
      why: 'Sour and bitter together usually means channeling: water found a weak spot and skipped part of the coffee.',
      notes: ['Dry the basket, break up clumps, tap to level, then tamp flat and firm. Pull it again with nothing else changed.'],
    })
  }

  const moveYield = (dir: 1 | -1, why: string): Advice | null => {
    const step = Math.max(2, Math.round(targets.refYield * 0.1))
    const room = { min: Math.round(targets.refYield * 0.8), max: Math.round(targets.refYield * 1.25) }
    const delta = damp(dir * step, lastMove((s) => s.targets.yield))
    const to = clamp(targets.yield + delta, room)
    // A change smaller than the yield tolerance wouldn't be noticeable.
    if (Math.sign(to - targets.yield) !== dir || Math.abs(to - targets.yield) < YIELD_TOLERANCE) return null
    const brewSeconds = brewFor(to)
    return make({
      kind: 'yield',
      title: `${dir > 0 ? 'Run it longer' : 'Stop it sooner'}, to ${to} g`,
      change:
        brewSeconds === settings.brewSeconds
          ? { label: 'Yield', from: `${targets.yield} g`, to: `${to} g` }
          : { label: 'Custom brew', from: `${settings.brewSeconds} s`, to: `${brewSeconds} s` },
      why,
      settings: { ...settings, brewSeconds },
      targets: { ...targets, yield: to },
    })
  }
  const nudgeGrind = (dir: 1 | -1, why: string): Advice | null => {
    const predicted = est - dir * (perStep ?? 2)
    if (predicted < targets.timeMin || predicted > targets.timeMax) return null
    if (damp(dir, lastMove((s) => s.settings.grind)) === 0) return null
    if (clamp(settings.grind + dir, GRIND) === settings.grind) return null
    return moveGrind(dir, why)
  }
  const moveTemp = (dir: 1 | -1, why: string): Advice | null => {
    if (damp(dir, lastMove((s) => s.settings.tempOffset)) === 0) return null
    const to = clamp(settings.tempOffset + dir, LIMITS.tempOffset)
    if (to === settings.tempOffset) return null
    return make({
      kind: 'temp',
      title: `Brew one step ${dir > 0 ? 'hotter' : 'cooler'}`,
      change: { label: 'Brew temperature', from: tempLabel(settings.tempOffset), to: tempLabel(to) },
      why,
      settings: { ...settings, tempOffset: to },
      notes: ['On the machine: Settings, then Brew Temperature. It applies to every drink, so change it back for other beans.'],
    })
  }
  const exhausted = () =>
    make({
      kind: 'technique',
      title: 'Repeat this shot unchanged',
      why: 'You’ve already bracketed the useful changes from here. Pull it again to check the result is consistent, or pick your best-rated shot as the recipe.',
    })

  if (shot.balance === 'sour') {
    const why = 'The numbers are on target but it’s sour, so the coffee needs more extraction.'
    return moveYield(1, why) ?? nudgeGrind(-1, why) ?? moveTemp(1, why) ?? exhausted()
  }
  if (shot.balance === 'bitter') {
    const why = 'The numbers are on target but it’s bitter, so the coffee needs less extraction.'
    return moveYield(-1, why) ?? nudgeGrind(1, why) ?? moveTemp(-1, why) ?? exhausted()
  }
  if (shot.strength === 'weak') {
    return moveYield(-1, 'It’s balanced but weak. Less water through the same coffee makes it stronger.') ?? exhausted()
  }
  if (shot.strength === 'strong') {
    return moveYield(1, 'It’s balanced but too strong. A little more water through the same coffee opens it up.') ?? exhausted()
  }
  return make({
    kind: 'technique',
    title: 'Repeat this shot unchanged',
    why: shot.rating
      ? 'It’s on target and balanced. If it still isn’t exciting, that may be the bean. Pull it again before changing anything.'
      : 'It’s on target and balanced. Add a rating of 4 or 5 if you’d be happy to drink it every day.',
  })
}
