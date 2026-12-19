// A feast in the longhouse. When the player brings Hallvard what the hall
// needs (requests.ts), the evening of that day becomes a feast. Walking into
// the hall during it, Hallvard honours the player before everyone: a little
// friendship with each resident, once per feast. The residents already gather
// in the hall every evening (village.ts); the feast changes what it means.
// Numbers are PROPOSED.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { hall } from '../world/hall-layout.ts'
import { eveningHours, residents } from '../world/roster.ts'

export const feastId = 'ravnhavn:hall/feast'
const honouredId = 'ravnhavn:hall/feast-honoured'
/** Friendship with every resident when honoured at the feast. */
export const toast = 3

const dayOf = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
const hourOf = (game: GameState) => (game.clock.state.seconds % SECONDS_PER_DAY) / 3600

/** Holds a feast this evening (called when Hallvard's hall request is met). */
export function callFeast(game: GameState) {
  game.deltas.set(feastId, dayOf(game))
}

/** A feast is set for this evening (before or during it). */
export function feastToday(game: GameState) {
  return game.deltas.get(feastId) === dayOf(game) && hourOf(game) < eveningHours.to
}

const inHall = (x: number, z: number) =>
  Math.abs(x - hall.x) < hall.w / 2 - 0.3 && Math.abs(z - hall.z) < hall.d / 2 - 0.3

/**
 * Call while the player walks about. Inside the hall during the feast, the
 * first time, returns Hallvard's toast and raises friendship with everyone.
 */
export function joinFeast(game: GameState, at: { x: number; z: number }) {
  if (!inHall(at.x, at.z) || !feastToday(game) || hourOf(game) < eveningHours.from) return
  const today = dayOf(game)
  if (game.deltas.get(honouredId) === today) return
  game.deltas.set(honouredId, today)
  for (const r of residents) game.standing.apply(r.id, { kind: 'friendship', delta: toast })
  return 'Hallvard raises his horn: “To the one who filled our table!” Ravnhavn drinks to you.'
}

/** For the journal: what the feast asks of the player, if anything. */
export function feastNote(game: GameState) {
  if (!feastToday(game) || game.deltas.get(honouredId) === dayOf(game)) return
  return 'Hallvard · A feast in the longhouse this evening, from 18:00. Be there.'
}
