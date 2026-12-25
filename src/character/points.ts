// Points all over a cloth, as close as one likes, and the bones they follow.
import type { BufferGeometry } from 'three'
import type { Weights } from './outside.ts'

/** A place on a triangle: its corners, and the share of each. */
export type Place = readonly (readonly [corner: number, share: number])[]
/** Calls `take` for points on `geometry` no more than `step` metres apart, at rest: on the triangles that `wanted` says yes to, by their lowest and hindmost corners. */
export function points(geometry: BufferGeometry, step: number, take: (x: number, y: number, z: number, place: Place) => void, wanted?: (y: number, z: number) => boolean) {
  const { index, attributes: { position } } = geometry
  if (!index || !position) return
  const at = Array.from({ length: position.count * 3 }, (_, i) => position.getComponent((i / 3) | 0, i % 3))
  const far = (m: number, n: number) => Math.hypot(at[m]! - at[n]!, at[m + 1]! - at[n + 1]!, at[m + 2]! - at[n + 2]!)
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2), [p, q, r] = [a * 3, b * 3, c * 3]
    if (wanted && !wanted(Math.min(at[p + 1]!, at[q + 1]!, at[r + 1]!), Math.min(at[p + 2]!, at[q + 2]!, at[r + 2]!))) continue
    const n = Math.ceil(Math.max(far(p, q), far(q, r), far(r, p)) / step) || 1
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) {
      const v = j / n, w = k / n, u = 1 - v - w, on = (i: number) => at[p + i]! * u + at[q + i]! * v + at[r + i]! * w
      take(on(0), on(1), on(2), [[a, u], [b, v], [c, w]])
    }
  }
}

/** A number for every cube of a `size` that a place can be in. */
export const cube = (x: number, y: number, z: number, size: number) => ((Math.round(x / size) + 512) * 1024 + Math.round(y / size) + 512) * 1024 + Math.round(z / size) + 512

/** How much of every bone the cloth follows there. */
export function weightsAt({ attributes: { skinIndex, skinWeight } }: BufferGeometry, place: Place): Weights {
  const sum = new Map<number, number>()
  for (const [i, share] of place) for (let k = 0; share && k < 4; k++) {
    const more = share * skinWeight!.getComponent(i, k), bone = skinIndex!.getComponent(i, k)
    if (more) sum.set(bone, (sum.get(bone) ?? 0) + more)
  }
  return sum
}
