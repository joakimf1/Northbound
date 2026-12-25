// The passage to Westreach: what it costs, how long it takes, and what a save
// remembers of it. Pure apart from the game it is given.
//
// The traveller's own place in Westreach is kept beside the ordinary saved
// position, which stays on the beach at Ravnhavn: a save made abroad is still
// a whole save at home, and the ship is what carries one between the two.
// ALL NUMBERS ARE PROPOSED BALANCE.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { weatherAt } from '../simulation/weather.ts'
import { landing } from './fossavik.ts'
import { bounds } from './land.ts'

export const silver = 'northbound:silver-penny'
/** Where the traveller stands in Westreach; absent at home. */
export const stayId = 'westreach:player/stay'
/** The day they first came ashore there; from then on they have a chart of it. */
export const knownId = 'westreach:map/known'
/** Set by the errand of the sunstone (sunstone.ts): the Fulmar sails straight. */
export const straightId = 'westreach:ship/sunstone'

/** Silver, there and back. */
export const fare = 12
/** Days at sea each way, and with the stone that finds the sun. */
export const days = { gropes: 3, straight: 2 } as const
/** They come in with the morning. */
const landfall = 9.5

export interface Stay { x: number; y: number; z: number; yaw: number }

export const sailsStraight = (game: GameState) => game.deltas.get(straightId) === true
export const daysAtSea = (game: GameState) => (sailsStraight(game) ? days.straight : days.gropes)
export const chartKnown = (game: GameState) => typeof game.deltas.get(knownId) === 'number'

/** Where a save puts the traveller in Westreach, if it does. */
export function stayOf(game: GameState): Stay | undefined {
  const saved = game.deltas.get(stayId)
  if (!Array.isArray(saved) || saved.length !== 4 || !saved.every((v) => typeof v === 'number' && Number.isFinite(v))) return undefined
  const [x, y, z, yaw] = saved as [number, number, number, number]
  // Anything out of the land means the jetty.
  return x > bounds.x0 && x < bounds.x1 && z > bounds.z0 && z < bounds.z1 && y > -3 && y < 200 ? { x, y, z, yaw } : { ...landing }
}
export const keepStay = (game: GameState, { x, y, z, yaw }: Stay) => game.deltas.set(stayId, [x, y, z, yaw])

/** How the traveller pays: with silver, with their arms at an oar when the
 * purse is short, or not at all once the ship owes them. */
export function terms(game: GameState): 'free' | 'silver' | 'oar' {
  if (sailsStraight(game)) return 'free'
  return game.bag.inventory.count(silver) >= fare ? 'silver' : 'oar'
}
export function offer(game: GameState) {
  const how = { free: 'no fare', silver: `${fare} silver, there and back`, oar: 'work your passage' }[terms(game)]
  return `Sail to Westreach · ${daysAtSea(game)} days · ${how}`
}
/** Why she does not sail now. */
export const refusal = (game: GameState) =>
  weatherAt(game.clock.state.seconds).gale ? 'Hjalti will not put out in a gale. Come back when it has blown over.' : undefined

/** Lets the days at sea go by, to the morning she comes in. */
function sail(game: GameState) {
  const now = game.clock.state.seconds, day = Math.floor(now / SECONDS_PER_DAY)
  game.clock.skip((day + daysAtSea(game)) * SECONDS_PER_DAY + landfall * 3600 - now)
}
/** On the jetty in Fossavik; from the first time on with a chart of the land. */
export function goAshore(game: GameState) {
  keepStay(game, landing)
  if (!chartKnown(game)) game.deltas.set(knownId, game.clock.date.dayNumber)
}
/** Takes ship at Ravnhavn. Returns how it was paid. */
export function depart(game: GameState) {
  const paid = terms(game)
  if (paid === 'silver') game.bag.inventory.take(silver, fare)
  sail(game)
  goAshore(game)
  return paid
}
export function comeHome(game: GameState) {
  sail(game)
  game.deltas.revert(stayId)
}
