// What the journal suggests about Westreach (npc/journal.ts): at home a word
// about the ship, and out there what the land itself has to offer.
import { stageOf } from '../npc/quests.ts'
import type { GameState } from '../save/session.ts'
import { chartKnown, daysAtSea, stayOf } from './passage.ts'
import { sunstone } from './sunstone.ts'

/** On the beach at Ravnhavn. */
export const shipIdea = (game: GameState) =>
  chartKnown(game)
    ? 'Boards, barley and iron sell dear in Westreach, and its homespun, eiderdown and ivory sell dear here. Hjalti on the beach sails when you are ready (N).'
    : `The broad ship at anchor off the pier sails to Westreach, a land of its own ${daysAtSea(game)} days out. Hjalti waits on the beach beside her boat (N).`

/** While the traveller is out there; otherwise undefined. */
export function landIdeas(game: GameState): string[] | undefined {
  if (!stayOf(game)) return
  return [
    ...(stageOf(game, sunstone) === 'none' ? ['Thorhalla, by the hall in Fossavik, wants a word with whoever has come over the sea.'] : []),
    'Follow the river up to the Foss, and the old gully east of it to the plain above. The ground steams up there.',
    'West of the fields lies the lava, east of the bridge the bird cliffs and a hill with a beacon on it.',
    'Thorhalla buys timber, boards, barley and iron, and sells homespun, eiderdown and ivory (K). Finn at the racks sells dried fish.',
    'Hjalti at the jetty sails you home when you ask him (N).',
  ]
}
