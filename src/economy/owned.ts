// What the player has bought for keeps (src/economy/improvements.ts): a list
// of ids in the world deltas. Kept apart so the smallholding
// (src/world/holding-state.ts) can ask about its storehouse without importing
// the improvements, which ask about the smallholding.
import type { GameState } from '../save/session.ts'

export const ownedId = 'ravnhavn:player/improvements'

/** The owned ids as saved; anything that is not a list of strings reads as nothing owned. */
export function ownedIds(game: GameState): string[] {
  const saved = game.deltas.get(ownedId)
  return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : []
}

// Eirik cannot sell the finished storehouse while the player is raising it.
export const storeWork = 'ravnhavn:property/yard/storehouse'
