// The Community figures rigged for the game (tools/figures.json), and who
// wears them: a person is a figure in one of its outfits. Pure data; the
// models are loaded by figure-models.ts.
import { outfits, type Figure, type Outfit, type OutfitName } from './outfits.ts'

export const figureRig = 'meshy-humanoid-v1'

/** A figure in one of its outfits (outfits.ts), such as `raider-hooded/exile`. */
export type Person = { [F in Figure]: `${F}/${OutfitName<F>}` }[Figure]

/**
 * Each body: its file, standing height, and the metres one loop of its
 * Walking clip covers (tools/analyze-gait.mjs).
 */
export const figures = {
  outlaw: { file: 'npc-outlaw.glb', stature: 1.8, walkCycle: 1.41 },
  'raider-chief': { file: 'npc-raider-chief.glb', stature: 1.9, walkCycle: 1.53 },
  'raider-hooded': { file: 'npc-raider-hooded.glb', stature: 1.78, walkCycle: 1.41 },
  'raider-masked': { file: 'npc-raider-masked.glb', stature: 1.74, walkCycle: 1.43 },
  'settler-smith': { file: 'npc-settler-smith.glb', stature: 1.8, walkCycle: 1.46 },
  'settler-woodsman': { file: 'npc-settler-woodsman.glb', stature: 1.79, walkCycle: 1.44 },
  'settler-hand': { file: 'npc-settler-hand.glb', stature: 1.76, walkCycle: 1.41 },
  'settler-elder': { file: 'npc-settler-elder.glb', stature: 1.76, walkCycle: 1.16 },
  'settler-widow': { file: 'npc-settler-widow.glb', stature: 1.63, walkCycle: 1.04 },
  'settler-wife': { file: 'npc-settler-wife.glb', stature: 1.66, walkCycle: 1.11 },
  'settler-maid': { file: 'npc-settler-maid.glb', stature: 1.64, walkCycle: 1.19 },
} as const satisfies Record<Figure, { file: string; stature: number; walkCycle: number }>

/** Which figure a person has, what they wear and how big they are. */
export function cast(person: Person) {
  const [id, name] = person.split('/') as [Figure, string]
  const outfit: Outfit = (outfits[id] as Record<string, Outfit>)[name] ?? {}
  const { file, stature, walkCycle } = figures[id], build = outfit.build ?? 1
  return { id, outfit, file, stature: stature * build, walkCycle: walkCycle * build }
}
