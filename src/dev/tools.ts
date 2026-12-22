// Developer tools (the owner asked for "flyging, cash, osv."): shortcuts for
// trying the game without playing up to a point first. They only change the
// game state the way play would, through the same deltas, so a save made
// afterwards is an ordinary save. The Developer section of Settings
// (src/ui/developer.ts) is offered in a dev build (`npm run dev`) or with
// ?dev in the address; flight is in src/character/motor.ts. Nothing here is
// balance.
import { ownedId, improvements } from '../economy/improvements.ts'
import { feastId, feasts, hersirFlag, longhouseId, stages } from '../economy/longhouse.ts'
import { registry } from '../items/kit.ts'
import { residents } from '../world/roster.ts'
import { chief, claimReply, hasHolding } from '../world/holding-state.ts'
import { reviewViews } from '../boot/hash-starts.ts'
import type { GameState } from '../save/session.ts'
import { metFlag } from '../npc/dialogue.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { fairHours, fairOn, fairOpen, nextFair } from '../npc/fair-time.ts'
import { iceOn } from '../seafaring/ice.ts'

const silver = 'northbound:silver-penny'
const missingBoat = 'ravnhavn:quest/missing-boat'
const eirik = 'ravnhavn:npc/shipwright'

/** Walking (and flying) speed multipliers offered in the panel. */
export const paces = [1, 2, 3, 4, 5, 10] as const

/**
 * The defence the hostile fights see: immortality (a developer setting)
 * holds a guard up when the player has none, so blows glance off.
 */
export function defenceOf(guard: { up: boolean; parrying: boolean }, immortal: boolean) {
  return guard.parrying ? 'parry' : guard.up || immortal ? 'up' : 'none'
}

/** Whether the tools are offered: a dev build, a Codespace, or ?dev in the address. */
export function devEnabled(dev: boolean, search: string, host = '') {
  return dev || new URLSearchParams(search).has('dev') || host.endsWith('.app.github.dev')
}

const today = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)

/** Puts silver in the bag; what does not fit is left out and said so. */
export function giveSilver(game: GameState, count: number) {
  return giveItem(game, silver, count)
}

/** Puts `count` of an item in the bag, as far as it has room. */
export function giveItem(game: GameState, item: string, count: number) {
  if (!registry.has(item)) return `No such item: ${item}`
  if (!Number.isInteger(count) || count < 1) return 'Give at least one.'
  const name = registry.get(item).name
  const room = game.bag.inventory.room({ item, count })
  if (!room) return `No room in the bag for ${name}.`
  game.bag.inventory.addAll({ item, count: room })
  return room < count ? `${room} ${name} (no room for ${count - room} more).` : `${count} ${name}.`
}

/** Every item there is, by name, for the panel's list. */
export const itemList = () =>
  registry
    .all()
    .map((i) => ({ id: i.id, name: i.name }))
    .sort((a, b) => a.name.localeCompare(b.name))

/** Moves the clock forward; the estate, the market and the weather follow on the next beat. */
export function skipTime(game: GameState, seconds: number) {
  if (!(seconds > 0) || !Number.isFinite(seconds)) return 'Time only runs forward.'
  game.clock.skip(seconds)
  const hours = seconds / 3600
  return hours < 24 ? `${hours} hour${hours === 1 ? '' : 's'} later.` : `${hours / 24} day${hours === 24 ? '' : 's'} later.`
}

/** On to an hour after the next market opens (src/npc/fair-time.ts). */
export function toMarketDay(game: GameState) {
  const now = game.clock.state.seconds
  if (fairOpen(now)) return 'The market is open: four stalls along the trail.'
  let opens = nextFair(now)
  while (!fairOn(opens)) opens = nextFair(opens + (fairHours.to - fairHours.from) * 3600)
  game.clock.skip(opens + 3600 - now)
  return 'Market day in Ravnhavn: four stalls along the trail.'
}

