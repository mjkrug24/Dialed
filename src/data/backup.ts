import type { Table } from 'dexie'
import { db, type DialedDB } from './db'

const TABLES = ['beans', 'shots', 'milk', 'maintenance', 'prefs'] as const
type Row = Record<string, unknown>
export type Backup = { app: 'dialed'; version: 1; exportedAt: string } & Record<(typeof TABLES)[number], Row[]>

export async function exportBackup(d: DialedDB = db): Promise<Backup> {
  const rows = await d.transaction('r', TABLES.map((t) => d[t] as Table), () => Promise.all(TABLES.map((t) => (d[t] as Table).toArray())))
  return {
    app: 'dialed',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...(Object.fromEntries(TABLES.map((t, i) => [t, rows[i]])) as Record<(typeof TABLES)[number], Row[]>),
  }
}

type Check = (v: unknown) => boolean
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v)
const str: Check = (v) => typeof v === 'string'
const bool: Check = (v) => typeof v === 'boolean'
const id: Check = (v) => typeof v === 'string' && v.length > 0
const date: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const oneOf = (...xs: unknown[]): Check => (v) => xs.includes(v)
const opt = (c: Check): Check => (v) => v === undefined || c(v)
const obj = (shape: Record<string, Check>): Check => (v) =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.entries(shape).every(([k, c]) => c((v as Row)[k]))

const settings = { grind: num, grindSeconds: num, brewSeconds: num, tempOffset: num }
const targets = obj({ dose: num, yield: num, refYield: num, timeMin: num, timeMax: num })
const basket = oneOf('single', 'double')

const SHAPES: Record<(typeof TABLES)[number], Check> = {
  beans: obj({
    id, name: str, roaster: str, roast: oneOf('light', 'medium', 'dark'), roastDate: opt(date), basket, targets,
    next: obj(settings), nextBurrEpoch: num, createdAt: num,
    recipe: opt(obj({ ...settings, shotId: str, dose: num, yield: num, time: num, burrEpoch: num, savedAt: num })),
  }),
  shots: obj({
    id, beanId: id, createdAt: num, basket, settings: obj(settings), targets, burrEpoch: num, dose: num, yield: num,
    time: num, firstDrip: opt(num), choked: bool, notes: str, rating: opt(num),
    balance: opt(oneOf('sour', 'balanced', 'bitter', 'both')), strength: opt(oneOf('weak', 'good', 'strong')),
  }),
  milk: obj({ id, name: str, tempC: num, froth: num, notes: str }),
  maintenance: obj({ id, name: str, intervalDays: num, lastDone: opt(date), note: str }),
  prefs: obj({ id: oneOf('prefs'), unit: oneOf('F', 'C'), activeBeanId: opt(str), burrEpoch: num, lagSeconds: opt(num) }),
}

export function parseBackup(text: string): Backup {
  let data: Row
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('That file isn’t a Dialed backup.')
  }
  if (!data || data.app !== 'dialed') throw new Error('That file isn’t a Dialed backup.')
  if (data.version !== 1) throw new Error('That backup was made by a newer version of Dialed.')
  for (const t of TABLES) {
    const rows = data[t]
    if (!Array.isArray(rows) || !rows.every(SHAPES[t])) throw new Error(`That backup is damaged (${t}), so nothing was changed.`)
  }
  return data as unknown as Backup
}

/** Replaces everything, or nothing if any part fails. */
export async function restoreBackup(b: Backup, d: DialedDB = db) {
  await d.transaction('rw', TABLES.map((t) => d[t] as Table), async () => {
    for (const t of TABLES) {
      await (d[t] as Table).clear()
      await (d[t] as Table).bulkAdd(b[t])
    }
  })
}
