// Market days in words (src/npc/fair-time.ts): the call in the morning, the
// journal's line, what Asmund says of it, and whose counter one stands at.
// State: the delta 'ravnhavn:fair/called' = the day last announced.
import { fairTraders } from '../economy/traders.ts'
import type { GameState } from '../save/session.ts'
import { dateOf, SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { counter, fromPitch, pitches } from '../world/fair-places.ts'
import type { Job } from '../world/road-jobs.ts'
import { fairDue, fairHours, fairOn, fairOpen, nextFair } from './fair-time.ts'

export const fairCalledId = 'ravnhavn:fair/called'
const until = `${fairHours.to}:00`

/** The line that announces the market, once as it opens (or is called off). */
export function fairCall(game: GameState): string | undefined {
  const now = game.clock.state.seconds, { hour, dayNumber } = dateOf(now)
  if (!fairDue(now) || hour < fairHours.from || hour >= fairHours.to) return undefined
  if (game.deltas.get(fairCalledId) === dayNumber) return undefined
  game.deltas.set(fairCalledId, dayNumber)
  return fairOn(now)
    ? `Market day. Traders from Vikstrand, Ironwood and the hills have set up along the trail until ${until}.`
    : 'It should be market day, but the gale has kept the traders away.'
}

const seasonOf = (seconds: number) => {
  const { season } = dateOf(seconds)
  return season[0]!.toUpperCase() + season.slice(1)
}

/** The journal's line on the day and the day before. */
export function fairIdea(game: GameState): string | undefined {
  const now = game.clock.state.seconds, opens = nextFair(now)
  const days = dateOf(opens).dayNumber - dateOf(now).dayNumber
  if (days === 1) return `Tomorrow is market day (${fairHours.from}:00 to ${until}). Strangers bring salt, iron and wool, and buy hides, leather, boards and dried fish.`
  if (days || !fairOn(now)) return undefined
  return fairOpen(now)
    ? `It is market day until ${until}. Four strangers trade along the trail above Asmund’s stall (N at their counters).`
    : `It is market day from ${fairHours.from}:00, along the trail above Asmund’s stall.`
}

/** Asmund, asked when the next market is. */
export function asmundOnFair(seconds: number): string {
  if (fairOpen(seconds)) return 'Today! Look behind you. Buy their salt if you must, and I shall pretend I did not see it.'
  if (fairDue(seconds) && !fairOn(seconds)) return 'It should have been today. Nobody hauls a stall through that wind.'
  const opens = nextFair(seconds), days = Math.floor(opens / SECONDS_PER_DAY) - Math.floor(seconds / SECONDS_PER_DAY)
  const when = days === 0 ? 'This morning' : days === 1 ? 'Tomorrow' : `Day ${dateOf(opens).dayOfSeason} of ${seasonOf(opens)}`
  return `${when}, if the wind allows. Three times a season they come: salt from Vikstrand, iron from Ironwood, wool from the hills, and a man who buys skins. They pay well for what we have too much of.`
}

const counters: readonly Job[] = pitches.map((p) => ({
  id: 'fair-' + p.id,
  ...fromPitch(p, 0, counter.z + 1.1),
  label: 'Trade with ' + p.id[0]!.toUpperCase() + p.id.slice(1),
  market: fairTraders[p.id],
  reply: '',
}))
/** The open counter one stands at. */
export function fairCounter(seconds: number, at: { x: number; z: number }): Job | undefined {
  if (!fairOpen(seconds)) return undefined
  return counters.find((c) => Math.hypot(at.x - c.x, at.z - c.z) < 1.5)
}
