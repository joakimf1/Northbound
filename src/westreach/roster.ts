// Who lives in Fossavik and round it, and the skipper who sails there. Names
// and lines are working text. Posts are given where they stand in the land.
import type { Person } from '../character/figures.ts'
import { local, type Clip, type Local, type Post } from '../world/outpost-roster.ts'
import { common, fold, houses } from './fossavik.ts'
import { anvil, beach, gangway, loom } from './spots.ts'

type Trade = Parameters<typeof local>[3]
type At = readonly [x: number, z: number, lookX: number, lookZ: number, clip?: Clip, seconds?: number]

/** The point of a house `out` metres before its door (negative: within). */
export function door(id: string, out: number, along = 0): [number, number] {
  const h = houses.find((h) => h.id === id)!, c = Math.cos(h.yaw), s = Math.sin(h.yaw), z = -h.d / 2 - out
  return [h.x + along * c + z * s, h.z - along * s + z * c]
}
function person(place: { x: number; z: number }, name: string, role: string, trade: Trade, who: Person, line: readonly string[], posts: readonly At[], home: readonly [number, number][] = []) {
  return local(place, name, role, trade, who, line,
    posts.map(([x, z, lx, lz, clip, seconds]): Post => [x - place.x, z - place.z, lx - x, lz - z, clip, seconds]),
    home.map(([x, z]): [number, number] => [x - place.x, z - place.z]), undefined, 'westreach')
}

const cell = houses.find((h) => h.id === 'cell')!

const skipper = (place: { x: number; z: number }, line: readonly string[], posts: readonly At[]) =>
  person(place, 'Hjalti', 'Skipper of the Fulmar', 'merchant', 'raider-chief/skipper', line, posts)

export const hjaltiAtHome: Local = skipper(beach, [
  'That is the Fulmar out there, the broad one. Fossavik in Westreach and back, whenever the wind allows it.',
  'Three days if the sun shows itself. They have wool, down and walrus out there, and not a tree worth the name.',
  'Boards, timber, iron and barley. Bring those and they will carry you up the beach.',
], [[beach.x, beach.z, -20, -30, 'Idle', 12], [beach.x - 0.4, beach.z + 0.9, 0, 4, 'Talk', 7]])

export const westerners: readonly Local[] = [
  skipper(common, [
    'She is unloaded and the water casks are full. Say the word and we turn for Ravnhavn.',
    'I steer by the smoke of that mountain. When there is smoke to see.',
  ], [[gangway.x, gangway.z, -9, 68, 'Idle', 10], [-14.6, 59.4, -14, 40, 'Talk', 6]]),
  person(common, 'Thorhalla', 'Keeper of the hall', 'goodwife', 'settler-widow/hillwife', [
    'You came on the Fulmar? Then you are a guest here. Warm yourself first and tell the news after.',
    'My grandfather burned his ship on that beach so that nobody would talk of going home.',
    'We have wool and down enough to sleep on. What we need is a straight plank.',
  ], [[-32.6, 20.3, -28, 21, 'Talk', 9], [-31.8, 23.4, -20, 40, 'Idle', 12]], [door('hall', 1.6), door('hall', -1.4), door('hall', -4, 1.4)]),
  person(common, 'Finn', 'Fisherman', 'labourer', 'raider-hooded/ferryman', [
    'The wind here dries a cod in the time it takes you to salt one.',
    'Never turn your back on that beach. Every seventh wave comes looking for you.',
  ], [[-38.8, 45.7, -40, 48, 'Kneel', 9], [-46.2, 45.8, -46, 49, 'Wipe_Brow', 8], [-36, 43.6, -30, 60, 'Idle', 6]], [[-35, 34], [-37.5, 8], door('fell-house', 1.2), door('fell-house', -1.4), door('fell-house', -3)]),
  person(common, 'Ragnfrid', 'Weaver', 'wise-woman', 'settler-wife/spinner', [
    'One winter for a sail, two for a sail that lasts.',
    'Brown is as the sheep grows it. For red you must come with better goods than words.',
  ], [[loom.x - 0.3, loom.z + 1.15, loom.x - 0.3, loom.z, 'Kneel', 8], [loom.x + 0.4, loom.z + 1.05, loom.x + 0.4, loom.z, 'Idle', 13]], [[-14.8, 25.6], door('loom-house', 1.2), door('loom-house', -1.4), door('loom-house', -3)]),
  person(common, 'Grim', 'Smith', 'smith', 'settler-smith/miller', [
    'Bog iron, driftwood charcoal and bad temper. That is what a knife is made of here.',
    'Bring me Ironwood bars and I will never say a hard word of Ravnhavn again.',
  ], [[anvil.x - 0.82, anvil.z, anvil.x, anvil.z, 'Hammer', 13], [anvil.x - 1.4, anvil.z - 2.2, -20, 14, 'Wipe_Brow', 8]], [door('forge', 1.2), door('forge', -1.4)]),
  person(common, 'Bui', 'Storyteller', 'wise-woman', 'settler-elder/skald', [
    'They say the mountain is a giant’s cooking fire. I say giants would have moved somewhere warmer.',
    'Above the Foss lies a plain so wide that ravens turn back from it.',
    'The stones on the shore were trolls who stayed up to see what the sun was. Now they know.',
  ], [[-27.2, 23.9, -28, 21, 'Talk', 10], [-25.9, 19, -28, 21, 'Kneel', 9]], [[-33.4, 21.2], door('hall', -1.4), door('hall', -4, -1.4)]),
  person(fold, 'Ulfhild', 'Shepherd', 'hunter', 'settler-maid/burner', [
    'They find their own way down before the snow. All but one. There is always one.',
    'If a sheep looks at you as if she knows something, she does. Go round.',
  ], [[-57.6, -9.8, -64, -16, 'Idle', 11], [-56.6, -14.4, -66, -20, 'Talk', 7], [-58.6, -5.4, -56, 4, 'Idle', 6]], [[-48, -1.6], door('fell-house', 1.6, 0.8), door('fell-house', -1.4), door('fell-house', -3, 1)]),
  person(cell, 'Cael', 'Hermit', 'wise-woman', 'raider-chief/hermit', [
    'I came for the quiet. The gulls had not been told.',
    'My people rowed here in boats of hide, before there was a hall. They left a bell and some very good books.',
    'Sit, if you like. I do not talk before noon, and it is always before noon somewhere.',
  ], [[cell.x + 2.2, cell.z + 4.6, 215, 90, 'Idle', 14], [cell.x - 1.6, cell.z + 4.2, cell.x - 2.4, cell.z + 5.6, 'Kneel', 10]], [door('cell', 1.2), door('cell', -1.3)]),
]
