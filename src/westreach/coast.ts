// The sea off Westreach, for the shared water of sea.ts: a fine grid along
// the whole coast, so that the surf follows the black beach and the stacks.
import { MathUtils } from 'three'
import type { Coast } from '../world/sea.ts'
import type { Ground } from './ground.ts'
import { bounds } from './land.ts'

const lines = (from: number, to: number, step: number) => {
  const count = Math.round((to - from) / step)
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)
}

export function coast(ground: Ground): Coast {
  // Finest off the beach and the jetty, coarser under the cliffs.
  const xs = [...lines(bounds.x0 - 40, -130, 3), ...lines(-128.5, 180, 1.5), ...lines(183, bounds.x1 + 40, 3)]
  const zs = [...lines(24, 100, 1.5), ...lines(103, 215, 3.5)]
  return {
    xs, zs,
    beyond: (x, z) => [x * 5, 60 + (z - 60) * 13],
    bed: (x, z) => ground.at(x, z),
    swell: (x, z) => (1 - MathUtils.smoothstep(Math.abs(x), 330, bounds.x1 + 20)) * (1 - MathUtils.smoothstep(z, 165, 212)) * MathUtils.smoothstep(z, 24, 34),
  }
}
