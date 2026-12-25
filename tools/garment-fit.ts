// Cloth in work for tools/garments.ts: pieces of a skin that are cut along a
// line, moved from one body to another, closed where the body was, and laid
// under a cloak. Metres, at rest, facing +z.
import { MeshoptSimplifier } from 'meshoptimizer'
import { Quaternion, Ray, Triangle, Vector3 } from 'three'
import { neighbours } from './garment-cut.ts'
import type { Skin } from './garment-mesh.ts'

/** The joints a garment is hung on, in the order of its file. */
export const joints = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm',
  'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
] as const
export type Joint = (typeof joints)[number]
const J = joints.length
const jointOf = new Map<string, number>(joints.map((name, i) => [name, i]))
/** Fingers count as the hand, and the ends of the head as the head. */
const stands = (name: string) => name.replace(/^(Left|Right)Hand.+/, '$1Hand').replace(/^(headfront|HeadTop_End|LeftToe_End|RightToe_End)$/, (end) =>
  end.endsWith('Toe_End') ? end.replace('_End', 'Base') : 'Head')

export class Cloth {
  at: Vector3[] = []
  uv: [number, number][] = []
  /** A share for every joint. */
  weights: Float32Array[] = []
  /** A number to cut by, which cuts carry on. */
  mark: number[] = []
  index: number[] = []

  get size() { return this.at.length }
  add(at: Vector3, uv: [number, number], weights: Float32Array, mark = 0) {
    this.at.push(at)
    this.uv.push(uv)
    this.weights.push(weights)
    this.mark.push(mark)
    return this.at.length - 1
  }
  /** Between two vertices, `t` of the way. */
  between(a: number, b: number, t: number) {
    const mix = (p: number, q: number) => p + (q - p) * t
    return this.add(this.at[a]!.clone().lerp(this.at[b]!, t), [mix(this.uv[a]![0], this.uv[b]![0]), mix(this.uv[a]![1], this.uv[b]![1])],
      this.weights[a]!.map((w, k) => mix(w, this.weights[b]![k]!)), mix(this.mark[a]!, this.mark[b]!))
  }
  copy() {
    const out = new Cloth()
    for (let i = 0; i < this.size; i++) out.add(this.at[i]!.clone(), [...this.uv[i]!], this.weights[i]!.slice(), this.mark[i]!)
    out.index = [...this.index]
    return out
  }
  append(other: Cloth) {
    const from = this.size
    for (let i = 0; i < other.size; i++) this.add(other.at[i]!.clone(), [...other.uv[i]!], other.weights[i]!.slice(), other.mark[i]!)
    this.index.push(...other.index.map((i) => i + from))
    return this
  }
  weight(i: number, test: RegExp) {
    let sum = 0
    for (let k = 0; k < J; k++) if (test.test(joints[k]!)) sum += this.weights[i]![k]!
    return sum
  }
  /** Vertices in one place, by the first of them. */
  weld() {
    const seen = new Map<string, number>()
    return Uint32Array.from(this.at, (p, i) => {
      const key = p.toArray().map((v) => Math.round(v * 2e4)).join()
      if (!seen.has(key)) seen.set(key, i)
      return seen.get(key)!
    })
  }
  /** Smooth over seams, each triangle counting by its angle there; where the two sides of a sheet cancel out, that of the widest one. */
  normals() {
    const weld = this.weld(), [sum, one] = [0, 1].map(() => this.at.map(() => new Vector3())) as [Vector3[], Vector3[]], a = new Vector3(), b = new Vector3(), n = new Vector3()
    for (let t = 0; t < this.index.length; t += 3) for (let k = 0; k < 3; k++) {
      const [i, j, l] = [0, 1, 2].map((s) => this.index[t + ((k + s) % 3)]!) as [number, number, number]
      a.subVectors(this.at[j]!, this.at[i]!)
      b.subVectors(this.at[l]!, this.at[i]!)
      n.crossVectors(a, b)
      const wide = n.length()
      if (wide > 1e-12) sum[weld[i]!]!.addScaledVector(n, Math.atan2(wide, a.dot(b)) / wide)
      if (wide > one[weld[i]!]!.length()) one[weld[i]!]!.copy(n)
    }
    return this.at.map((_, i) => (sum[weld[i]!]!.length() > 0.05 ? sum : one)[weld[i]!]!.clone().normalize())
  }
  /** One vertex for each place, whatever its picture. */
  welded() {
    const out = this.copy(), weld = this.weld()
    out.index = out.index.map((i) => weld[i]!)
    return out.tidy()
  }
  /** Drops what no triangle uses. */
  tidy() {
    const to = new Map<number, number>(), out = new Cloth()
    out.index = this.index.map((i) => {
      if (!to.has(i)) to.set(i, out.add(this.at[i]!, this.uv[i]!, this.weights[i]!, this.mark[i]!))
      return to.get(i)!
    })
    return out
  }
}

