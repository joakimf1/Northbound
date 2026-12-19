import { spoil } from '../economy/curing.ts'
import { spread } from '../npc/rumours.ts'
import type { GameState } from '../save/session.ts'

/** How often rumours travel and fresh cod is checked, in seconds of play. */
export const beat = 2

export interface PlayHooks {
  /** Seconds of play for the autosave schedule (Saver.tick). */
  tick(seconds: number): void
  say(text: string): void
  /** The bag changed: redraw it and the gear. */
  refresh(): void
}

/**
 * One fixed step of play, run only while no panel is open: play time, the
 * autosave schedule, and every two seconds rumours spreading and fresh cod
 * spoiling (src/npc/rumours.ts, src/economy/curing.ts).
 */
export function playTick(game: GameState, step: number, hooks: PlayHooks) {
  game.playSeconds += step
  hooks.tick(step)
  if (Math.floor(game.playSeconds / beat) === Math.floor((game.playSeconds - step) / beat)) return
  spread(game)
  const spoiled = spoil(game)
  if (spoiled) {
    hooks.say(spoiled)
    hooks.refresh()
  }
}
