import { useState } from 'react'
import { go, useBeans } from '../../ui/hooks'
import { Page } from '../../ui/kit'

const STEPS: [string, string][] = [
  ['Warm everything up', 'Run hot water through the portafilter and basket, and rinse your cup. Cold metal pulls heat out of the shot.'],
  ['Dry the basket', 'Wipe the 2 cup single wall basket dry. Put the portafilter on your scale and zero it.'],
  ['Grind', 'Set the side dial to the grind size shown on the Brew tab, and the grind amount under the Grind button. Twist on the dosing funnel, then push the portafilter into the cradle and let go.'],
  ['Level and tamp', 'Tap the portafilter so the coffee settles flat. Tamp straight down, firmly, with the same pressure every time. 22 to 33 lb is the range to aim for.'],
  ['Trim and weigh', 'Take the funnel off. Rest the Razor on the rim and turn it back and forth over a knock box. Weigh what’s left: that’s your coffee in.'],
  ['Wipe the rim', 'Brush loose grounds off the rim so the basket seals.'],
  ['Purge', 'Run the Brew button for a moment with nothing locked in. This steadies the temperature.'],
  ['Lock in', 'Line the handle up with INSERT, then turn it toward the center until it’s snug. Put the scale and cup underneath and zero it.'],
  ['Brew', 'Set Brew to Custom with the seconds on the Brew tab. Touch Brew and press Start here together. Press First drip when coffee appears, and Stop when the machine stops.'],
]

export function Guide() {
  const beans = useBeans()
  const [i, setI] = useState(0)
  const [title, text] = STEPS[i]
  const last = i === STEPS.length - 1
  return (
    <Page title="First shot" back="#/more">
      <progress value={i + 1} max={STEPS.length} aria-label="Guide progress" />
      <section className="step" aria-live="polite">
        <p className="sub">Step {i + 1} of {STEPS.length}</p>
        <h2>{title}</h2>
        <p>{text}</p>
      </section>
      <button className="btn tall primary" onClick={() => (last ? go(beans?.length ? 'brew' : 'beans/new') : setI(i + 1))}>
        {!last ? 'Next' : beans?.length ? 'Open the timer' : 'Add your beans'}
      </button>
      <button className="btn quiet" disabled={i === 0} onClick={() => setI(i - 1)}>Previous step</button>
    </Page>
  )
}
