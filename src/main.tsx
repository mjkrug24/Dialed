import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource/barlow-condensed/latin-500.css'
import '@fontsource/barlow-condensed/latin-600.css'
import './styles.css'
import { BeanForm, BeanPage, Beans } from './features/beans/Beans'
import { Brew } from './features/brew/Brew'
import { ShotPage } from './features/brew/ShotPage'
import { Guide } from './features/guide/Guide'
import { Maintenance, useOverdue } from './features/maintenance/Maintenance'
import { Milk } from './features/milk/Milk'
import { More } from './features/more/More'
import { Progress } from './features/progress/Progress'
import { useRoute } from './ui/hooks'

function Screen({ route: [a, b, c] }: { route: string[] }) {
  if (a === 'beans') return b === 'new' ? <BeanForm /> : b ? (c === 'edit' ? <BeanForm id={b} /> : <BeanPage id={b} />) : <Beans />
  if (a === 'shot' && b) return <ShotPage key={b} id={b} />
  if (a === 'progress') return <Progress />
  if (a === 'more') return b === 'milk' ? <Milk /> : b === 'maintenance' ? <Maintenance /> : b === 'guide' ? <Guide /> : <More />
  return <Brew />
}

const TABS = [
  ['brew', 'Brew', 'M5 4h14M7 4v5a5 5 0 0 0 10 0V4M12 14v2M8 20h8'],
  ['beans', 'Beans', 'M7 17C3 13 5 6 10 4s10 2 10 7-5 10-9 9-5-2-4-3zM7 17c5 0 3-5 6-7s4-3 4-5'],
  ['progress', 'Progress', 'M4 19h16M5 14l4-5 4 3 6-7'],
  ['more', 'More', 'M5 7h14M5 12h14M5 17h14'],
] as const

function App() {
  const route = useRoute()
  const overdue = useOverdue()
  const tab = route[0] === 'shot' ? 'brew' : route[0]
  const path = route.join('/')
  useEffect(() => { void window.scrollTo(0, 0) }, [path])
  return (
    <>
      <Screen route={route} />
      <nav className="tabs" aria-label="Main">
        {TABS.map(([id, label, d]) => (
          <a key={id} href={`#/${id}`} aria-current={tab === id ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {label}
            {id === 'more' && overdue > 0 && <span className="badge"><span className="sr">, {overdue} overdue</span></span>}
          </a>
        ))}
      </nav>
    </>
  )
}

registerSW({ immediate: true })
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