/** The triangles of `skin` that `takes` wants, on their own. */
export function piece(skin: Skin, takes: (triangle: number) => boolean) {
  const out = new Cloth(), to = new Map<number, number>()
  const order = skin.bones.map((name) => jointOf.get(stands(name)))
  const vertex = (i: number) => {
    if (!to.has(i)) {
      const weights = new Float32Array(J)
      for (let k = 0; k < 4; k++) {
        const share = skin.weights[i * 4 + k]!, joint = order[skin.joints[i * 4 + k]!]
        if (share && joint === undefined) throw new Error('Unknown joint ' + skin.bones[skin.joints[i * 4 + k]!])
        if (share) weights[joint!]! += share
      }
      to.set(i, out.add(new Vector3().fromArray(skin.at, i * 3), [skin.uv[i * 2]!, skin.uv[i * 2 + 1]!], weights))
    }
    return to.get(i)!
  }
  for (let t = 0; t < skin.index.length / 3; t++) if (takes(t)) for (let k = 0; k < 3; k++) out.index.push(vertex(skin.index[t * 3 + k]!))
  return out
}

/** Keeps what lies where `side` is above zero, cutting through triangles. */
export function clip(cloth: Cloth, side: (at: Vector3, i: number, of: Cloth) => number) {
  const out = cloth.copy(), d = out.at.map((p, i) => side(p, i, out)), made = new Map<string, number>()
  const on = (a: number, b: number) => {
    const [i, j] = a < b ? [a, b] : [b, a], key = i + ',' + j
    if (!made.has(key)) made.set(key, out.between(i, j, d[i]! / (d[i]! - d[j]!)))
    return made.get(key)!
  }
  const index: number[] = []
  for (let t = 0; t < out.index.length; t += 3) {
    const v = [out.index[t]!, out.index[t + 1]!, out.index[t + 2]!], shape: number[] = []
    for (let k = 0; k < 3; k++) {
      const a = v[k]!, b = v[(k + 1) % 3]!
      if (d[a]! >= 0) shape.push(a)
      if (d[a]! >= 0 !== d[b]! >= 0) shape.push(on(a, b))
    }
    for (let k = 2; k < shape.length; k++) index.push(shape[0]!, shape[k - 1]!, shape[k]!)
  }
  out.index = index
  return out.tidy()
}

/** Cuts along marks: what lies between each and the next, in order. */
export function split(cloth: Cloth, mark: (at: Vector3) => number, at: readonly number[]) {
  const all = cloth.copy()
  all.mark = all.at.map(mark)
  return [...at, Infinity].map((to, k) => {
    const from = at[k - 1] ?? -Infinity
    const above = from === -Infinity ? all : clip(all, (_, i, of) => of.mark[i]! - from)
    return to === Infinity ? above : clip(above, (_, i, of) => to - of.mark[i]!)
  })
}
/** Cuts along every multiple of `step`, and keeps it all. */
export function slice(cloth: Cloth, mark: (at: Vector3) => number, step: number) {
  const all = cloth.at.map(mark), at: number[] = []
  for (let k = Math.ceil(Math.min(...all) / step); k * step < Math.max(...all); k++) at.push(k * step)
  return split(cloth, mark, at).reduce((sum, part) => sum.append(part), new Cloth())
}

await MeshoptSimplifier.ready
// To simplify by more than places.
MeshoptSimplifier.useExperimentalFeatures = true
/** As few triangles as keep its shape within `error` metres, and what `also` measures on it. */
export function fewer(cloth: Cloth, error: number, also?: (at: Vector3) => number) {
  const tidy = cloth.tidy(), at = new Float32Array(tidy.size * 3), out = tidy.copy()
  tidy.at.forEach((p, i) => p.toArray(at, i * 3))
  const index = Uint32Array.from(tidy.index), flags = ['LockBorder', 'ErrorAbsolute'] as ('LockBorder' | 'ErrorAbsolute')[]
  out.index = [...(also ? MeshoptSimplifier.simplifyWithAttributes(index, at, 3, Float32Array.from(tidy.at, also), 1, [1], null, 300, error, flags) : MeshoptSimplifier.simplify(index, at, 3, 300, error, flags))[0]]
  return out.tidy()
}

