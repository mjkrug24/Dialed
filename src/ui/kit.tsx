import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export const r1 = (n: number) => Math.round(n * 10) / 10

/** Accepts a comma decimal too, since some phone keypads only offer that. */
export const parseNum = (s: string) => {
  const n = Number(s.trim().replace(',', '.'))
  return s.trim() === '' || !Number.isFinite(n) || n < 0 ? undefined : n
}

export function Page({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="page">
      <header className="page-head">
        {back && (
          <a className="back" href={back} aria-label="Back">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </a>
        )}
        <h1>{title}</h1>
        {action}
      </header>
      {children}
    </main>
  )
}

export function Stepper(p: {
  label: string
  value: number
  onChange: (n: number) => void
  min: number
  max: number
  step?: number
  unit?: string
  format?: (n: number) => string
  hint?: string
}) {
  const { step = 1 } = p
  const id = useId()
  const set = (n: number) => p.onChange(r1(Math.min(p.max, Math.max(p.min, n))))
  return (
    <div className="stepper" role="group" aria-labelledby={id}>
      <div className="stepper-label">
        <span id={id}>{p.label}</span>
        {p.hint && <small>{p.hint}</small>}
      </div>
      <button type="button" aria-label={`Decrease ${p.label}`} disabled={p.value <= p.min} onClick={() => set(p.value - step)}>−</button>
      <output className="num" aria-live="polite">
        {p.format ? p.format(p.value) : p.value}
        {p.unit && <i>{p.unit}</i>}
      </output>
      <button type="button" aria-label={`Increase ${p.label}`} disabled={p.value >= p.max} onClick={() => set(p.value + step)}>+</button>
    </div>
  )
}

export function Choice<T extends string | number>(p: {
  label: string
  value: T | undefined
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  const id = useId()
  return (
    <div className="field">
      <span className="label" id={id}>{p.label}</span>
      <div className="choice" role="group" aria-labelledby={id}>
        {p.options.map((o) => (
          <button type="button" key={o.value} aria-pressed={p.value === o.value} onClick={() => p.onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function NumField(p: { label: string; unit: string; value: string; onChange: (s: string) => void; error?: string; placeholder?: string }) {
  const id = useId()
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{p.label}</label>
      <div className="with-unit">
        <input
          id={id} className="num" inputMode="decimal" autoComplete="off" value={p.value} placeholder={p.placeholder}
          aria-invalid={!!p.error} aria-describedby={p.error ? `${id}-e` : undefined}
          onChange={(e) => p.onChange(e.target.value)} onFocus={(e) => e.target.select()}
        />
        <span>{p.unit}</span>
      </div>
      {p.error && <p className="error" id={`${id}-e`}>{p.error}</p>}
    </div>
  )
}

export function TextField(p: { label: string; value: string; onChange: (s: string) => void; type?: 'text' | 'date'; max?: string; error?: string; area?: boolean; placeholder?: string }) {
  const id = useId()
  const common = { id, value: p.value, placeholder: p.placeholder, 'aria-invalid': !!p.error }
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{p.label}</label>
      {p.area
        ? <textarea {...common} rows={2} onChange={(e) => p.onChange(e.target.value)} />
        : <input {...common} type={p.type ?? 'text'} max={p.max} autoComplete="off" onChange={(e) => p.onChange(e.target.value)} />}
      {p.error && <p className="error">{p.error}</p>}
    </div>
  )
}

/** Deletes need a second tap. */
export function ConfirmButton({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  const t = useRef<number>(undefined)
  useEffect(() => () => clearTimeout(t.current), [])
  return (
    <button
      type="button" className="btn danger"
      onClick={() => {
        if (armed) return onConfirm()
        setArmed(true)
        t.current = window.setTimeout(() => setArmed(false), 4000)
      }}
    >
      {armed ? confirm : label}
    </button>
  )
}

export const Empty = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="empty"><h2>{title}</h2>{children}</div>
)
