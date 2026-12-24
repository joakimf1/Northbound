// "The new boat": the first authored story quest (M7). Eirik has finished
// Ottar's new rowing boat, and in the night someone cut her loose. Ulf saw a
// charcoal burner come down from Ironwood; Ottar saw a boat pulled toward East
// Landing at first light; Torstein can put a name to the burner. The harbour
// reeve at East Landing bought the boat and wants his ten silver back, unless
// the player can name the thief. Rewards are PROPOSED balance.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { silver } from './market-job.ts'
import { knows, questBook, type QuestDefinition } from './quests.ts'
import { elkQuest } from './elk-hunt.ts'
import { villageQuests } from './village-quests.ts'
import { tell } from './rumours.ts'
import { sunstone } from '../westreach/sunstone.ts'

const eirik = 'ravnhavn:npc/shipwright'
const ottar = 'ravnhavn:npc/fisherman'
const ulf = 'ravnhavn:npc/guard'
const torstein = 'ravnhavn:npc/smith'
/** K at the end of the East Landing pier, where the harbour trades. */
export const reeve = 'eastlanding:harbour/reeve'
export const ransom = 10
export const reward = 15
const owed = (game: GameState) => reward + (knows(game, missingBoat, 'paid') ? ransom : 0)

export const missingBoat: QuestDefinition = {
  id: 'ravnhavn:quest/missing-boat',
  state: 'ravnhavn:quest/missing-boat-stage',
  title: 'The new boat',
  ends: ['done'],
  notes: {
    search: (game) =>
      'Someone cut Ottar’s new boat loose from Eirik’s slip. Ask around: Ulf keeps the night watch, Ottar is out at first light.' +
      (knows(game, missingBoat, 'burner') && !knows(game, missingBoat, 'name')
        ? ' Ulf saw a charcoal burner from Ironwood.'
        : ''),
    cross: 'Ottar saw the boat rowed toward East Landing. Ask at the harbour there (K at the end of its pier).',
    found: (game) =>
      knows(game, missingBoat, 'name')
        ? 'The reeve at East Landing has the boat. You can name the thief: Bjarne, a charcoal burner.'
        : `The reeve at East Landing wants ${ransom} silver for the boat, unless you can name the thief.`,
    returning: 'The boat comes back on the ferry. Tell Eirik.',
    done: '',
  },
  steps: [
    {
      at: eirik,
      topic: 'lost-boat',
      from: ['none'],
      // Not on the first day, which has enough to learn.
      when: (game) => game.clock.state.seconds >= SECONDS_PER_DAY,
      say: 'Ottar’s new boat. Finished, tarred, tied at the slip last night, and gone this morning. The rope was cut, not chafed. Ask on the pier, will you? Someone saw something.',
      to: 'search',
    },
    {
      at: ulf,
      topic: 'boat-night',
      from: ['search', 'cross'],
      lacks: ['burner'],
      say: 'A man came down the Ironwood path after dark, no lantern, charcoal black to the elbows. I took him for one of Torstein’s burners and let him by. That was my mistake, then.',
      learns: ['burner'],
    },
    {
      at: ottar,
      topic: 'boat-dawn',
      from: ['search'],
      say: 'My new boat? Gone? Then that was her. At first light a faering pulled hard for East Landing, one man rowing badly. I thought Eirik was trying her out.',
      learns: ['east'],
      to: 'cross',
    },
    {
      at: torstein,
      topic: 'burner',
      from: ['search', 'cross', 'found'],
      needs: ['burner'],
      lacks: ['name'],
      say: 'Black to the elbows and down from Ironwood? Bjarne. He burns for me in spring and owes half the valley. If he took a boat, he took it to sell.',
      learns: ['name'],
    },
    {
      at: reeve,
      from: ['cross'],
      prompt: 'K · Ask about Eirik’s boat',
      say: `The harbour reeve shows you a new faering drawn up on the shingle, Eirik’s mark cut in her stem. “A charcoal burner sold her to me this morning. Pay me my ${ransom} silver and she is yours, or she stays.”`,
      to: 'found',
    },
    {
      at: reeve,
      from: ['found'],
      needs: ['name'],
      prompt: 'K · Name the thief to the reeve',
      say: '“Bjarne? That one.” The reeve spits. “I want no trouble with Hallvard over a stolen boat. She goes back on the ferry, and Bjarne will hear from me.”',
      to: 'returning',
    },
    {
      at: reeve,
      from: ['found'],
      lacks: ['name'],
      prompt: `K · Buy back the boat (${ransom} silver)`,
      refuse: (game) =>
        game.bag.inventory.count(silver) < ransom ? `The reeve wants ${ransom} silver for her.` : undefined,
      run: (game) => void game.bag.inventory.take(silver, ransom),
      say: `You count out ${ransom} silver. “She goes back to Ravnhavn on the ferry,” says the reeve.`,
      learns: ['paid'],
      to: 'returning',
    },
    {
      at: eirik,
      topic: 'boat-back',
      from: ['returning'],
      refuse: (game) => {
        const count = owed(game)
        return game.bag.inventory.room({ item: silver, count }) >= count ? undefined : 'Make room for silver first.'
      },
      run: (game) => {
        game.bag.inventory.addAll({ item: silver, count: owed(game) })
        game.standing.apply(eirik, { kind: 'friendship', delta: 12 })
        game.standing.apply(ottar, { kind: 'friendship', delta: 6 })
        tell(game, 'boat', eirik)
      },
      say: (game) =>
        knows(game, missingBoat, 'paid')
          ? `You paid ${ransom} silver for a boat that was already ours? Here it is back, and ${reward} for your trouble. Ottar will hear who to thank.`
          : `Back, and it cost you nothing but a name? Here are ${reward} silver. Ottar will hear who to thank.`,
      to: 'done',
    },
  ],
}

/**
 * Every authored quest: the village quests (src/npc/village-quests.ts), the
 * new boat and Ketil's elk (src/npc/elk-hunt.ts). Order only matters at a
 * place: at the East Landing reeve, Asmund's one-step tally comes before the
 * new boat, whose buy-back can wait on silver or a name.
 */
export const quests = questBook([...villageQuests, missingBoat, elkQuest, sunstone])
