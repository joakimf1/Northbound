// Three short village quests (night list item 5), one each for Torstein,
// Asmund and Gunnar, so that more of Ravnhavn has something to ask of a
// newcomer. Each uses a system that already exists:
// - "Bog iron": Torstein is out of iron since raiders closed the high road;
//   bog ore from the Ironwood pit (the road jobs there) fires his forge again.
// - "Asmund's tally": the harbour reeve at East Landing owes Asmund ten
//   silver; take the ferry, collect at the reeve (K, as in the new-boat
//   quest) and bring the silver home. Keeping it is possible; Asmund waits.
// - "Gunnar's trade": Gunnar would be a boatwright; Eirik takes him on if his
//   keep is paid (silver) or the yard gets boards. A choice, as in the
//   new-boat quest.
// Written like missing-boat.ts and run by the same quest book. Rewards are
// PROPOSED balance. Text is working text, not approved lore.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { silver } from './market-job.ts'
import type { QuestDefinition } from './quests.ts'

export const torstein = 'ravnhavn:npc/smith'
export const asmund = 'ravnhavn:npc/merchant'
export const gunnar = 'ravnhavn:npc/labourer'
export const eirik = 'ravnhavn:npc/shipwright'
/** K at the end of the East Landing pier (the same place as in missing-boat.ts). */
const reeve = 'eastlanding:harbour/reeve'
const ore = 'northbound:iron-ore'
const board = 'northbound:pine-board'
const stew = 'northbound:barley-stew'

export const oreWanted = 4
export const oreReward = 15
export const debt = 10
export const tallyShare = 3
export const keep = 20
export const boardsWanted = 6

const count = (game: GameState, item: string) => game.bag.inventory.count(item)
const roomFor = (game: GameState, item: string, n: number) => game.bag.inventory.room({ item, count: n }) >= n
/** Not on the first day, which has enough to learn. */
const settled = (game: GameState) => game.clock.state.seconds >= SECONDS_PER_DAY

export const bogIron: QuestDefinition = {
  id: 'ravnhavn:quest/bog-iron',
  state: 'ravnhavn:quest/bog-iron-stage',
  title: 'Bog iron',
  ends: ['done'],
  notes: {
    ore: (game) =>
      `Torstein needs ${oreWanted} lumps of bog ore from the pit at Ironwood, up the high road (M, then the regional chart). You carry ${count(game, ore)}.`,
    done: '',
  },
  steps: [
    {
      at: torstein,
      topic: 'cold-forge',
      from: ['none'],
      when: settled,
      say: `Short of iron? I am out of it. The Ironwood carts stopped coming when raiders took to the high road, and Eirik wants nails by the barrel. Bring me ${oreWanted} lumps of bog ore from the pit at Ironwood and I will make the walk worth it. Mind the road.`,
      to: 'ore',
    },
    {
      at: torstein,
      topic: 'ore-bring',
      from: ['ore'],
      refuse: (game) =>
        count(game, ore) < oreWanted
          ? `${oreWanted} lumps, I said. You have ${count(game, ore)}. The pit is at Ironwood, up the high road.`
          : roomFor(game, silver, oreReward)
            ? undefined
            : 'Make room for silver first.',
      run: (game) => {
        game.bag.inventory.take(ore, oreWanted)
        game.bag.inventory.addAll({ item: silver, count: oreReward })
        game.standing.apply(torstein, { kind: 'friendship', delta: 12 })
        game.standing.apply(eirik, { kind: 'friendship', delta: 3 })
      },
      say: `Torstein weighs a lump in his palm and grunts. “Good ore. That is Eirik’s nails for a month.” He counts out ${oreReward} silver. “And if anyone asks who opened the high road, I will tell them.”`,
      to: 'done',
    },
  ],
}

