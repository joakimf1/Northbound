// One loader for everyone who wears a Community figure (figures.ts), whether
// brigand (brigands.ts) or settler (outpost-life.ts).
import type { AnimationClip, Object3D } from 'three'
import { Models } from '../assets/models.ts'
import { characterUrl } from './character-files.ts'
import { dress } from './dress.ts'
import { cast, figureRig, figures, type Person } from './figures.ts'

const models = new Models(
  new Map(
    Object.entries(figures).map(([id, { file }]) => [
      id,
      {
        url: characterUrl(file),
        metersPerUnit: 1,
        rigId: figureRig,
        attribution: 'Meshy Community model, rigged for Northbound (docs/ASSET_INTAKE.md)',
      },
    ]),
  ),
)

/** Loads one person in their own clothes, standing at rest and facing +z. */
export async function figure(person: Person): Promise<{ root: Object3D; clips: AnimationClip[]; face?: Face }> {
  const { id, outfit } = cast(person)
  const { root, clips } = await models.instantiate(id)
  return { root, clips, face: dress(root, id, outfit) }
}
export type Face = NonNullable<ReturnType<typeof dress>>
