import { trialAction, trialNotes, worn, trials } from './trials.ts'
import type { GameState } from '../save/session.ts'
import {
  below,
  bed,
  den,
  distance,
  doors,
  grove,
  guard,
  hoard,
  shrines,
  yards,
  type Ground,
  type Point,
} from './layout.ts'

const prefix = 'ravnhavn:hollows/'
const fish = 'northbound:dried-fish'
const silver = 'northbound:silver-penny'
export const remembered = (game: GameState, mark: string) => game.deltas.get(prefix + mark) === true
export const remember = (game: GameState, mark: string) => game.deltas.set(prefix + mark, true)
export const spirits = [
  {
    id: 'huldra',
    name: 'Huldra',
    at: grove,
    under: false,
    hour: 5,
    sign: 'At dawn (05–07), walk east of the split stone. Sheathe your weapon and wait for the lights.',
  },
  {
    id: 'troll',
    name: 'The stone troll',
    at: den,
    under: true,
    hour: 19,
    sign: 'At dusk (19–21), find the troll south of the pool. Draw steel to challenge him or speak unarmed.',
  },
  {
    id: 'draug',
    name: 'The drowned draug',
    at: guard,
    under: true,
    hour: 0,
    sign: 'Listen by the west wall at midnight (00–02).',
  },
] as const
export type Spirit = (typeof spirits)[number]

// A three-day cycle. Leaving a gift guarantees an audience through the next
// window, even on an off-day. Each encounter resolves once in this save.
function ringCalls(game: GameState, s: Spirit) {
  return s.id === 'huldra' ? worn(game, trials[0].item) : s.id === 'draug' && worn(game, trials[1].item)
}
export function manifests(game: GameState, s: Spirit) {
  const { dayNumber, hour } = game.clock.date
  if (hour < s.hour || hour >= s.hour + 2) return false
  if (remembered(game, s.id)) return ringCalls(game, s)
  const called = game.deltas.get(prefix + 'gift/' + s.id)
  return dayNumber % 3 === 0 || called === dayNumber || ringCalls(game, s)
}

function accept(game: GameState, s: Spirit) {
  if (remembered(game, s.id))
    return s.id === 'huldra'
      ? '“The stones by the south wall remember winter. Blood, frost, then light.”'
      : '“The northern stones saw ice before the first light and the torn sail.”'
  const story = {
    troll: '“The silver sank with the raiders.” He leaves two iron bars.',
    draug: 'You name the dead. The draug lays down his watch and leaves 18 silver.',
    huldra: '“No fox dug that hole.” She gives you wool and points west to Fox Howe.',
  }
  const item = { troll: 'northbound:iron-bar', draug: silver, huldra: 'northbound:wool' }[s.id]
  if (!game.bag.inventory.addAll({ item, count: s.id === 'draug' ? 18 : 2 }))
    return 'Make room in your pack first.'
  remember(game, s.id)
  return story[s.id]
}

function atStone(game: GameState, s: Spirit, name: string, use: boolean) {
  const { dayNumber, hour } = game.clock.date
  const day = dayNumber + Number(hour >= s.hour + 2)
  const key = prefix + 'gift/' + s.id
  const free = ringCalls(game, s) || day % 3 === 0 || remembered(game, s.id) || game.deltas.get(key) === day
  if (!use) return 'N · ' + (free ? 'Read ' : 'Offer 1 dried fish · ') + name
  if (remembered(game, s.id)) return 'The carving has gone pale. The oath is kept.'
  remember(game, 'sign/' + s.id)
  if (!free) {
    if (!game.bag.inventory.take(fish, 1))
      return 'Bring one dried fish or wait for day ' + (day + 4 - (day % 3)) + '. ' + s.sign
    game.deltas.set(key, day)
    return 'Offering accepted. ' + s.sign
  }
  return s.sign
}

export type Passage = (to: Point, yaw: number) => void
export function mystery(game: GameState, p: Point, ground: Ground, travel: Passage, use = false) {
  const inside = below(p)
  if (!inside && (p.x < 59 || p.x > 123 || p.z < 10 || p.z > 52)) return
  const action = (label: string, run: () => string) => (use ? run() : 'N · ' + label)
  for (const s of spirits)
    if (inside === s.under && distance(s.at, p) < 2.85 && manifests(game, s))
      return action('Hear ' + s.name, () => accept(game, s))

  for (const door of doors) {
    const { name, mouth, foot } = door
    if (inside && distance(p, foot) < 2.35)
      return action('Climb out at ' + name, () => {
        remember(game, door.id)
        const z = mouth.z - 1.65
        travel({ x: mouth.x, z, y: ground(mouth.x, z) }, 0)
        return name + ' · Back in the open air.'
      })
    if (!inside && distance(p, mouth) < 2.45) {
      const mark = door.id
      if (!remembered(game, mark))
        return action('Lift the root-bound slab', () => {
          remember(game, mark)
          return name + ' · Cold air rises from a hidden shaft.'
        })
      return action('Descend into ' + name, () => {
        const z = foot.z + 2
        travel({ x: foot.x, z, y: bed(foot.x, z) }, 0)
        return 'The Drowned Halls · Follow the amber lamps to climb out.'
      })
    }
  }
  if (inside) {
    const trial = trialAction(game, p, use)
    if (trial) return trial
    if (distance(p, hoard) < 2.2 && !remembered(game, 'ring'))
      return action('Search the drowned boat', () => {
        if (!game.bag.inventory.addAll({ item: 'northbound:silver-ring', count: 1 }))
          return 'Make room for the silver ring.'
        remember(game, 'ring')
        return 'A silver ring. The same split mark as the burned doorposts.'
      })
    if (distance(p, guard) < 2.2) return atStone(game, spirits[2], 'the grave', use)
    return
  }
  for (const [i, yard] of yards.entries()) {
    if (distance(p, yard) < 2.85)
      return action('Examine ' + yard.name, () => {
        remember(game, 'raid/' + i)
        return i
          ? 'The arrows came from the water. A trail runs south to Whale Howe.'
          : 'Axes split the door from outside. A fox is carved beneath the soot.'
      })
  }
  for (const [i, stone] of shrines.entries())
    if (distance(p, stone) < 2.65) return atStone(game, spirits[i]!, stone.name, use)
}

export function hollowNotes(game: GameState) {
  const lines = trialNotes(game)
  if (remembered(game, 'raid/0'))
    lines.push('Ash Fold · Look under the roots on the north face of Fox Howe, northwest of the farm.')
  if (remembered(game, 'raid/1')) lines.push('Riven Farm · Whale Howe stands to the south, beyond the birches.')
  if (remembered(game, 'fox') || remembered(game, 'whale'))
    lines.push('Drowned Halls · Two ladders on the north wall. A wreck lies in the southeast.')
  if (remembered(game, 'stone-oath'))
    lines.push(
      remembered(game, 'oath-silver')
        ? 'Stone oath · Silver collected.'
        : 'Stone oath · Collect the silver south of the pool.',
    )
  else if (remembered(game, 'troll'))
    lines.push('Draw a blade before the stone troll at dusk and press N to challenge him.')
  for (const s of spirits) {
    if (remembered(game, s.id)) lines.push(s.name + ' · Oath kept.')
    else if (remembered(game, 'sign/' + s.id))
      lines.push(s.sign + ' Every third day from day 1, or leave a dried fish.')
  }
  return lines
}
