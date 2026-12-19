// Capture and ransom (night list item 9). A player who loses to the outlaw
// with too little on them to be worth robbing is worth more as a hostage: he
// keeps them bound in the woods overnight and sends word to the hall, and
// Hallvard pays to have them back. They come to at the foot of the village
// trail at first light, owing Hallvard the ransom, and the village hears of
// it. Repay him with the topic `ransom`. The outlaw keeps the ransom with
// the rest of what he took, so beating him later wins it back
// (src/combat/outlaw.ts). Defeat is still never death.
// State: the delta 'ravnhavn:player/ransom' = silver owed to Hallvard.
// Values are PROPOSED balance.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { economyLevel, type EconomyLevel } from '../economy/difficulty.ts'
import { tell } from '../npc/rumours.ts'

export const ransomId = 'ravnhavn:player/ransom'
export const hallvard = 'ravnhavn:npc/chieftain'
const silver = 'northbound:silver-penny'
/** What Hallvard pays the outlaw, by economy preset. */
export const ransoms: Record<EconomyLevel, number> = { easy: 10, normal: 20, hard: 30 }
/** Below this much worth taken, the outlaw takes the player instead. */
export const hostageBelow = 10
/** The hour they are let go, the morning after. */
export const releasedAt = 7
/** Hallvard's friendship lost when he pays, and won back when repaid. */
export const shame = 5

export function owed(game: GameState) {
  const v = game.deltas.get(ransomId)
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0
}

/**
 * The outlaw keeps the player overnight and Hallvard pays. Moves the clock to
 * the morning after, adds the debt and starts the rumour. Returns the ransom.
 */
export function heldForRansom(game: GameState) {
  const amount = ransoms[economyLevel(game)]
  const t = game.clock.state.seconds
  const morning = Math.floor((t - releasedAt * 3600) / SECONDS_PER_DAY + 1) * SECONDS_PER_DAY + releasedAt * 3600
  game.clock.state.seconds = Math.max(t, morning)
  game.deltas.set(ransomId, owed(game) + amount)
  game.standing.apply(hallvard, { kind: 'friendship', delta: -shame })
  tell(game, 'captured', hallvard)
  return amount
}

/** The line the player wakes to. */
export const releasedLine = (amount: number) =>
  `You come to at the foot of the village trail at first light, wrists raw. The outlaw kept you bound in the woods all night, until Hallvard paid him ${amount} silver to let you go. You owe Hallvard ${amount} silver.`

// Dialogue with Hallvard.
export const offersRansom = (game: GameState, speaker: string, topic: string) =>
  topic !== 'ransom' || (speaker === hallvard && owed(game) > 0)

export function ransomPrompt(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard || topic !== 'ransom') return undefined
  return `Repay the ${owed(game)} silver you paid for my ransom.`
}

export function ransomReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard || topic !== 'ransom') return undefined
  const debt = owed(game)
  if (!debt) return undefined
  if (game.bag.inventory.count(silver) < debt) return `Bring me ${debt} silver when you have it. I do not forget a debt, and nor should you.`
  game.bag.inventory.take(silver, debt)
  game.deltas.revert(ransomId)
  game.standing.apply(hallvard, { kind: 'friendship', delta: shame })
  return 'He weighs the silver and puts it away. “Paid, then. Next time, go up that lane in daylight, or go armed and better.”'
}

/** The journal's line while the debt stands. */
export function ransomNotes(game: GameState) {
  const debt = owed(game)
  return debt ? [`Hallvard · You owe him ${debt} silver: he paid the outlaw your ransom.`] : []
}