/** Turns the long edge of a sliver over to the corners across from it, where that leaves two better triangles in the same plane. */
export function plump(cloth: Cloth) {
  const out = cloth.copy(), { at, index } = out, a = new Vector3(), b = new Vector3()
  const way = (i: number, j: number, k: number) => new Vector3().crossVectors(a.subVectors(at[j]!, at[i]!), b.subVectors(at[k]!, at[i]!))
  /** How high a triangle is for its length. */
  const shape = (i: number, j: number, k: number) => way(i, j, k).length() / Math.max(at[i]!.distanceToSquared(at[j]!), at[j]!.distanceToSquared(at[k]!), at[k]!.distanceToSquared(at[i]!), 1e-12)
  for (let pass = 0; pass < 6; pass++) {
    const edges = new Map<string, number>()
    index.forEach((i, n) => edges.set(i + ',' + index[n - (n % 3) + ((n + 1) % 3)]!, n))
    const done = new Set<number>()
    for (let t = 0; t < index.length; t += 3) {
      const v = index.slice(t, t + 3) as [number, number, number], was = shape(...v)
      if (was > 0.12 || done.has(t)) continue
      const long = [0, 1, 2].sort((m, n) => at[v[n]!]!.distanceTo(at[v[(n + 1) % 3]!]!) - at[v[m]!]!.distanceTo(at[v[(m + 1) % 3]!]!))[0]!
      const [i, j, tip] = [v[long]!, v[(long + 1) % 3]!, v[(long + 2) % 3]!], n = edges.get(j + ',' + i)
      if (n === undefined) continue
      const other = n - (n % 3), across = index[other + ((n + 2) % 3)]!
      if (done.has(other) || across === tip || edges.has(tip + ',' + across) || edges.has(across + ',' + tip)) continue
      const plane = way(j, i, across).normalize(), one = way(i, across, tip), two = way(across, j, tip)
      if (Math.min(shape(i, across, tip), shape(across, j, tip)) <= was || one.normalize().dot(plane) < 0.8 || two.normalize().dot(plane) < 0.8) continue
      index.splice(t, 3, i, across, tip)
      index.splice(other, 3, across, j, tip)
      done.add(t).add(other)
    }
    if (!done.size) break
  }
  return out
}

/** Without the second of two triangles that lie back to back, for both sides of a cloth show, and with every piece turned out from the `middle`, where its light comes from. */
export function single(cloth: Cloth, middle: Vector3) {
  const out = cloth.copy(), weld = cloth.weld(), seen = new Set<string>()
  out.index = []
  for (let t = 0; t < cloth.index.length; t += 3) {
    const corners = cloth.index.slice(t, t + 3), key = corners.map((i) => weld[i]!).sort((a, b) => a - b).join()
    if (!seen.has(key)) out.index.push(...corners)
    seen.add(key)
  }
  const near = neighbours(out.index, weld), done = new Set<number>()
  near.forEach((_, first) => {
    if (done.has(first)) return
    const piece = new Set([first])
    for (const t of piece) for (const o of near[t]!) piece.add(o)
    let faces = 0
    for (const t of piece) {
      const [a, b, c] = [0, 1, 2].map((k) => out.at[out.index[t * 3 + k]!]!) as [Vector3, Vector3, Vector3], way = b.clone().sub(a).cross(c.clone().sub(a))
      faces += way.dot(a.clone().add(b).add(c).divideScalar(3).sub(middle).normalize())
      done.add(t)
    }
    if (faces < 0) for (const t of piece) [out.index[t * 3 + 1], out.index[t * 3 + 2]] = [out.index[t * 3 + 2]!, out.index[t * 3 + 1]!]
  })
  return out
}

