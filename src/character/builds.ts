// How the traveller can be built. He and all he has on were made for one build,
// and take on another by the same rule, so that each keeps within the next.
import { MathUtils } from 'three'

/** Shares by which he is broader than he was made. */
interface Shape {
  /** From his knees to his ribs. */
  middle: number
  /** Over his chest and shoulders. */
  chest: number
}
export const build = {
  Lean: { middle: -.11, chest: -.05 },
  Regular: { middle: 0, chest: 0 },
  // Strong, not heavy.
  Broad: { middle: .02, chest: .1 },
  Stout: { middle: .21, chest: .11 },
} satisfies Record<string, Shape>
export type Build = keyof typeof build

/** Metres from the middle of him to where his arms begin. */
const trunk = .21
/** How much wider he is at a place on him. From front to back it is less. */
export function girth({ middle, chest }: Shape, x: number, y: number) {
  const smooth = MathUtils.smoothstep, side = Math.abs(x), up = smooth(y, 1.12, 1.36)
  // Nothing at wrists, knees and neck, so that the sockets stay on the rig. His arms go out with his shoulders.
  const low = (1 - up) * smooth(y, .43, .78) * (1 - smooth(side, .19, .34))
  const high = up * (1 - smooth(y, 1.45, 1.55)) * (side > trunk ? (trunk + .4 * (side - trunk)) / side : 1)
  return middle * low + chest * high
}
/** Its share of that from front to back. */
export const deep = .78
