// The Developer section of Settings, in the pause menu (src/dev/tools.ts):
// flight, speed, immortality, silver, any item, time, travel, raiders to
// fight, friendship and property. Offered in a dev build or with ?dev in the
// address. Built with textContent only.
import {
  befriendAll,
  meetEveryone,
  beginElkHunt,
  destinations,
  finishLonghouse,
  giveItem,
  giveSilver,
  itemList,
  makeHersir,
  ownEverything,
  paces,
  skipTime,
  toMarketDay,
  toWinterIce,
  type Destination,
} from '../dev/tools.ts'
import { meetings, type Raider } from '../npc/raiders.ts'
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'

export interface DeveloperHost {
  game: GameState
  flying(): boolean
  setFlying(on: boolean): void
  /** Walking and flying speed, ×1 to ×10. */
  pace(): number
  setPace(n: number): void
  /** Hostile blows never wound. */
  immortal(): boolean
  setImmortal(on: boolean): void
  /** Closes the menu and puts the traveller there; a reason when it cannot. */
  travel(to: Destination): string | undefined
  /** Has these raiders wait at the camp on the salt road. */
  meetRaiders(band: readonly Raider[]): void
  /** The same for Westreach (src/westreach/), without the days at sea. */
  overseas(): string | undefined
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

  /** An On/Off button named `name`, kept in step with `get`. */
  const toggle = (name: string, get: () => boolean, set: (on: boolean) => void, on: string, off: string) => {
    const b = el('button', '')
    b.type = 'button'
    b.setAttribute('aria-label', name)
    const sync = () => {
      b.textContent = get() ? 'On' : 'Off'
      b.setAttribute('aria-pressed', String(get()))
    }
    b.addEventListener('click', () => {
      set(!get())
      sync()
      report(get() ? on : off)
    })
    sync()
    return b
  }
  const fly = toggle('Flight', () => host.flying(), (on) => host.setFlying(on), 'Flying. Space rises, C sinks, Shift is fast.', 'Back on your feet.')
  const immortal = toggle('Immortal', () => host.immortal(), (on) => host.setImmortal(on),
    'Immortal: wolves, the bear, the draug, raiders and the outlaw cannot wound you.', 'Mortal again.')

  const paceButtons = paces.map((n) => {
    const b = el('button', `×${n}`)
    b.type = 'button'
    b.setAttribute('aria-label', `Speed ×${n}`)
    b.addEventListener('click', () => {
      host.setPace(n)
      syncPace()
      report(n === 1 ? 'Ordinary speed.' : `Walking and flying ×${n}.`)
    })
    return b
  })
  const syncPace = () =>
    paceButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(paces[i] === host.pace())))
  syncPace()

  const list = (label: string, entries: readonly (readonly [value: string, name: string])[]) => {
    const select = el('select', '', 'developer-select')
    select.setAttribute('aria-label', label)
    for (const [value, name] of entries) {
      const option = el('option', name)
      option.value = value
      select.append(option)
    }
    return select
  }
  const items = list('Item', itemList().map((item) => [item.id, item.name]))
  const count = el('input', '', 'developer-count')
  count.type = 'number'
  count.min = '1'
  count.value = '10'
  count.setAttribute('aria-label', 'How many')

  const places = list('Place', destinations.map((place) => [place.id, place.name]))
  const raiders = list('Raiders', meetings.map(({ name }, i) => [String(i), name]))

  const hour = 3600
  section.append(
    el('h3', 'Developer'),
    line('Flight', fly, el('span', 'O in play', 'developer-hint')),
    line('Speed', ...paceButtons),
    line('Immortal', immortal),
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
      button('Market day', () => toMarketDay(host.game)),
      button('Winter ice', () => toWinterIce(host.game)),
    ),
    line(
      'Travel',
      places,
      button('Go', () => host.travel(destinations.find((d) => d.id === places.value)!)),
      button('Westreach', () => host.overseas()),
    ),
    line(
      'Raiders',
      raiders,
      button('Meet', () => {
        const refused = host.travel(destinations.find((d) => d.id === 'ambush')!)
        if (!refused) host.meetRaiders(meetings[Number(raiders.value)]!.band)
        return refused
      }),
    ),
    line(
      'Standing',
      button('Meet everyone', () => meetEveryone(host.game)),
      button('Befriend all', () => befriendAll(host.game)),
      button('Own everything', () => ownEverything(host.game)),
      button('Longhouse', () => finishLonghouse(host.game)),
      button('Hersir', () => makeHersir(host.game)),
      button('Elk hunt', () => beginElkHunt(host.game)),
    ),
    status,
  )
  return section
}