/** With corners and light of their own for triangles that meet at more than `most` radians, so that the two sides of a thin lock are not lit as one. */
export function creased(cloth: Cloth, most = 1.7) {
  const weld = cloth.weld(), out = new Cloth(), normals: Vector3[] = [], round = new Map<number, { way: Vector3; angle: number }[]>(), made = new Map<string, number>(), faces: (Vector3 | undefined)[] = []
  for (let t = 0; t < cloth.index.length; t += 3) {
    const v = cloth.index.slice(t, t + 3), [a, b, c] = v.map((i) => cloth.at[i]!) as [Vector3, Vector3, Vector3], way = b.clone().sub(a).cross(c.clone().sub(a)), wide = way.length()
    faces.push(wide > 1e-12 ? way.divideScalar(wide) : undefined)
    if (wide > 1e-12) v.forEach((i, k) => {
      const [p, q] = [1, 2].map((on) => cloth.at[v[(k + on) % 3]!]!.clone().sub(cloth.at[i]!)) as [Vector3, Vector3]
      round.set(weld[i]!, [...(round.get(weld[i]!) ?? []), { way, angle: p.angleTo(q) }])
    })
  }
  faces.forEach((face, t) => {
    if (face) for (const i of cloth.index.slice(t * 3, t * 3 + 3)) {
      const normal = new Vector3()
      for (const { way, angle } of round.get(weld[i]!)!) if (way.dot(face) > Math.cos(most)) normal.addScaledVector(way, angle)
      const key = i + ',' + normal.normalize().toArray().map((n) => n.toFixed(2)).join()
      if (!made.has(key)) { made.set(key, out.add(cloth.at[i]!, cloth.uv[i]!, cloth.weights[i]!, cloth.mark[i]!)); normals.push(normal) }
      out.index.push(made.get(key)!)
    }
  })
  return { cloth: out, normals }
}

/** Closes holes of a few triangles. Each has the picture of the one beside it, turned over the edge between them. */
export function closed(cloth: Cloth, most = 6) {
  const out = cloth.copy(), { at } = cloth, weld = cloth.weld(), beside = new Map<string, [number, number, number]>()
  const way = (i: number, j: number, k: number) => at[j]!.clone().sub(at[i]!).cross(at[k]!.clone().sub(at[i]!)).normalize()
  for (let t = 0; t < cloth.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const [a, b, c] = [0, 1, 2].map((s) => cloth.index[t + ((k + s) % 3)]!) as [number, number, number]
    beside.set(weld[a] + ',' + weld[b], [a, b, c])
  }
  for (const loop of borders(cloth)) {
    if (loop.length < 3 || loop.length > most || !beside.has(loop.at(-1) + ',' + loop[0])) continue
    const tip = loop[0]!, rest = loop.slice(1, -1).map((i, n) => beside.get(i + ',' + loop[n + 2])!)
    // The edge of a loose lock is no hole: that would be its back.
    if (rest.reduce((sum, [a, b, c]) => sum + way(b, a, tip).dot(way(a, b, c)), 0) < -0.5 * rest.length) continue
    for (const [a, b, c] of rest) out.index.push(b, a, out.add(at[tip]!.clone(), [...cloth.uv[c]!], cloth.weights[tip]!.slice(), cloth.mark[c]!))
  }
  return out
}

/** Every triangle in four, with the new corners on the curve that the normals at the ends of their edge describe. */
export function rounder(cloth: Cloth) {
  const out = cloth.copy(), normals = cloth.normals(), halves = new Map<string, number>()
  const half = (i: number, j: number) => {
    const name = Math.min(i, j) + ',' + Math.max(i, j), known = halves.get(name)
    if (known !== undefined) return known
    const edge = new Vector3().subVectors(cloth.at[j]!, cloth.at[i]!), [m, n] = [normals[i]!, normals[j]!], v = out.between(i, j, 0.5)
    out.at[v]!.add(n.clone().multiplyScalar(edge.dot(n)).addScaledVector(m, -edge.dot(m)).divideScalar(8).clampLength(0, 0.14 * edge.length()))
    halves.set(name, v)
    return v
  }
  out.index = []
  for (let t = 0; t < cloth.index.length; t += 3) {
    const [a, b, c] = [cloth.index[t]!, cloth.index[t + 1]!, cloth.index[t + 2]!], ab = half(a, b), bc = half(b, c), ca = half(c, a)
    out.index.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
  }
  return out
}

/**
 * Halves edges longer than `size` where `zone` holds both their ends. Without
 * one it is everywhere but along the open edges, and less near a long one.
 */
