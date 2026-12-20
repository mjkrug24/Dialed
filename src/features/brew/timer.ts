import { useState } from 'react'

export interface TimerState { startedAt?: number; dripAt?: number; stoppedAt?: number }
const KEY = 'dialed-timer'

const load = (): TimerState => {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? '{}') as TimerState
    // A timer left running for ages was abandoned.
    return t.startedAt && !t.stoppedAt && Date.now() - t.startedAt > 180_000 ? {} : t
  } catch { return {} }
}

/** Timestamps live in storage, so switching tabs or a reload never loses a running shot. */
export function useTimer() {
  const [t, setT] = useState(load)
  const save = (n: TimerState) => {
    try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* private mode */ }
    setT(n)
  }
  return {
    t,
    start: () => save({ startedAt: Date.now() }),
    drip: () => save({ ...t, dripAt: Date.now() }),
    stop: () => save({ ...t, stoppedAt: Date.now() }),
    reset: () => save({}),
  }
}
