// Regenerates the PNG icons in public/.
import { chromium } from '@playwright/test'
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%"><rect width="100" height="100" fill="#14181b"/>
<g fill="none" stroke-linecap="round" stroke-width="7"><path d="M29.5 70.5A29 29 0 1 1 70.5 70.5" stroke="#f3f5f6"/><path d="M62 24A29 29 0 0 1 78 43" stroke="#e09a35"/></g>
<path d="M50 50L66 34" stroke="#f3f5f6" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="50" r="7" fill="#f3f5f6"/></svg>`
const b = await chromium.launch({ channel: 'chrome' })
await Promise.all([['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]].map(async ([n, s]) => {
  const p = await b.newPage({ viewport: { width: s, height: s } })
  await p.setContent(`<style>body{margin:0;height:100vh}svg{display:block}</style>${svg}`)
  await p.screenshot({ path: `public/${n}.png` })
}))
await b.close()
