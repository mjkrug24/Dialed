import Dexie, { type Table } from 'dexie'
import { defaultSettings, defaultTargets } from '../domain/machine'
import type { Basket, Bean, MaintenanceItem, MilkDrink, Prefs, Roast, Shot } from '../domain/types'

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export const defaultPrefs: Prefs = { id: 'prefs', unit: 'F', burrEpoch: 0 }

const seedMilk: MilkDrink[] = [
  { id: 'latte', name: 'Latte', tempC: 60, froth: 3, notes: '' },
  { id: 'flat-white', name: 'Flat white', tempC: 60, froth: 2, notes: '' },
  { id: 'cappuccino', name: 'Cappuccino', tempC: 60, froth: 6, notes: '' },
]

const seedMaintenance: MaintenanceItem[] = [
  { id: 'filter', name: 'Replace water filter', intervalDays: 90, note: 'Breville says every 3 months or 40 L, whichever comes first.' },
  { id: 'clean', name: 'Cleaning cycle', intervalDays: 60, note: 'Run it sooner if the machine prompts you. Settings, then Clean Cycle.' },
  { id: 'descale', name: 'Descale', intervalDays: 90, note: 'The machine’s own prompt is based on your water hardness, so follow that first.' },
  { id: 'grinder', name: 'Clean grinder burrs', intervalDays: 30, note: 'Unplug it, empty the hopper, lift out the upper burr and brush it.' },
]

export class DialedDB extends Dexie {
  beans!: Table<Bean, string>
  shots!: Table<Shot, string>
  milk!: Table<MilkDrink, string>
  maintenance!: Table<MaintenanceItem, string>
  prefs!: Table<Prefs, string>

  constructor(name = 'dialed') {
    super(name)
    this.version(1).stores({
      beans: 'id, createdAt',
      shots: 'id, beanId, createdAt',
      milk: 'id, name',
      maintenance: 'id',
      prefs: 'id',
    })
    this.on('populate', () => {
      this.milk.bulkAdd(seedMilk)
      this.maintenance.bulkAdd(seedMaintenance)
      this.prefs.add(defaultPrefs)
    })
  }
}

export const db = new DialedDB()

export const getPrefs = async (d = db) => (await d.prefs.get('prefs')) ?? defaultPrefs
export const setPrefs = async (p: Partial<Prefs>, d = db) => {
  await d.prefs.put({ ...(await getPrefs(d)), ...p })
}

/** Ask the browser not to evict our data. Harmless if it says no. */
export const keepData = () => void navigator.storage?.persist?.().catch(() => {})

export function makeBean(
  b: { name: string; roaster: string; roast: Roast; roastDate?: string; basket: Basket },
  burrEpoch: number,
): Bean {
  return {
    ...b,
    id: newId(),
    targets: defaultTargets(b.basket),
    next: defaultSettings(b.basket),
    nextBurrEpoch: burrEpoch,
    createdAt: Date.now(),
  }
}

/** Saves a new shot and carries its settings forward as the starting point for the next. */
export async function addShot(shot: Shot, d = db) {
  await d.transaction('rw', d.shots, d.beans, async () => {
    await d.shots.add(shot)
    await d.beans.update(shot.beanId, { next: shot.settings, nextBurrEpoch: shot.burrEpoch })
  })
}

export async function deleteShot(shot: Shot, d = db) {
  await d.transaction('rw', d.shots, d.beans, async () => {
    await d.shots.delete(shot.id)
    const bean = await d.beans.get(shot.beanId)
    if (bean?.recipe?.shotId === shot.id) await d.beans.put({ ...bean, recipe: undefined })
  })
}

export async function deleteBean(id: string, d = db) {
  await d.transaction('rw', d.shots, d.beans, d.prefs, async () => {
    await d.shots.where('beanId').equals(id).delete()
    await d.beans.delete(id)
    const prefs = await getPrefs(d)
    if (prefs.activeBeanId === id) {
      const other = await d.beans.orderBy('createdAt').last()
      await d.prefs.put({ ...prefs, activeBeanId: other?.id })
    }
  })
}