export function finer(cloth: Cloth, size: number, zone?: (at: Vector3) => boolean) {
  const out = cloth.copy(), made = new Map<string, number>(), middle = new Vector3()
  const rim = zone ? [] : openEdges(cloth).map(([i, j]) => {
    const a = cloth.at[i]!, b = cloth.at[j]!
    return { a, way: b.clone().sub(a), long: a.distanceTo(b) }
  })
  const most = (a: Vector3, b: Vector3) => {
    middle.copy(a).add(b).multiplyScalar(0.5)
    let limit = size
    for (const { a: from, way, long } of rim) {
      if (long * 0.9 <= limit) continue
      const x = middle.x - from.x, y = middle.y - from.y, z = middle.z - from.z, on = Math.min(1, Math.max(0, (x * way.x + y * way.y + z * way.z) / (long * long)))
      limit = Math.max(limit, long * 0.9 - Math.hypot(x - way.x * on, y - way.y * on, z - way.z * on))
      if (on > 0 && on < 1 && x * x + y * y + z * z - (on * long) ** 2 < 1e-10) return Infinity
    }
    return limit
  }
  for (let again = true; again;) {
    again = false
    const long = (a: number, b: number) => {
      const [p, q] = [out.at[a]!, out.at[b]!], far = p.distanceTo(q)
      return far > size && (zone ? zone(p) && zone(q) : far > most(p, q))
    }
    const half = (a: number, b: number) => {
      const key = a < b ? a + ',' + b : b + ',' + a
      if (!made.has(key)) made.set(key, out.between(Math.min(a, b), Math.max(a, b), 0.5))
      return made.get(key)!
    }
    const index: number[] = []
    for (let t = 0; t < out.index.length; t += 3) {
      const v = [0, 1, 2].map((k) => out.index[t + k]!), cuts = v.map((a, k) => long(a, v[(k + 1) % 3]!)), n = cuts.filter(Boolean).length
      if (!n) { index.push(...v); continue }
      again = true
      // Turned so that a lone cut, or a lone whole edge, comes first.
      const first = n === 3 ? 0 : cuts.indexOf(n === 1), [a, b, c] = [0, 1, 2].map((k) => v[(first + k) % 3]!) as [number, number, number]
      if (n === 1) { const m = half(a, b); index.push(a, m, c, m, b, c) }
      else if (n === 2) { const p = half(b, c), q = half(c, a); index.push(a, b, p, a, p, q, q, p, c) }
      else { const m = half(a, b), p = half(b, c), q = half(c, a); index.push(a, m, q, m, b, p, q, p, c, m, p, q) }
    }
    out.index = index
  }
  return out
}

/** Gives every triangle its own place in the picture, by corner and middle. */
export function paint(cloth: Cloth, uv: (at: Vector3, middle: Vector3) => [number, number]) {
  const out = new Cloth(), made = new Map<string, number>(), middle = new Vector3()
  for (let t = 0; t < cloth.index.length; t += 3) {
    const v = [0, 1, 2].map((k) => cloth.index[t + k]!)
    middle.set(0, 0, 0)
    for (const i of v) middle.addScaledVector(cloth.at[i]!, 1 / 3)
    for (const i of v) {
      const at = uv(cloth.at[i]!, middle), key = i + ':' + at.map((n) => n.toFixed(5)).join()
      if (!made.has(key)) made.set(key, out.add(cloth.at[i]!.clone(), at, cloth.weights[i]!.slice(), cloth.mark[i]!))
      out.index.push(made.get(key)!)
    }
  }
  return out
}

/** Edges, as they stand in the index, that have a triangle on one side only. */
export function openEdges(cloth: Cloth) {
  const weld = cloth.weld(), edges = new Map<string, string>()
  for (let t = 0; t < cloth.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const i = cloth.index[t + k]!, j = cloth.index[t + ((k + 1) % 3)]!, a = weld[i]!, b = weld[j]!
    if (a === b) continue
    if (edges.has(b + ',' + a)) edges.delete(b + ',' + a)
    else edges.set(a + ',' + b, i + ',' + j)
  }
  return Array.from(edges.values(), (edge) => edge.split(',').map(Number) as [number, number])
}
/** Loops of welded vertices along the open edges, each in order. */
export function borders(cloth: Cloth) {
  const weld = cloth.weld(), next = new Map<number, number[]>()
  for (const [a, b] of openEdges(cloth)) next.set(weld[a]!, [...(next.get(weld[a]!) ?? []), weld[b]!])
  const loops: number[][] = []
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const loop = [start]
      let at = next.get(start)!.pop()!
      while (at !== start) {
        loop.push(at)
        const on = next.get(at)
        if (!on?.length) break
        at = on.pop()!
      }
      loops.push(loop)
    }
  }
  return loops
}

