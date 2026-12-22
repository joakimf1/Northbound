import * as T from 'three'
import { birch } from './birch.ts'
import { random, type Land } from './cove.ts'
import { broadleaf } from './ecology.ts'
import { grove, type Outlook, type Tree } from './grove.ts'
import { spruce } from './spruce.ts'

/** The standing trees: spruce and birch, in the cove and in streamed tiles. */
export function standingTrees(land: Pick<Land, 'trees'>) {
  const species = [spruce(), birch()] as const
  const groves = species.map(grove)
  const root = new T.Group()
  root.name = 'woodland'
  root.add(...groves.map((g) => g.root))
  // The cove's spruces lean a little and vary in width.
  const rng = random(1234),
    dummy = new T.Object3D()
  groves[0]!.add(
    'cove',
    land.trees,
    land.trees.map((t) => {
      dummy.position.set(t.x, t.y - 0.22, t.z)
      dummy.rotation.set(0.065 * (rng() - 0.5), rng() * 6.28, 0.095 * (rng() - 0.5))
      dummy.scale.set(t.size * (0.83 + 0.4 * rng()), t.size, t.size)
      dummy.updateMatrix()
      return dummy.matrix.clone()
    }),
  )
  return {
    root,
    species,
    add(id: string, trees: readonly Tree[]) {
      const leafy = (t: Tree) => broadleaf(t.x, t.z, t.y)
      groves[0]!.add(id, trees.filter((t) => !leafy(t)))
      groves[1]!.add(id, trees.filter(leafy))
    },
    remove(id: string) {
      for (const g of groves) g.remove(id)
    },
    update(x: number, z: number, range: number, view: Outlook, turned: boolean) {
      for (const g of groves) g.update(x, z, range, view, turned)
    },
  }
}
export type StandingTrees = ReturnType<typeof standingTrees>
