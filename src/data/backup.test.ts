import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { defaultTargets } from '../domain/machine'
import type { Shot } from '../domain/types'
import { exportBackup, parseBackup, restoreBackup } from './backup'
import { addShot, deleteBean, DialedDB, getPrefs, makeBean, setPrefs } from './db'

async function filled(name: string) {
  const d = new DialedDB(name)
  const bean = makeBean({ name: 'Test', roaster: '', roast: 'medium', basket: 'double' }, 0)
  await d.beans.add(bean)
  await setPrefs({ activeBeanId: bean.id }, d)
  const shot: Shot = {
    id: 's1', beanId: bean.id, createdAt: 1, basket: 'double', targets: defaultTargets('double'), burrEpoch: 0,
    settings: { ...bean.next, grind: 11 }, dose: 18, yield: 36, time: 30, choked: false, notes: '',
  }
  await addShot(shot, d)
  return { d, bean }
}

it('round trips into an empty database', async () => {
  const { d } = await filled('a')
  const b = await exportBackup(d)
  const other = new DialedDB('b')
  await restoreBackup(parseBackup(JSON.stringify(b)), other)
  const { exportedAt: _a, ...x } = await exportBackup(other)
  const { exportedAt: _b, ...y } = b
  expect(x).toEqual(y)
  expect(x.maintenance).toHaveLength(4)
})

it('rejects bad files', async () => {
  const { d } = await filled('c')
  const b = await exportBackup(d)
  expect(() => parseBackup('nope')).toThrow(/isn’t a Dialed/)
  expect(() => parseBackup('null')).toThrow(/isn’t a Dialed/)
  expect(() => parseBackup('{"app":"x"}')).toThrow(/isn’t a Dialed/)
  expect(() => parseBackup(JSON.stringify({ ...b, version: 2 }))).toThrow(/newer/)
  expect(() => parseBackup(JSON.stringify({ ...b, shots: [{ id: 's' }] }))).toThrow(/damaged \(shots\)/)
  expect(() => parseBackup(JSON.stringify({ ...b, beans: undefined }))).toThrow(/damaged \(beans\)/)
})

it('accepts backups from before the lag setting, and keeps it when present', async () => {
  const { d } = await filled('lag')
  const before = await exportBackup(d)
  expect(before.prefs[0]).not.toHaveProperty('lagSeconds')
  expect(() => parseBackup(JSON.stringify(before))).not.toThrow()
  await setPrefs({ lagSeconds: 2.5 }, d)
  const other = new DialedDB('lag2')
  await restoreBackup(parseBackup(JSON.stringify(await exportBackup(d))), other)
  expect((await getPrefs(other)).lagSeconds).toBe(2.5)
  expect(() => parseBackup(JSON.stringify({ ...before, prefs: [{ ...before.prefs[0], lagSeconds: 'x' }] }))).toThrow(/damaged \(prefs\)/)
})

it('keeps existing data when a restore fails midway', async () => {
  const { d } = await filled('e')
  const b = await exportBackup(d)
  await expect(restoreBackup({ ...b, shots: [b.shots[0], b.shots[0]] }, d)).rejects.toThrow()
  expect(await d.shots.count()).toBe(1)
  expect(await d.beans.count()).toBe(1)
})

it('carries shot settings forward and cleans up with the bean', async () => {
  const { d, bean } = await filled('f')
  expect((await d.beans.get(bean.id))?.next.grind).toBe(11)
  await deleteBean(bean.id, d)
  expect(await d.shots.count()).toBe(0)
  expect((await getPrefs(d)).activeBeanId).toBeUndefined()
})
