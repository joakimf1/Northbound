// "Ketil's elk" (night list item 4): the hunter's elk hunt, offered since the
// first village test and now real. Asking Ketil about the tracks and offering
// to help sets the standing quest to 'offered' (conversations.ts). Once the
// player can shoot (archery experience, from his mark or the deer), Ketil
// sends them after a bull elk that feeds west of the inland trail between the
// wolves' ground and the boar. The elk exists only while the hunt is on
// (src/world/hunt.ts asks `elkAbroad`): wary, three arrows, and five portions
// of venison and a hide when dressed. Dressing it marks the clue 'taken';
// telling Ketil ends the quest. Rewards and thresholds are PROPOSED balance.
import type { GameState } from '../save/session.ts'
import { experience, practice } from '../simulation/skills.ts'
import { elkHunt } from './conversations.ts'
import { silver } from './market-job.ts'
import { clue, knows, stageOf, type QuestDefinition } from './quests.ts'

export const ketil = 'ravnhavn:npc/hunter'
/** Where the bull feeds (and the compass points while the hunt is on). */
export const elkGround = { x: -19, z: 127 } as const
/** Archery experience Ketil wants to see first: a few rounds at his mark, or two deer. */
export const readyAt = 6
export const elkReward = 12

export const elkQuest: QuestDefinition = {
  id: elkHunt,
  state: 'ravnhavn:quest/elk-hunt-stage',
  title: 'Ketil’s elk',
  ends: ['done'],
  notes: {
    tracking: (game) =>
      knows(game, elkQuest, 'taken')
        ? 'The bull elk is down and dressed. Tell Ketil.'
        : 'A bull elk feeds west of the inland trail, above the fox and below the boar. Walk quietly (C) once you find his prints; it takes three arrows. Dress him (N) and tell Ketil.',
    done: '',
  },
  steps: [
    {
      at: ketil,
      topic: 'elk',
      from: ['none'],
      when: (game) => game.standing.quest(elkHunt) === 'offered',
      refuse: (game) =>
        experience(game).archery < readyAt
          ? 'Not yet. Put more arrows into my straw beyond the hall, or take a deer west of the trail. I want to see you hit what you aim at.'
          : undefined,
      say: 'Good. He has been feeding west of the inland trail, past the fox, short of where the boar root. Look for prints the size of your hand. Walk quietly once you find them: he hears farther than any deer and runs sooner. One arrow only angers him; it takes three. Dress him where he falls and come and tell me.',
      to: 'tracking',
    },
    {
      at: ketil,
      topic: 'elk-where',
      from: ['tracking'],
      lacks: ['taken'],
      say: 'Up the inland trail past the smallholding, then west of it, above the fox and below the boar. Keep clear of the wolves to the north. Quietly.',
    },
    {
      at: ketil,
      topic: 'elk-down',
      from: ['tracking'],
      needs: ['taken'],
      refuse: (game) =>
        game.bag.inventory.room({ item: silver, count: elkReward }) >= elkReward ? undefined : 'Make room for silver first.',
      run: (game) => {
        game.bag.inventory.addAll({ item: silver, count: elkReward })
        game.standing.apply(ketil, { kind: 'friendship', delta: 15 })
        practice(game, 'archery', 4)
      },
      say: `Ketil grins and grips your arm. “Three arrows and a clean dressing. Then you are a hunter, whatever your boots say. Keep the meat. I want the antlers over my door, and here are ${elkReward} silver for them.”`,
      to: 'done',
    },
  ],
}

/** Starts the hunt at once (the #elk test start and the developer tools). */
export function beginElkHunt(game: GameState) {
  game.deltas.set(elkQuest.state, 'tracking')
  game.standing.apply(ketil, { kind: 'quest', id: elkHunt, state: 'active' })
  return 'Ketil’s elk feeds west of the inland trail.'
}

/** The bull is in the woods: the hunt is on and he is not yet dressed. */
export const elkAbroad = (game: GameState) =>
  stageOf(game, elkQuest) === 'tracking' && !knows(game, elkQuest, 'taken')

/** The elk has been dressed: Ketil can be told. */
export const takeElk = (game: GameState) =>
  game.standing.apply(ketil, { kind: 'flag', id: clue(elkQuest, 'taken') })