export const asmundTally: QuestDefinition = {
  id: 'ravnhavn:quest/asmund-tally',
  state: 'ravnhavn:quest/asmund-tally-stage',
  title: 'Asmund’s tally',
  ends: ['done'],
  notes: {
    collect: 'The harbour reeve at East Landing owes Asmund ten silver for last autumn’s stockfish. Take the ferry (K on the ferry pier) and show the reeve Asmund’s tally (K at the end of the East Landing pier).',
    return: `You have the reeve’s ${debt} silver. Take it to Asmund at the market.`,
    done: '',
  },
  steps: [
    {
      at: asmund,
      topic: 'tally',
      from: ['none'],
      say: `Something is owed, since you ask. The harbour reeve at East Landing took twenty stockfish of mine last autumn and has paid me in promises ever since. I cannot leave the stall. Take him my tally stick on the ferry; he owes ${debt} silver. Bring it back and you will not find me ungrateful.`,
      to: 'collect',
    },
    {
      at: reeve,
      from: ['collect'],
      prompt: 'K · Show the reeve Asmund’s tally',
      refuse: (game) => (roomFor(game, silver, debt) ? undefined : 'Make room for silver first.'),
      run: (game) => void game.bag.inventory.addAll({ item: silver, count: debt }),
      say: `The reeve squints at the notches on Asmund’s tally, sighs and counts out ${debt} silver. “Tell him he drives a hard bargain for a man who sells stew.”`,
      to: 'return',
    },
    {
      at: asmund,
      topic: 'tally-back',
      from: ['return'],
      refuse: (game) =>
        count(game, silver) < debt
          ? `The reeve paid you ${debt}, and you have ${count(game, silver)}. I can count, friend.`
          : undefined,
      run: (game) => {
        game.bag.inventory.take(silver, debt)
        game.bag.inventory.addAll({ item: silver, count: tallyShare })
        game.bag.inventory.addAll({ item: stew, count: 2 })
        game.standing.apply(asmund, { kind: 'friendship', delta: 12 })
      },
      say: `Asmund counts the silver twice and slides ${tallyShare} back across the board, with two bowls of stew. “For the ferry, and for your honesty. There is less of it about than there should be.”`,
      to: 'done',
    },
  ],
}

export const gunnarTrade: QuestDefinition = {
  id: 'ravnhavn:quest/gunnar-trade',
  state: 'ravnhavn:quest/gunnar-trade-stage',
  title: 'Gunnar’s trade',
  ends: ['done'],
  notes: {
    ask: 'Gunnar would learn boatbuilding. Ask Eirik at the boatyard to take him on.',
    terms: `Eirik will take Gunnar on if his keep is paid: ${keep} silver, or ${boardsWanted} planed pine boards for the yard.`,
    tell: 'Eirik has taken Gunnar on. Tell Gunnar.',
    done: '',
  },
  steps: [
    {
      at: gunnar,
      topic: 'gunnar-dream',
      from: ['none'],
      when: settled,
      say: 'If I could choose? Boats. I have carried every board and nail into Eirik’s yard for ten years. I know how a strake sits better than he thinks. But Eirik will not take on a man my age. Would you speak to him for me?',
      to: 'ask',
    },
    {
      at: eirik,
      topic: 'gunnar-apprentice',
      from: ['ask'],
      say: `Gunnar? A strong back and a good eye, I grant you. But an apprentice eats, and half this fjord owes me for boats. Pay his keep for a season, ${keep} silver, or bring the yard ${boardsWanted} planed boards to cover his work, and I will take him.`,
      to: 'terms',
    },
    {
      at: eirik,
      topic: 'gunnar-keep',
      from: ['terms'],
      refuse: (game) => (count(game, silver) < keep ? `${keep} silver, I said. Come back when you have it.` : undefined),
      run: (game) => void game.bag.inventory.take(silver, keep),
      say: 'Eirik takes the silver and nods. “Then he starts tomorrow. Tell him, would you? I am no good at that sort of thing.”',
      to: 'tell',
    },
    {
      at: eirik,
      topic: 'gunnar-boards',
      from: ['terms'],
      refuse: (game) =>
        count(game, board) < boardsWanted
          ? `${boardsWanted} planed boards. You have ${count(game, board)}. A workbench, or the saw at Ironwood, will make them from pine.`
          : undefined,
      run: (game) => void game.bag.inventory.take(board, boardsWanted),
      say: 'Eirik runs his thumb along the boards. “Clean work. Then he starts tomorrow. Tell him, would you? I am no good at that sort of thing.”',
      to: 'tell',
    },
    {
      at: gunnar,
      topic: 'gunnar-news',
      from: ['tell'],
      run: (game) => {
        game.standing.apply(gunnar, { kind: 'friendship', delta: 20 })
        game.standing.apply(eirik, { kind: 'friendship', delta: 5 })
      },
      say: 'Gunnar stands very still, then laughs out loud. “Apprentice. At my age.” He grips your hand hard. “I will not forget this. Whatever you need carried, you only have to ask.”',
      to: 'done',
    },
  ],
}

export const villageQuests = [bogIron, asmundTally, gunnarTrade] as const
