export type Basket = 'single' | 'double'
export type Roast = 'light' | 'medium' | 'dark'
export type Balance = 'sour' | 'balanced' | 'bitter' | 'both'
export type Strength = 'weak' | 'good' | 'strong'

/** What you physically set on the machine for a shot. */
export interface Settings {
  /** Side dial, 1 (finest) to 30 (coarsest). */
  grind: number
  /** Grind amount, in seconds. */
  grindSeconds: number
  /** Custom brew duration, in seconds. */
  brewSeconds: number
  /** Steps away from the machine's default brew temperature. */
  tempOffset: number
}

export interface Targets {
  dose: number
  yield: number
  /** The yield that timeMin/timeMax describe. Taste advice moves `yield` but not this. */
  refYield: number
  timeMin: number
  timeMax: number
}

export interface Recipe extends Settings {
  shotId: string
  dose: number
  yield: number
  time: number
  burrEpoch: number
  savedAt: number
}

export interface Bean {
  id: string
  name: string
  roaster: string
  roast: Roast
  /** YYYY-MM-DD */
  roastDate?: string
  basket: Basket
  targets: Targets
  next: Settings
  nextBurrEpoch: number
  recipe?: Recipe
  createdAt: number
}

export interface Shot {
  id: string
  beanId: string
  createdAt: number
  basket: Basket
  settings: Settings
  /** Targets as they were when the shot was pulled. */
  targets: Targets
  /** Goes up each time the upper burr is moved; grind numbers only compare within one epoch. */
  burrEpoch: number
  dose: number
  yield: number
  time: number
  firstDrip?: number
  choked: boolean
  balance?: Balance
  strength?: Strength
  rating?: number
  notes: string
}

export interface MilkDrink {
  id: string
  name: string
  tempC: number
  froth: number
  notes: string
}

export interface MaintenanceItem {
  id: string
  name: string
  intervalDays: number
  /** YYYY-MM-DD */
  lastDone?: string
  note: string
}

export interface Prefs {
  id: 'prefs'
  unit: 'F' | 'C'
  activeBeanId?: string
  burrEpoch: number
  /** Seconds between touching Brew and the machine's own count starting. Missing in older data. */
  lagSeconds?: number
}
