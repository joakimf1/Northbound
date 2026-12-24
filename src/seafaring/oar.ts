import { Float32BufferAttribute } from 'three'
import { drawn } from '../world/workpieces.ts'

/** Half the thickness of the loom where the hand goes round it. */
export const oarRadius = 0.0175

// Along the oar from the hand: how wide and how thick it is. The loom is
// thin in the fist and stout at the rowlock, and flattens into the blade.
const sections = [
  [-0.125, 0.034, 0.034], [-0.112, 0.041, 0.041], [-0.092, 0.041, 0.041], [-0.072, 0.0355, 0.0355],
  [-0.03, 0.035, 0.035], [0.075, 0.0355, 0.0355], [0.16, 0.043, 0.043], [0.3, 0.049, 0.049],
  [0.56, 0.049, 0.049], [0.9, 0.043, 0.043], [1.16, 0.037, 0.035], [1.27, 0.044, 0.031],
  [1.37, 0.076, 0.025], [1.46, 0.112, 0.021], [1.56, 0.14, 0.018], [1.66, 0.153, 0.015],
  [1.73, 0.154, 0.0135], [1.768, 0.144, 0.0125], [1.785, 0.122, 0.0115],
] as const

/** An oar along +z with the hand's place at the origin. */
export function oarGeometry() {
  const sides = 28, geometry = drawn(sections.map(([z, wide, thick]) => [z, 0, thick, wide] as const), 2.15, sides).rotateY(-Math.PI / 2)
  // The grain of the wood runs along it, up one side and down the other.
  const at = geometry.getAttribute('position'), uv = new Float32Array(at.count * 2)
  for (let i = 0; i < at.count; i++) uv[i * 2] = at.getZ(i) / 1.3, uv[i * 2 + 1] = Math.abs(0.5 - (i % sides) / sides)
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return geometry
}
