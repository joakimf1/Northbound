// Where the player stands in Ravnhavn (docs/LONG_TERM.md): traveller, cottar
// on the hall's land, freeholder of their own, and hersir sworn to Hallvard.
// Only the oath is stored (a standing flag); the rest is read from the
// smallholding and the freehold. Requirements are PROPOSED.
import type { GameState } from '../save/session.ts'
import { friendAt } from '../npc/standing.ts'
import { hasHolding } from '../world/holding-state.ts'
import { feasts, hallBuilt, hersirFlag, isFreeholder, isHersir } from './longhouse.ts'

const hallvard = 'ravnhavn:npc/chieftain'

export type Rank = 'traveller' | 'cottar' | 'freeholder' | 'hersir'
export const rankNames: Record<Rank, string> = {
  traveller: 'Traveller',
  cottar: 'Cottar on the hall’s land',
  freeholder: 'Freeholder',
  hersir: 'Hersir of Ravnhavn',
}

export function rank(game: GameState): Rank {
  if (isHersir(game)) return 'hersir'
  if (isFreeholder(game)) return 'freeholder'
  return hasHolding(game) ? 'cottar' : 'traveller'
}

/** What still stands between a freeholder and the oath; empty when they may swear. */
export function oathWants(game: GameState) {
  const wants: string[] = []
  if (!isFreeholder(game)) wants.push('the freehold of your land')
  if (!hallBuilt(game)) wants.push('a longhouse of your own')
  if (!feasts(game).yule) wants.push('a Yule feast held in it')
  if (game.standing.friendshipWith(hallvard) < friendAt) wants.push('Hallvard’s friendship')
  return wants
}

export function swear(game: GameState) {
  if (isHersir(game)) return 'You have sworn already. I do not forget.'
  const wants = oathWants(game)
  if (wants.length) return `Not yet. A hersir needs ${wants.join(', ')}.`
  game.standing.apply(hallvard, { kind: 'flag', id: hersirFlag })
  game.standing.apply(hallvard, { kind: 'friendship', delta: 5 })
  return 'Then kneel, and put your hands between mine. Hold your land of no one, stand with this hall when it calls, and Ravnhavn will call you hersir.'
}

// Dialogue with Hallvard.
export function offersOath(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard || topic !== 'hersir') return true
  return isFreeholder(game) && hallBuilt(game) && !isHersir(game)
}
export function oathReply(game: GameState, speaker: string, topic: string) {
  return speaker === hallvard && topic === 'hersir' ? swear(game) : undefined
}