// --- From one body to another ----------------------------------------------

export interface Arm { shoulder: Vector3; elbow: Vector3; wrist: Vector3 }
export interface Body {
  /** Heights: hem, belt and the top of the shoulders. */
  hem: number
  belt: number
  shoulder: number
  /** Middle of the trunk, front to back. */
  middle: number
  arms: Record<'Left' | 'Right', Arm>
  legs: Record<'Left' | 'Right', { knee: Vector3; foot: Vector3 }>
}

/** Straight lines through `points`, and on beyond them at the same scale. */
function along(points: readonly (readonly [number, number])[], v: number) {
  if (v <= points[0]![0]) return points[0]![1] + (v - points[0]![0])
  for (let i = 1; i < points.length; i++) {
    const [a, p] = points[i - 1]!, [b, q] = points[i]!
    if (v <= b) return p + ((v - a) / (b - a)) * (q - p)
  }
  const [a, p] = points.at(-1)!
  return p + v - a
}

/** Moves a limb's stretch from `a`–`b` to `p`–`q`, `thick` times as thick as it was. */
function stretch(a: Vector3, b: Vector3, p: Vector3, q: Vector3, thick: number) {
  const from = b.clone().sub(a), to = q.clone().sub(p), turn = new Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize())
  const axis = from.clone().normalize(), longer = to.length() / from.length() - thick
  return (v: Vector3) => {
    const d = v.clone().sub(a), on = d.dot(axis)
    return d.multiplyScalar(thick).addScaledVector(axis, on * longer).applyQuaternion(turn).add(p)
  }
}

/** How much of the figure's breadth, depth and thickness of sleeves a garment keeps on him. */
export interface Fit { wide: number; deep: number; sleeve: number }
/** A top or a cloak: the trunk by its heights, the arms joint by joint. */
export function refit(cloth: Cloth, from: Body, to: Body, { wide, deep, sleeve }: Fit) {
  const heights = [[from.hem, to.hem], [from.belt, to.belt], [from.shoulder, to.shoulder]] as const
  const trunk = (v: Vector3) => new Vector3(v.x * wide, along(heights, v.y), (v.z - from.middle) * deep + to.middle)
  const arms = (['Left', 'Right'] as const).map((side) => {
    const a = from.arms[side], b = to.arms[side]
    return { side, upper: stretch(a.shoulder, a.elbow, trunk(a.shoulder), b.elbow, sleeve), lower: stretch(a.elbow, a.wrist, b.elbow, b.wrist, sleeve) }
  })
  cloth.at = cloth.at.map((p, i) => {
    const out = new Vector3()
    let rest = 1
    for (const { side, upper, lower } of arms) {
      const u = cloth.weight(i, new RegExp(`^${side}Arm$`)), l = cloth.weight(i, new RegExp(`^${side}(ForeArm|Hand)$`))
      if (u) out.addScaledVector(upper(p), u)
      if (l) out.addScaledVector(lower(p), l)
      rest -= u + l
    }
    return out.addScaledVector(trunk(p), rest)
  })
  return cloth
}

/** Trousers and shoes: soles stay on the ground, knees and ankles go over his. */
export function refitLegs(cloth: Cloth, from: Body, to: Body) {
  cloth.at = cloth.at.map((p) => {
    const a = from.legs[p.x > 0 ? 'Left' : 'Right'], b = to.legs[p.x > 0 ? 'Left' : 'Right']
    const y = along([[0, 0], [0.11, 0.11], [a.knee.y, b.knee.y]], p.y)
    // The line down the middle of the leg, straight on above the knee.
    const line = ({ knee, foot }: typeof a, k: 'x' | 'z') => knee[k] + (foot[k] - knee[k]) * Math.min(1, Math.max(-1, (b.knee.y - y) / (b.knee.y - 0.11)))
    return new Vector3(p.x - line(a, 'x') + line(b, 'x'), y, p.z - line(a, 'z') + line(b, 'z'))
  })
  return cloth
}

/**
 * Trousers end where the tunic they were modelled with began. This goes on
 * upwards with what is below, as in a mirror, so they reach under any hem.
 */