/** On to the first morning on which the bight past the creek bears. */
export function toWinterIce(game: GameState) {
  const now = game.clock.state.seconds
  if (iceOn(now) === 'firm') return 'The ice past the creek bears already.'
  let morning = (Math.floor(now / SECONDS_PER_DAY) + 1) * SECONDS_PER_DAY + 10 * 3600
  while (iceOn(morning) !== 'firm') morning += SECONDS_PER_DAY
  game.clock.skip(morning - now)
  return 'Winter. The bight past the creek bears: look for Ottar’s sledge.'
}

/** Raises everyone in Ravnhavn to at least `level` friendship. */
export function befriendAll(game: GameState, level = 60) {
  for (const r of residents) {
    const now = game.standing.friendshipWith(r.id)
    if (now < level) game.standing.apply(r.id, { kind: 'friendship', delta: level - now })
  }
  return `Everyone in Ravnhavn is a friend (${level}).`
}

export { beginElkHunt } from '../npc/elk-hunt.ts'

/** Every resident spoken to, so all of them show on the map and in the journal. */
export function meetEveryone(game: GameState) {
  for (const r of residents) game.standing.apply(r.id, { kind: 'flag', id: metFlag(r.id) })
  return `You have met all ${residents.length} people of Ravnhavn.`
}

/** The smallholding, Ottar's boat found, and every improvement and piece of property. */
export function ownEverything(game: GameState) {
  if (!hasHolding(game)) claimReply(game, chief, 'take-smallholding')
  game.standing.apply(eirik, { kind: 'quest', id: missingBoat, state: 'done' })
  const all = improvements.filter((i) => !i.seasonal).map((i) => i.id)
  game.deltas.set(ownedId, all)
  return `The smallholding and all ${all.length} improvements are yours.`
}

/** Everything, and the longhouse standing from today. */
export function finishLonghouse(game: GameState) {
  ownEverything(game)
  game.deltas.set(longhouseId, [stages.length, today(game)])
  return 'Your longhouse stands.'
}

/** Everything, the longhouse, a Yule feast held, and the oath sworn. */
export function makeHersir(game: GameState) {
  finishLonghouse(game)
  const held = feasts(game)
  game.deltas.set(feastId, [held.last, Math.max(1, held.yule)])
  game.standing.apply(chief, { kind: 'flag', id: hersirFlag })
  return 'You are Hersir of Ravnhavn.'
}

export interface Destination {
  id: string
  name: string
  x: number
  z: number
  /** A fixed height; else the ground there. */
  y?: number
  yaw: number
  pitch: number
}

/** Places worth a jump, from the review views where there is one. */
const places: [string, string][] = [
  ['view-pier', 'Ravnhavn pier'],
  ['view-market', 'Market'],
  ['view-hall', 'The hall'],
  ['view-hall-inside', 'Inside the hall'],
  ['view-houses', 'Houses by the wood'],
  ['view-holding', 'Your smallholding'],
  ['view-pasture', 'Sheep pasture'],
  ['view-range', 'Archery range'],
  ['view-mound', 'Burial mound (draug at night)'],
  ['view-falls', 'The falls'],
  ['view-cascade', 'The cascade'],
  ['hunt', 'Hunt: the stag'],
  ['snare', 'Hunt: the snare'],
  ['wolves', 'Hunt: the wolves'],
  ['bear', 'Hunt: the bear'],
  ['ferry', 'Ferry pier'],
  ['sailboat', 'Sailboat mooring'],
  ['east-landing', 'East Landing'],
  ['caravan', 'Caravan road'],
  ['waypost', 'Waypost on the road'],
  ['ambush', 'Ambush pass on the high road'],
  ['vikstrand', 'Vikstrand'],
  ['ironwood', 'Ironwood'],
  ['iron-mine', 'Iron mine'],
]
export const destinations: Destination[] = [
  ...places.map(([id, name]) => ({ id, name, ...reviewViews[id]! })),
  { id: 'forge', name: 'The forge', x: -11.4, z: 25, yaw: 0, pitch: 0.15 },
  { id: 'uplands', name: 'Uplands forest', x: 0, z: 260, yaw: 0, pitch: 0.12 },
]
