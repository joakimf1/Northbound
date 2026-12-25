// "The stone that finds the sun": the errand of Westreach. Thorhalla's ships
// lose themselves in the fog; old Cael knows of a clear stone that shows where
// the sun stands behind the cloud, and where it grows. Whoever brings it gives
// the Fulmar a straight course (passage.ts). Run by the same quest book as
// the errands of Ravnhavn (npc/missing-boat.ts). Names and lines are working
// text, and the reward is PROPOSED balance.
import type { GameState } from '../save/session.ts'
import type { QuestDefinition } from '../npc/quests.ts'
import { fare, silver, straightId } from './passage.ts'

export const thorhalla = 'westreach:npc/thorhalla'
export const cael = 'westreach:npc/cael'
export const seam = 'westreach:place/seam'
export const beaconHill = 'westreach:place/beacon'
export const stone = 'northbound:sunstone'
export const reward = 25

const has = (game: GameState) => game.bag.inventory.count(stone) > 0

export const sunstone: QuestDefinition = {
  id: 'westreach:quest/sunstone',
  state: 'westreach:quest/sunstone-stage',
  title: 'The stone that finds the sun',
  ends: ['done'],
  notes: {
    hermit: 'Thorhalla’s ships lose the sun in the fog. Cael, who lives alone on the point east of Fossavik, is said to know a remedy. Cross the bridge and follow the shore.',
    seam: 'Cael says a clear stone grows by the warm springs, on the plain above the Foss. Go up through the old gully and look where the ground steams.',
    proof: 'Try the stone at the beacon on the eastern hill, where the whole sky is in sight.',
    back: 'The stone finds the sun. Bring it to Thorhalla at the hall in Fossavik. (There is more of it in the vein by the warm springs.)',
    done: '',
  },
  steps: [
    {
      at: thorhalla, from: ['none'], prompt: 'N · Ask Thorhalla about the ships',
      say: '“Two summers running a ship from the east has gone by us in the fog. One came in nine days late, the other not at all. Cael on the point says there is a stone that finds the sun. He will not say it to me; we have not spoken since the spring he let my rams out. Would you ask him?”',
      to: 'hermit',
    },
    {
      at: cael, from: ['hermit'], prompt: 'N · Ask Cael about the stone',
      say: '“So she remembers me when the fog comes. Listen, then. By the warm springs above the Foss there is a vein of stone as clear as ice, that does not melt. Look through it and you see everything twice. Break off a piece, and mind the hot mud.”',
      to: 'seam',
    },
    {
      at: seam, from: ['seam'], prompt: 'N · Break a piece out of the clear vein',
      refuse: (game) => (game.bag.inventory.room({ item: stone, count: 1 }) < 1 ? 'Make room in your pack first.' : undefined),
      run: (game) => void game.bag.inventory.addAll({ item: stone, count: 1 }),
      say: 'It comes away with flat, slanting faces. Through it your own hand has ten fingers. Now to try it under a wide sky: the beacon hill, east of the river.',
      to: 'proof',
    },
    {
      // One who has left the stone in a chest across the sea can fetch another.
      at: seam, from: ['proof', 'back'], when: (game) => !has(game), prompt: 'N · Break another piece out of the clear vein',
      refuse: (game) => (game.bag.inventory.room({ item: stone, count: 1 }) < 1 ? 'Make room in your pack first.' : undefined),
      run: (game) => void game.bag.inventory.addAll({ item: stone, count: 1 }),
      say: 'A smaller piece this time, and just as clear.',
    },
    {
      at: beaconHill, from: ['proof'], prompt: 'N · Hold the stone up to the sky',
      refuse: (game) => {
        if (!has(game)) return 'You do not have the stone with you.'
        const hour = (game.clock.state.seconds % 86400) / 3600
        return hour < 6 || hour > 20 ? 'There is no sun to look for at this hour. Come back by day.' : undefined
      },
      say: 'Two pale patches show in the stone. You turn until both are equally bright, and lower it: behind your thumb, exactly there, stands the sun. It would work as well through cloud.',
      to: 'back',
    },
    {
      at: thorhalla, from: ['back'], when: has, prompt: 'N · Give Thorhalla the stone',
      refuse: (game) => (game.bag.inventory.room({ item: silver, count: reward }) < reward ? 'Make room for silver first.' : undefined),
      run: (game) => {
        game.bag.inventory.take(stone, 1)
        game.bag.inventory.addAll({ item: silver, count: reward })
        game.deltas.set(straightId, true)
        game.standing.apply(thorhalla, { kind: 'friendship', delta: 20 })
        game.standing.apply(cael, { kind: 'friendship', delta: 12 })
      },
      say: `She looks through it for a long time. “Then Cael was right, and I shall have to tell him so.” She counts out ${reward} silver. “Hjalti gets the stone. He will hold a straight course now, two days and not three, and he will never again ask you for ${fare} silver.”`,
      to: 'done',
    },
  ],
}