export function longer(legs: Cloth, height: number, by: number) {
  const below = clip(legs, (p) => height - p.y), band = clip(below, (p) => p.y - (height - by)), out = below.copy()
  const middle = (y: number, left: boolean) => {
    const c = new Vector3()
    let n = 0
    for (const p of band.at) if (p.x > 0 === left && Math.abs(p.y - y) < 0.02) { c.add(p); n++ }
    return n ? c.divideScalar(n) : undefined
  }
  const lines = [false, true].map((left) => {
    const top = middle(height - 0.01, left)!, low = middle(height - by * 0.6, left)!
    return { top, slope: top.clone().sub(low).divideScalar(top.y - low.y) }
  })
  const up = band.copy()
  up.at = band.at.map((p, i) => {
    const left = p.x > 0, d = height - p.y, { top, slope } = lines[+left]!, was = middle(p.y, left) ?? top
    const share = Math.min(1, d / 0.03), narrower = 1 - 0.18 * Math.min(1, d / by)
    const centre = top.clone().addScaledVector(slope, d)
    // Its own shape at the cut, then round its own middle line.
    const x = centre.x + (p.x - was.x) * narrower, z = centre.z + (p.z - was.z) * narrower
    up.weights[i] = up.weights[i]!.map((w, k) => w * (1 - 0.5 * Math.min(1, d / by)) + (joints[k] === 'Hips' ? 0.5 * Math.min(1, d / by) : 0))
    return new Vector3(p.x + (x - p.x) * share, height + d, p.z + (z - p.z) * share)
  })
  for (let t = 0; t < up.index.length; t += 3) [up.index[t], up.index[t + 1]] = [up.index[t + 1]!, up.index[t]!]
  return { all: out.append(up), top: up }
}

// --- Rays ------------------------------------------------------------------

export function solid(cloth: Cloth, cell = 0.04) {
  const cells = new Map<string, number[]>(), box = new Vector3(), key = (x: number, y: number, z: number) => x + ',' + y + ',' + z
  const low = new Vector3(), high = new Vector3()
  for (let t = 0; t < cloth.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => cloth.at[cloth.index[t + k]!]!) as [Vector3, Vector3, Vector3]
    low.copy(a).min(b).min(c).divideScalar(cell).floor()
    high.copy(a).max(b).max(c).divideScalar(cell).floor()
    for (let x = low.x; x <= high.x; x++) for (let y = low.y; y <= high.y; y++) for (let z = low.z; z <= high.z; z++) {
      const k = key(x, y, z)
      cells.set(k, [...(cells.get(k) ?? []), t])
    }
  }
  const corner = (t: number) => [0, 1, 2].map((k) => cloth.at[cloth.index[t + k]!]!) as [Vector3, Vector3, Vector3]
  const triangle = new Triangle(), hit = new Vector3()
  return {
    /** Metres to every hit from `from` towards `way`, nearest first. */
    hits(from: Vector3, way: Vector3, far: number) {
      const ray = new Ray(from, way), seen = new Set<number>(), out: number[] = []
      for (let d = 0; d <= far + cell; d += cell * 0.45) {
        box.copy(from).addScaledVector(way, Math.min(d, far)).divideScalar(cell).floor()
        for (const t of cells.get(key(box.x, box.y, box.z)) ?? []) {
          if (seen.has(t)) continue
          seen.add(t)
          const p = ray.intersectTriangle(...corner(t), false, hit)
          if (p && p.distanceTo(from) <= far) out.push(p.distanceTo(from))
        }
      }
      return out.sort((a, b) => a - b)
    },
    /** The nearest place on it within `reach`. */
    nearest(p: Vector3, reach = 0.12) {
      let best = reach, found: { at: Vector3; triangle: number; far: number } | undefined
      const n = Math.ceil(reach / cell)
      box.copy(p).divideScalar(cell).floor()
      const { x, y, z } = box, seen = new Set<number>()
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) for (const t of cells.get(key(x + i, y + j, z + k)) ?? []) {
        if (seen.has(t)) continue
        seen.add(t)
        triangle.set(...corner(t)).closestPointToPoint(p, hit)
        const far = hit.distanceTo(p)
        if (far < best) { best = far; found = { at: hit.clone(), triangle: t, far } }
      }
      return found
    },
  }
}

