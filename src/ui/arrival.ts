// The arrival card of a new game (src/npc/first-day.ts): who you are, why you
// came, and the few keys a newcomer needs. "Step ashore" starts the guide;
// "I know Ravnhavn" skips it. Enter steps ashore. Built with textContent only.
import './ledger.css'
import './arrival.css'
import { backgrounds } from '../npc/backgrounds.ts'

export function arrivalCard(clearInput: () => void) {
  const card = document.createElement('section')
  card.id = 'arrival'
  card.className = 'ledger'
  card.hidden = true
  card.tabIndex = -1
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-modal', 'true')
  card.setAttribute('aria-labelledby', 'arrival-title')
  document.body.append(card)

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
    const node = document.createElement(tag)
    if (text) node.textContent = text
    if (className) node.className = className
    return node
  }
  let answer: ((guided: boolean, background: string) => void) | undefined
  // Who you were before (src/npc/backgrounds.ts): one choice, the first by default.
  const past = make('fieldset', '', 'arrival-past')
  past.append(make('legend', 'Before you came north, you were'))
  for (const [i, b] of backgrounds.entries()) {
    const option = make('label')
    const radio = make('input')
    radio.type = 'radio'
    radio.name = 'arrival-past'
    radio.value = b.id
    radio.checked = i === 0
    const text = make('span')
    text.append(make('b', b.name), make('small', b.summary))
    option.append(radio, text)
    past.append(option)
  }
  const chosen = () => past.querySelector<HTMLInputElement>('input:checked')?.value ?? backgrounds[0]!.id
  const choose = (guided: boolean) => {
    card.hidden = true
    clearInput()
    const then = answer
    answer = undefined
    then?.(guided, chosen())
  }

  const title = make('h2', 'Ravnhavn, in Hrafnfjord')
  title.id = 'arrival-title'
  const keys = make('dl', '', 'arrival-keys')
  for (const [key, what] of [
    ['W A S D', 'walk'],
    ['Mouse', 'look around'],
    ['F', 'talk, use'],
    ['L', 'journal'],
    ['M', 'map'],
    ['I', 'bag'],
    ['Esc', 'menu'],
  ] as const) {
    const pair = make('div')
    pair.append(make('dt', key), make('dd', what))
    keys.append(pair)
  }
  const ashore = make('button', 'Step ashore')
  ashore.type = 'button'
  ashore.onclick = () => choose(true)
  const skip = make('button', 'I know Ravnhavn: no guide', 'arrival-skip')
  skip.type = 'button'
  skip.onclick = () => choose(false)
  const foot = make('footer', '', 'ledger-foot')
  foot.append(skip, ashore)
  card.append(
    make('small', 'Spring · the first day', 'eyebrow'),
    title,
    make('p', 'You came north on a trader’s boat with a sea chest, a few belongings and a sealed letter from your kinsman Ragnar to Hallvard, the chieftain here. Ragnar writes that you are honest, stubborn and in want of land.'),
    make('p', 'Ravnhavn is a fishing harbour of a dozen households. Nobody owes you anything yet. Find Hallvard, earn your keep, and make a home. After that, the fjord is yours to make of what you will.'),
    past,
    make('p', 'The line under the compass says what to do next, and the compass points the way.', 'arrival-note'),
    keys,
    foot,
  )

  window.addEventListener(
    'keydown',
    (event) => {
      if (card.hidden) return
      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        // A focused button answers for itself.
        if (!(event.target instanceof HTMLButtonElement)) choose(true)
        return
      }
      if (event.code === 'Tab') return
      // Arrow keys and Space move between and pick the backgrounds.
      if (event.target instanceof HTMLInputElement && /^(Arrow|Space)/.test(event.code)) {
        event.stopImmediatePropagation()
        return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    { capture: true },
  )

  return {
    get active() {
      return !card.hidden
    },
    /** Shows the card; `then` hears whether the player wants the guide, and who they were. */
    open(then: (guided: boolean, background: string) => void) {
      answer = then
      past.querySelector<HTMLInputElement>('input')!.checked = true
      card.hidden = false
      clearInput()
      ashore.focus({ preventScroll: true })
    },
  }
}
