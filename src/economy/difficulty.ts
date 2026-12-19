// The economy preset (GAME_DESIGN.md difficulty: "economy challenges"). Kept
// with the game in the world deltas, chosen in the pause menu. Easy widens
// the player's margins and pays more for requests; hard narrows margins and
// pays less and lets fresh fish spoil sooner (easy: never). Nothing adds
// survival chores. Values are PROPOSED.
import type { GameState } from '../save/session.ts'

export const LEVELS = ['easy', 'normal', 'hard'] as const
export type EconomyLevel = (typeof LEVELS)[number]
const levelId = 'ravnhavn:settings/economy'

export const levelNames: Record<EconomyLevel, string> = {
  easy: 'Easy',
  normal: 'Normal',
  hard: 'Hard',
}

interface Effects {
  pays: number
  asks: number
  reward: number
  lateness: number
  /** Game days fresh cod keeps (src/economy/curing.ts); none on easy. */
  spoilDays?: number
}
const effects: Record<EconomyLevel, Effects> = {
  easy: { pays: 0.05, asks: -0.05, reward: 1.25, lateness: 0 },
  normal: { pays: 0, asks: 0, reward: 1, lateness: 1, spoilDays: 3 },
  hard: { pays: -0.08, asks: 0.1, reward: 0.8, lateness: 1.5, spoilDays: 2 },
}

export function economyLevel(game: GameState): EconomyLevel {
  const saved = game.deltas.get(levelId)
  return LEVELS.includes(saved as EconomyLevel) ? (saved as EconomyLevel) : 'normal'
}

export function setEconomyLevel(game: GameState, level: EconomyLevel) {
  if (level === 'normal') game.deltas.revert(levelId)
  else game.deltas.set(levelId, level)
}

/** Moves to the next preset and returns it. */
export function cycleEconomyLevel(game: GameState) {
  const next = LEVELS[(LEVELS.indexOf(economyLevel(game)) + 1) % LEVELS.length]!
  setEconomyLevel(game, next)
  return next
}

export const levelEffects = (game: GameState) => effects[economyLevel(game)]