/** The line inside him that a place on his chest or arms is outside of. */
export function core({ arms }: Body) {
  const line = (a: Vector3, b: Vector3) => (p: Vector3) => {
    const d = b.clone().sub(a)
    return a.clone().addScaledVector(d, Math.min(1, Math.max(0, p.clone().sub(a).dot(d) / d.lengthSq())))
  }
  const chest = new Vector3(0, 1.36, 0.01), waist = new Vector3(0, 0.95, 0.01), neck = new Vector3(0, 1.62, 0.03)
  const lines = [line(waist, chest), line(chest, neck), ...(['Left', 'Right'] as const).flatMap((side) => {
    const s = arms[side].shoulder.clone().add(new Vector3(0, -0.045, 0.01))
    return [line(chest, s), line(s, arms[side].elbow), line(arms[side].elbow, arms[side].wrist)]
  })]
  return (p: Vector3) => lines.map((f) => f(p)).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0]!
}

/**
 * How far each vertex of `cloth` has to go in to lie `gap` under `cover`,
 * evened out so that it does not crease at the edge of it. What is `outside`,
 * by its place and how far it stands over that, may stay there.
 */
export function under(cloth: Cloth, cover: Cloth, inside: (p: Vector3) => Vector3, gap: number, low = 0.9, passes = 6, outside?: (p: Vector3, over: number) => boolean) {
  const over = solid(cover), weld = cloth.weld(), move = new Map<number, Vector3>()
  cloth.at.forEach((p, i) => {
    if (weld[i] !== i || p.y < low) return
    const from = inside(p), way = p.clone().sub(from), out = way.length()
    if (out < 0.01) return
    const hit = over.hits(from, way.normalize(), out + gap)[0]
    if (hit !== undefined && !outside?.(p, out - hit)) move.set(i, way.multiplyScalar(Math.max(-out * 0.75, hit - gap - out)))
  })
  const near = new Map<number, Set<number>>()
  for (let t = 0; t < cloth.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[cloth.index[t + k]!]!, b = weld[cloth.index[t + ((k + 1) % 3)]!]!
    near.set(a, (near.get(a) ?? new Set()).add(b))
    near.set(b, (near.get(b) ?? new Set()).add(a))
  }
  let all = new Map(move)
  for (let pass = 0; pass < passes; pass++) {
    const next = new Map<number, Vector3>()
    for (const [i, others] of near) {
      const mean = new Vector3()
      let some = false
      for (const o of others) { const m = all.get(o); if (m) { mean.add(m); some = true } }
      const own = move.get(i), was = all.get(i)
      if (!some && !was) continue
      mean.divideScalar(others.size).lerp(was ?? new Vector3(), 0.4)
      // Never less than it needs.
      next.set(i, own && mean.length() < own.length() ? own.clone() : mean)
    }
    all = next
  }
  return cloth.at.map((_, i) => all.get(weld[i]!)?.clone() ?? new Vector3())
}

/** Evens out `value` over the cloth where `free` says so. */
export function relax(cloth: Cloth, passes: number, free: (i: number) => number, after?: (p: Vector3, i: number, pass: number) => void) {
  const weld = cloth.weld(), near = new Map<number, Set<number>>()
  for (let t = 0; t < cloth.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[cloth.index[t + k]!]!, b = weld[cloth.index[t + ((k + 1) % 3)]!]!
    if (a === b) continue
    near.set(a, (near.get(a) ?? new Set()).add(b))
    near.set(b, (near.get(b) ?? new Set()).add(a))
  }
  const rates = new Map([...near.keys()].map((i) => [i, free(i)]))
  for (let pass = 0; pass < passes; pass++) for (const [i, others] of near) {
    const rate = rates.get(i)!
    if (!rate) continue
    const mean = new Vector3(), weights = new Float32Array(J)
    for (const o of others) {
      mean.addScaledVector(cloth.at[o]!, 1 / others.size)
      for (let k = 0; k < J; k++) weights[k]! += cloth.weights[o]![k]! / others.size
    }
    cloth.at[i]!.lerp(mean, rate)
    for (let k = 0; k < J; k++) cloth.weights[i]![k]! += (weights[k]! - cloth.weights[i]![k]!) * rate
    after?.(cloth.at[i]!, i, pass)
  }
  cloth.at.forEach((p, i) => { if (weld[i] !== i) { p.copy(cloth.at[weld[i]!]!); cloth.weights[i] = cloth.weights[weld[i]!]!.slice() } })
  return cloth
}
