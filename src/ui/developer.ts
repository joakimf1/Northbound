// The Developer section of Settings, in the pause menu (src/dev/tools.ts):
// flight, silver, any item, time, travel, friendship and property. Offered
// in a dev build or with ?dev in the address. Built with textContent only.
import {
  befriendAll,
  destinations,
  finishLonghouse,
  giveItem,
  giveSilver,
  itemList,
  makeHersir,
  ownEverything,
  skipTime,
  type Destination,
} from '../dev/tools.ts'
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'

export interface DeveloperHost {
  game: GameState
  flying(): boolean
  setFlying(on: boolean): void
  /** Closes the menu and puts the traveller there; a reason when it cannot. */
  travel(to: Destination): string | undefined
  /** Redraws the bag and anything showing silver. */
  refresh(): void
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  return node
}

export function developerSection(host: DeveloperHost) {
  const section = el('section', '', 'settings-developer')
  const status = el('p', 'Changes are real: a save keeps them.', 'settings-note developer-status')
  status.setAttribute('role', 'status')
  const report = (text: string) => {
    status.textContent = text
    host.refresh()
  }
  const button = (label: string, run: () => string | undefined) => {
    const b = el('button', label)
    b.type = 'button'
    b.addEventListener('click', () => {
      const said = run()
      if (said) report(said)
    })
    return b
  }
  const line = (label: string, ...controls: HTMLElement[]) => {
    const row = el('div', '', 'settings-line')
    const group = el('div', '', 'settings-choice')
    group.append(...controls)
    row.append(el('span', label, 'settings-label'), group)
    return row
  }

  const fly = el('button', '')
  fly.type = 'button'
  fly.setAttribute('aria-label', 'Flight')
  const syncFly = () => {
    fly.textContent = host.flying() ? 'On' : 'Off'
    fly.setAttribute('aria-pressed', String(host.flying()))
  }
  fly.addEventListener('click', () => {
    host.setFlying(!host.flying())
    syncFly()
    report(host.flying() ? 'Flying. Space rises, C sinks, Shift is fast.' : 'Back on your feet.')
  })
  syncFly()

  const items = el('select', '', 'developer-select')
  items.setAttribute('aria-label', 'Item')
  for (const item of itemList()) {
    const option = el('option', item.name)
    option.value = item.id
    items.append(option)
  }
  const count = el('input', '', 'developer-count')
  count.type = 'number'
  count.min = '1'
  count.value = '10'
  count.setAttribute('aria-label', 'How many')

  const places = el('select', '', 'developer-select')
  places.setAttribute('aria-label', 'Place')
  for (const place of destinations) {
    const option = el('option', place.name)
    option.value = place.id
    places.append(option)
  }

  const hour = 3600
  section.append(
    el('h3', 'Developer'),
    line('Flight', fly, el('span', 'O in play', 'developer-hint')),
    line(
      'Silver',
      button('+100', () => giveSilver(host.game, 100)),
      button('+1,000', () => giveSilver(host.game, 1000)),
      button('+10,000', () => giveSilver(host.game, 10000)),
    ),
    line('Give', items, count, button('Give', () => giveItem(host.game, items.value, Math.floor(Number(count.value))))),
    line(
      'Time',
      button('+1 hour', () => skipTime(host.game, hour)),
      button('+6 hours', () => skipTime(host.game, 6 * hour)),
      button('+1 day', () => skipTime(host.game, SECONDS_PER_DAY)),
      button('+1 season', () => skipTime(host.game, 30 * SECONDS_PER_DAY)),
    ),
    line(
      'Travel',
      places,
      button('Go', () => host.travel(destinations.find((d) => d.id === places.value)!)),
    ),
    line(
      'Standing',
      button('Befriend all', () => befriendAll(host.game)),
      button('Own everything', () => ownEverything(host.game)),
      button('Longhouse', () => finishLonghouse(host.game)),
      button('Hersir', () => makeHersir(host.game)),
    ),
    status,
  )
  return section
}
