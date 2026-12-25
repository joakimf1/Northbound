import { spoil } from '../economy/curing.ts'
import { settleEstate } from '../economy/estate.ts'
import { spread } from '../npc/rumours.ts'
import { noticeRank } from '../npc/rank-talk.ts'
import { thingCall } from '../npc/thing.ts'
import { fairCall } from '../npc/fair.ts'
import { voyageHome } from '../economy/voyage.ts'
import type { GameState } from '../save/session.ts'

/** How often rumours travel, fresh cod is checked and the estate settled, in seconds of play. */
export const beat = 2

export interface PlayHooks {
  /** Seconds of play for the autosave schedule (Saver.tick). */
  tick(seconds: number): void
  say(text: string): void
  /** The bag changed: redraw it and the gear. */
  refresh(): void
  /** In another land, where no word of home arrives (src/westreach/). */
  away?: boolean
}

/**
 * One fixed step of play, run only while no panel is open: play time, the
 * autosave schedule, and every two seconds a new rank told, rumours spreading, fresh cod
 * spoiling and the estate's days settled (src/npc/rumours.ts,
 * src/economy/curing.ts, src/economy/estate.ts).
 */
export function playTick(game: GameState, step: number, hooks: PlayHooks) {
  game.playSeconds += step
  hooks.tick(step)
  if (Math.floor(game.playSeconds / beat) === Math.floor((game.playSeconds - step) / beat)) return
  // A new rank is told before the beat's rumours travel (src/npc/rank-talk.ts).
  noticeRank(game)
  spread(game)
  // One caption a beat: a second line would replace the first before it is read.
  const said: string[] = []
  const spoiled = spoil(game)
  if (spoiled) {
    said.push(spoiled)
    hooks.refresh()
  }
  // The estate and a ship of one's own settle their days on the traveller's
  // return, and tell of them then.
  if (!hooks.away) {
    said.push(...settleEstate(game))
    const thing = thingCall(game)
    if (thing) said.push(thing)
    const fair = fairCall(game)
    if (fair) said.push(fair)
    const home = voyageHome(game)
    if (home) {
      said.push(home)
      hooks.refresh()
    }
  }
  if (said.length) hooks.say(said.join(' · '))
}
