// Where someone on foot can go out in the region, for those the game moves by
// rule and not through physics: the raiders at the roads. Dry ground that is
// not too steep, clear of trees, of rocks and of whatever else stands there.
import type { Spot } from '../ui/navigation.ts'
import { uprightness } from './cove.ts'
import { regionHeight, regionTile, span } from './region.ts'

/** Something round that stands in the way, by its radius in metres. */
export interface Round extends Spot {
  radius: number
}
/** Half the breadth of someone on foot, steeper than which they do not go, and lower than which is water. */
const body = 0.3, steep = 0.74, shore = 0.55
/** Rocks smaller than this are stepped over, as in physics (src/character/motor.ts). */
const low = 0.35

export function footing(others: () => readonly Round[] = () => []) {
  return (x: number, z: number) => {
    const near = (at: Spot, radius: number) => (at.x - x) ** 2 + (at.z - z) ** 2 < (radius + body) ** 2
    if (others().some((o) => near(o, o.radius))) return false
    const reach = 1.2
    for (let i = Math.floor((x - reach) / span); i <= Math.floor((x + reach) / span); i++)
      for (let j = Math.floor((z - reach) / span); j <= Math.floor((z + reach) / span); j++) {
        const { trees, rocks } = regionTile(i + ',' + j)
        if (trees.some((t) => near(t, t.size * 0.019)) || rocks.some((r) => r.size > low && near(r, r.size * 0.86))) return false
      }
    return regionHeight(x, z) > shore && uprightness(regionHeight, x, z) > steep
  }
}
