// What a cloak falls over: how far behind the traveller his clothes go, felt by
// points all over them, as he stands and as he moves. Metres, where the cloak
// was made; the bones of his back carry that along.
import { MathUtils, Matrix4, type SkinnedMesh } from 'three'
import { cube, points, weightsAt } from './points.ts'
import { heaviest } from './straps.ts'

const { clamp, lerp } = MathUtils

const spine = ['Spine2', 'Spine1', 'Spine', 'Hips'], shoulder = 1.39, joint = 0.155
/** The bones a cloak follows from his shoulders down: which two of them at a height, and the share of the second. */
export const backbone = ({ skeleton }: SkinnedMesh) => spine.map((name) => skeleton.bones.findIndex((b) => b.name.endsWith(name)))
export function along(y: number) {
  const down = clamp((shoulder - y) / joint, 0, spine.length - 1), k = Math.min(spine.length - 2, Math.floor(down))
  return [k, down - k] as const
}

/** The map: how fine it is, where it begins, and how many places it has. */
const cell = 0.02, right = -0.46, low = 0.22, wide = 47, high = 64
/** How steeply the cloth comes in from what it lies on: to the sides of it, and above. */
const aside = 0.6 * cell, above = cell
/** Metres between points, and how fast the cloth falls back in, in a second. */
const step = 0.02, back = 1.6

export type Feeler = ReturnType<typeof feeler>
/** `worn` is all he has on, at rest and with one skeleton. */
export function feeler(worn: readonly SkinnedMesh[]) {
  const [{ skeleton: { bones, boneInverses }, bindMatrix }] = worn as [SkinnedMesh], column = backbone(worn[0]!)
  const loose = bones.map(({ name }) => /Arm|Hand|Foot|Toe/.test(name)), used = new Map<number, number>(), places: number[] = [], joints: number[] = [], shares: number[] = [], seen = new Set<number>()
  const map = new Float32Array(wide * high), was = map.slice(), soft = map.slice()
  // What is well in front of him stays there, but for his feet.
  const wanted = (y: number, z: number) => z < 0.04 || y < 0.16
  for (const { geometry } of worn) points(geometry, step, (x, y, z) => point(x, y, -z), wanted)
  for (const { geometry } of worn) points(geometry, step, (x, y, z, place) => {
    const key = cube(x, y, z, step)
    if (seen.has(key) || !wanted(y, z)) return
    const weights = weightsAt(geometry, place)
    // Only his arms and feet come out from under other cloth.
    if (-z < depth(x, y) - 0.05 && ![...weights].some(([bone, share]) => loose[bone] && share > 0.3)) return
    seen.add(key)
    places.push(x, y, z)
    const four = heaviest(weights)
    for (let n = 0; n < 4; n++) {
      const [bone, share] = four[n] ?? [four[0]![0], 0]
      if (!used.has(bone)) used.set(bone, used.size)
      joints.push(used.get(bone)!)
      shares.push(share)
    }
  }, wanted)
  const count = places.length / 3, at = Float32Array.from(places), bone = Uint8Array.from(joints), share = Float32Array.from(shares), height = Float32Array.from({ length: count }, (_, i) => at[i * 3 + 1]!)

  function point(x: number, y: number, far: number) {
    const u = (x - right) / cell, v = (y - low) / cell, i = Math.floor(u), j = Math.floor(v)
    if (far <= 0 || i < 0 || j < 0 || i > wide - 2 || j > high - 2) return
    for (let k = 0; k < 4; k++) {
      const p = i + (k & 1), q = j + (k >> 1), here = far - aside * Math.max(0, Math.sqrt((p - u) ** 2 + (q - v) ** 2) - 0.7), to = q * wide + p
      if (here > map[to]!) map[to] = here
    }
  }
  function spread() {
    // Rounder than what it lies on, and never closer than that.
    for (const next of [1, wide]) {
      soft.set(map)
      for (let i = next; i < map.length - next; i++) map[i] = Math.max(soft[i - next]!, soft[i]!, soft[i + next]!)
    }
    for (let j = 0; j < high; j++) {
      const row = j * wide
      if (j) for (let i = row; i < row + wide; i++) map[i] = Math.max(map[i]!, map[i - wide]! - above)
      for (let i = row + 1; i < row + wide; i++) map[i] = Math.max(map[i]!, map[i - 1]! - aside)
      for (let i = row + wide - 2; i >= row; i--) map[i] = Math.max(map[i]!, map[i + 1]! - aside)
    }
    for (const next of [1, wide]) {
      soft.set(map)
      for (let i = next; i < map.length - next; i++) map[i] = (soft[i - next]! + 2 * soft[i]! + soft[i + next]!) / 4
    }
  }
  /** As he was made. */
  function stand() {
    map.fill(0)
    for (let i = 0; i < count; i++) point(at[i * 3]!, at[i * 3 + 1]!, -at[i * 3 + 2]!)
    spread()
  }

  const inverse = spine.map(() => new Matrix4()), moved = new Matrix4(), seenFrom = new Matrix4(), from = new Float32Array(used.size * 4 * 12), order = [...used.keys()]
  /** As his bones are now, `dt` seconds after the last time. */
  function move(dt: number) {
    column.forEach((b, k) => inverse[k]!.multiplyMatrices(bones[b]!.matrixWorld, boneInverses[b]!).multiply(bindMatrix).invert())
    order.forEach((b, n) => {
      moved.multiplyMatrices(bones[b]!.matrixWorld, boneInverses[b]!).multiply(bindMatrix)
      for (let k = 0; k < 4; k++) {
        const e = seenFrom.multiplyMatrices(inverse[k]!, moved).elements, to = (n * 4 + k) * 12
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) from[to + r * 4 + c] = e[c * 4 + r]!
      }
    })
    was.set(map)
    map.fill(0)
    for (let i = 0; i < count; i++) {
      const px = at[i * 3]!, py = at[i * 3 + 1]!, pz = at[i * 3 + 2]!, down = clamp((shoulder - height[i]!) / joint, 0, 3), k = Math.min(2, Math.floor(down)), on = down - k
      let x = 0, y = 0, z = 0
      for (let n = i * 4; n < i * 4 + 4; n++) {
        const whole = share[n]!
        if (!whole) break
        for (let next = 0; next < 2; next++) {
          const part = whole * (next ? on : 1 - on), m = (bone[n]! * 4 + k + next) * 12
          x += part * (from[m]! * px + from[m + 1]! * py + from[m + 2]! * pz + from[m + 3]!)
          y += part * (from[m + 4]! * px + from[m + 5]! * py + from[m + 6]! * pz + from[m + 7]!)
          z += part * (from[m + 8]! * px + from[m + 9]! * py + from[m + 10]! * pz + from[m + 11]!)
        }
      }
      // Which bones of his back it is seen from goes by how high it was last.
      height[i] = y
      point(x, y, -z)
    }
    spread()
    for (let i = 0; i < map.length; i++) map[i] = Math.max(map[i]!, was[i]! - back * dt)
  }
  /** How far behind the middle of him the cloth is held at a place. */
  function depth(x: number, y: number) {
    const u = clamp((x - right) / cell, 0, wide - 1.001), v = clamp((y - low) / cell, 0, high - 1.001), i = Math.floor(u), j = Math.floor(v), n = j * wide + i
    return lerp(lerp(map[n]!, map[n + 1]!, u - i), lerp(map[n + wide]!, map[n + wide + 1]!, u - i), v - j)
  }
  return { stand, move, depth, count }
}
