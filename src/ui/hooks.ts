import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { db, getPrefs } from '../data/db'

const subscribe = (f: () => void) => {
  window.addEventListener('hashchange', f)
  return () => window.removeEventListener('hashchange', f)
}
export const useRoute = () =>
  useSyncExternalStore(subscribe, () => location.hash.replace(/^#\/?/, '') || 'brew').split('/')
export const go = (path: string) => { location.hash = `#/${path}` }

export const usePrefs = () => useLiveQuery(() => getPrefs())
export const useBeans = () => useLiveQuery(() => db.beans.orderBy('createdAt').reverse().toArray())
/** Oldest first. */
export const useShots = (beanId: string | undefined) =>
  useLiveQuery(async () => (beanId ? db.shots.where('beanId').equals(beanId).sortBy('createdAt') : []), [beanId])

/** Keeps the screen on while `on`, re-requesting after the page comes back into view. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let ended = false
    const take = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const l = await navigator.wakeLock.request('screen')
        if (ended) void l.release()
        else lock = l
      } catch { /* low battery or not allowed: the timer still works */ }
    }
    void take()
    document.addEventListener('visibilitychange', take)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', take)
      void lock?.release()
    }
  }, [on])
}

export function useNow(on: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [on])
  return now
}
