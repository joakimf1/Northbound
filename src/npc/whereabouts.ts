// "Where can I find…?" (night list item 3): who in Ravnhavn the player knows
// of, and the topic that tells them about the rest. Any resident can be asked
// "Who else should I know here?" and names two people the player has neither
// met nor heard of, with their trade and where to find them. Those people
// then appear on the local map and in the journal as "not met yet"; talking
// to them makes them met. Pure apart from the GameState it is given.
import type { GameState } from '../save/session.ts'
import { residents } from '../world/roster.ts'
import { metFlag } from './dialogue.ts'
import { haunts } from './first-day.ts'

export const whoElse = 'who-else'
export const heardFlag = (id: string) => 'heard:' + id

/**
 * How a resident speaks of each neighbour, in the order they come to mind:
 * the people a newcomer needs first. Working text, not approved lore.
 */
export const introductions: readonly (readonly [id: string, line: string])[] = [
  [
    'ravnhavn:npc/chieftain',
    'Hallvard is the chieftain: Ravnhavn answers to him. By day he sits at the gathering place up from the pier, in the evening in the longhouse.',
  ],
  [
    'ravnhavn:npc/merchant',
    'Asmund keeps the stall at the market. He buys fish and grain and sells most of what a household needs.',
  ],
  [
    'ravnhavn:npc/fisherman',
    'Ottar fishes from the pier. Ask him nicely and he lends a line and his skiff.',
  ],
  [
    'ravnhavn:npc/farmer-woman',
    'Sigrid farms the fields inland and carries her barley down to market. There is often work there.',
  ],
  [
    'ravnhavn:npc/smith',
    'Torstein works the forge, a short walk from the gathering place. If it is iron, he made it or he can mend it.',
  ],
  [
    'ravnhavn:npc/hunter',
    'Ketil hunts the wood and keeps the archery range beyond the longhouse.',
  ],
  ['ravnhavn:npc/shipwright', 'Eirik builds boats in the yard beside the pier.'],
  [
    'ravnhavn:npc/wise-woman',
    'Ragnhild sits on the bench at the gathering place. She knows the old stories, and most of the new ones.',
  ],
  [
    'ravnhavn:npc/labourer',
    'Gunnar does the carrying. You will pass him on his rounds between the pier and the gathering place.',
  ],
  ['ravnhavn:npc/guard', 'Ulf keeps watch on the path between the shore and the meadow.'],
]

const met = (game: GameState, id: string) => game.standing.has(metFlag(id))
const heard = (game: GameState, id: string) => game.standing.has(heardFlag(id))
const unknown = (game: GameState, speaker: string) =>
  introductions.filter(([id]) => id !== speaker && !met(game, id) && !heard(game, id))

/** How many people a resident names at a time. */
export const namedAtOnce = 2

/** The reply to "Who else should I know here?": names people and marks them heard of. */
export function whoElseReply(game: GameState, speaker: string, topic: string) {
  if (topic !== whoElse) return
  const left = unknown(game, speaker)
  if (!left.length) return 'You know everyone here already. Ravnhavn is not a large place.'
  const told = left.slice(0, namedAtOnce)
  for (const [id] of told) game.standing.apply(speaker, { kind: 'flag', id: heardFlag(id) })
  const more = left.length > told.length ? ' Ask again, or ask anyone. There are others worth knowing.' : ''
  return told.map(([, line]) => line).join(' ') + more
}

/** The topic is offered while someone is left to tell of. */
export const offersWhoElse = (game: GameState, speaker: string, topic: string) =>
  topic !== whoElse || unknown(game, speaker).length > 0

export interface Known {
  id: string
  name: string
  role: string
  /** Where they are usually found. */
  where: string
  /** Spoken to, or only heard of. */
  met: boolean
}

/** Everyone the player has met or heard of, in roster order. */
export const known = (game: GameState): Known[] =>
  residents
    .filter((r) => met(game, r.id) || heard(game, r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      where: haunts[r.id] ?? 'about the village',
      met: met(game, r.id),
    }))

/** Someone is still to be heard of: the journal suggests asking. */
export const strangersLeft = (game: GameState) => unknown(game, '').length > 0
