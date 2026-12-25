// Where the hair is on a head (tools/hair.ts): on the traveller's own, whose
// hair and beard come off, and on the figures they are taken from.
import { Vector3 } from 'three'
import { neighbours } from './garment-cut.ts'
import { colourAt, type Skin } from './garment-mesh.ts'

/** Places all over a triangle, by their shares of its corners. */
const spread = (n: number) => Array.from({ length: n }, (_, i) => Array.from({ length: n - i }, (_, j) => [(i + 0.1) / (n - 0.7), (j + 0.1) / (n - 0.7)] as const)).flat()
  .map(([a, b]) => [a, b, 1 - a - b] as const)
const few = spread(6), many = spread(14)

export interface Spot { at: Vector3; colour: readonly number[] }
export function* spotsOf(skin: Skin, t: number, soft = 1, spots = few): Generator<Spot> {
  const v = [0, 1, 2].map((k) => skin.index[t * 3 + k]!)
  for (const share of spots) {
    const at = new Vector3(), uv = [0, 0]
    v.forEach((i, k) => {
      at.x += skin.at[i * 3]! * share[k]!
      at.y += skin.at[i * 3 + 1]! * share[k]!
      at.z += skin.at[i * 3 + 2]! * share[k]!
      uv[0]! += skin.uv[i * 2]! * share[k]!
      uv[1]! += skin.uv[i * 2 + 1]! * share[k]!
    })
    yield { at, colour: colourAt(skin.picture, uv[0]!, uv[1]!, soft) }
  }
}

const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)))

/** Height at which his hair goes over into his beard, before the ears. */
export const sideburn = 1.652
/** His own: skin is much redder than it is green, and his hair is not. */
export function hisHair({ at: { x, y, z }, colour: [r, g] }: Spot) {
  const side = Math.abs(x)
  // Brows, eyes, nostrils and the line of the mouth.
  if (z > 0.06 && side < 0.076 && y > 1.65 && y < 1.722) return 0
  if (z > 0.1 && side < 0.024 && y > 1.621 && y < 1.66) return 0
  if (z > 0.1 && side < 0.03 && y > 1.5945 && y < 1.602) return 0
  return 1 - ramp(r! - g!, 34, 46)
}

export type HeadPart = 'crown' | 'jaw' | 'face'
/** Crown and jaw are what his own hair and beard have any of. */
export function cutHead(own: Skin, isHead: (t: number) => boolean): Map<number, HeadPart> {
  const out = new Map<number, HeadPart>()
  for (let t = 0; t < own.index.length / 3; t++) {
    if (!isHead(t) || own.at[own.index[t * 3]! * 3 + 1]! < 1.5) continue
    let most = 0
    const middle = new Vector3()
    for (const spot of spotsOf(own, t, 1, many)) { most = Math.max(most, hisHair(spot)); middle.addScaledVector(spot.at, 1 / many.length) }
    // What little there is round his lips would show without the rest.
    const lips = middle.z > 0.085 && Math.abs(middle.x) < 0.03 && middle.y > 1.585 && middle.y < 1.615
    // Below his beard what is dark is the shadow of his collar.
    const bare = middle.y < 1.54 || most < (lips ? 0.08 : 0.5)
    out.set(t, bare ? 'face' : middle.y > sideburn || middle.z < -0.018 ? 'crown' : 'jaw')
  }
  const near = neighbours(own.index, own.weld)
  // What sticks out or in by itself goes with what is beside it.
  for (let pass = 0; pass < 4; pass++) for (const [t, part] of [...out]) {
    const votes = near[t]!.flatMap((o) => out.get(o) ?? [])
    const other = votes.find((v) => v !== part && votes.filter((w) => w === v).length >= 2)
    if (other && (part === 'face' || !votes.includes(part))) out.set(t, other)
  }
  return out
}
