import type { Basket, Settings, Targets } from './types'

/** From the Breville BES880 instruction book. */
export const GRIND = { min: 1, max: 30 }
export const BASKET: Record<Basket, { min: number; max: number }> = {
  single: { min: 8, max: 11 },
  double: { min: 16, max: 19 },
}
export const FIRST_DRIP = { min: 8, max: 12 }
export const FRESH_DAYS = { min: 5, max: 20 }
export const MILK_C = { min: 55, max: 65 }

/** Sanity limits for inputs. The manual doesn't publish the machine's own limits for these. */
export const LIMITS = {
  grindSeconds: { min: 3, max: 40 },
  brewSeconds: { min: 5, max: 90 },
  tempOffset: { min: -2, max: 2 },
  froth: { min: 1, max: 8 },
  milkC: { min: 40, max: 76 },
  lagSeconds: { min: 0, max: 10 },
}

/** Grind 14 is Breville's suggested start. The rest is common espresso practice. */
export const defaultSettings = (basket: Basket): Settings => ({
  grind: 14,
  grindSeconds: basket === 'double' ? 15 : 8,
  brewSeconds: 30,
  tempOffset: 0,
})

export const defaultTargets = (basket: Basket): Targets =>
  basket === 'double'
    ? { dose: 18, yield: 36, refYield: 36, timeMin: 25, timeMax: 35 }
    : { dose: 9, yield: 18, refYield: 18, timeMin: 25, timeMax: 35 }

export const clamp = (n: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, n))

export const tempLabel = (o: number) => (o === 0 ? 'Default' : o > 0 ? `+${o}` : `−${-o}`)

/** Whole days from a YYYY-MM-DD date to a moment, in local time. */
export function daysSince(date: string, now: number): number {
  const [y, m, d] = date.split('-').map(Number)
  const n = new Date(now)
  return Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000)
}

export function localDate(now = Date.now()): string {
  const n = new Date(now)
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}

export function freshness(roastDate: string | undefined, now: number): { days: number; ok: boolean; text: string } | null {
  if (!roastDate) return null
  const days = daysSince(roastDate, now)
  if (days < 0) return { days, ok: false, text: 'Roast date is in the future' }
  const age = days === 0 ? 'Roasted today' : `${days} day${days === 1 ? '' : 's'} off roast`
  if (days < FRESH_DAYS.min) return { days, ok: false, text: `${age}. Very fresh, so shots may be uneven` }
  if (days > FRESH_DAYS.max) return { days, ok: false, text: `${age}. Past its best, so shots may run fast` }
  return { days, ok: true, text: `${age}. Good to brew` }
}
