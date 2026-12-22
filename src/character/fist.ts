// A hand that closes round a shaft. The figures' skeletons end at the wrist,
// so the fingers are bent in the mesh: they roll round the shaft, the thumb
// comes across in front of them. The hand is measured first, because no two
// models rest with their hands turned or cupped alike.
import { BufferGeometry, Float32BufferAttribute, MathUtils, Matrix3, Matrix4, Quaternion, SkinnedMesh, Uint16BufferAttribute, Vector3, type Object3D } from 'three'

export type Side = 'Right' | 'Left'
/** Where a shaft lies in a closed hand, in metres in the hand bone's frame. */
export interface Hold {
  centre: Vector3
  /** Along the shaft, out of the fist on the thumb's side. */
  along: Vector3
  /** Square to it, the way the knuckles point. */
  ahead: Vector3
}
interface HandPoint { mesh: number; i: number; weight: number; at: Vector3; normal: Vector3 }
type Edge = readonly [number, number]

const quantile = (values: number[], q: number) => values.sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(q * values.length))]!
const { smoothstep } = MathUtils

/**
 * Splits the long edges of the hands in two, twice over, so that a finger of
 * few triangles can still go round. Whether an edge is split depends on
 * nothing but its own ends, so the skin stays closed.
 */
function finer(mesh: SkinnedMesh, longest = 0.008): BufferGeometry {
  const { geometry, skeleton } = mesh
  const hands = skeleton.bones.flatMap((b, i) => (/(Right|Left)Hand$/.test(b.name) ? [i] : []))
  const size = hands.length ? skeleton.bones[hands[0]!]!.getWorldScale(new Vector3()).x : 1
  const frame = hands.length ? new Matrix4().multiplyMatrices(skeleton.boneInverses[hands[0]!]!, mesh.bindMatrix) : new Matrix4()
  const names = Object.keys(geometry.attributes)
  const lists = names.map((name) => {
    const a = geometry.attributes[name]!, data = new Array<number>(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) data[i * a.itemSize + k] = a.getComponent(i, k)
    return { name, data, size: a.itemSize, whole: name === 'skinIndex' }
  })
  let index = Array.from(geometry.index?.array ?? { length: geometry.attributes.position!.count }, (v, i) => (geometry.index ? v : i) as number)
  const [spots, joints, weights] = ['position', 'skinIndex', 'skinWeight'].map((name) => lists[names.indexOf(name)]!) as [typeof lists[0], typeof lists[0], typeof lists[0]]
  const a = new Vector3(), b = new Vector3()
  const place = (out: Vector3, i: number) => out.fromArray(spots.data, i * 3).applyMatrix4(frame).multiplyScalar(size)
  const holder = (i: number) => {
    for (let k = 0; k < 4; k++) if (weights.data[i * 4 + k]! > 0.97) return hands.includes(joints.data[i * 4 + k]!) ? joints.data[i * 4 + k]! : -1
    return -1
  }
  for (let pass = 0; pass < 2; pass++) {
    const middles = new Map<string, number>(), next: number[] = []
    const middle = (i: number, j: number) => {
      const key = i < j ? i + ',' + j : j + ',' + i, known = middles.get(key)
      if (known !== undefined) return known
      const bone = holder(i)
      let made = -1
      if (bone >= 0 && bone === holder(j) && place(a, i).distanceTo(place(b, j)) > longest) {
        made = spots.data.length / 3
        for (const list of lists)
          for (let k = 0; k < list.size; k++) {
            const [p, q] = [list.data[i * list.size + k]!, list.data[j * list.size + k]!]
            list.data.push(list.whole || list === weights ? p : (p + q) / 2)
          }
      }
      middles.set(key, made)
      return made
    }
    for (let t = 0; t < index.length; t += 3) {
      const c = [index[t]!, index[t + 1]!, index[t + 2]!] as const
      const m = [middle(c[0], c[1]), middle(c[1], c[2]), middle(c[2], c[0])] as const
      const split = m.filter((v) => v >= 0).length
      if (split === 3) next.push(c[0], m[0], m[2], m[0], c[1], m[1], m[2], m[1], c[2], m[0], m[1], m[2])
      else if (!split) next.push(...c)
      else for (let k = 0; k < 3; k++) {
        const [p, q, r] = [c[k]!, c[(k + 1) % 3]!, c[(k + 2) % 3]!], [pq, qr, rp] = [m[k]!, m[(k + 1) % 3]!, m[(k + 2) % 3]!]
        if (split === 1 && pq >= 0) next.push(p, pq, r, pq, q, r)
        if (split === 2 && rp < 0) next.push(p, pq, r, pq, qr, r, pq, q, qr)
      }
    }
    index = next
  }
  const made = new BufferGeometry()
  for (const { name, data, size, whole } of lists) made.setAttribute(name, whole ? new Uint16BufferAttribute(data, size) : new Float32BufferAttribute(data, size))
  made.setIndex(index)
  made.boundingBox = geometry.boundingBox
  made.boundingSphere = geometry.boundingSphere
  return made
}

/** The hand's own points, in metres in the frame of its bone at rest. */
function handPoints(meshes: readonly Pick<SkinnedMesh, 'geometry' | 'skeleton' | 'bindMatrix'>[], side: Side) {
  const points: HandPoint[] = [], back: Matrix4[] = [], edges: Edge[] = []
  meshes.forEach((mesh, m) => {
    const { geometry, skeleton, bindMatrix } = mesh
    const bone = skeleton.bones.findIndex((b) => b.name === `mixamorig${side}Hand`)
    if (bone < 0) return
    const size = skeleton.bones[bone]!.getWorldScale(new Vector3()).x
    const local = new Matrix4().multiplyMatrices(skeleton.boneInverses[bone]!, bindMatrix).premultiply(new Matrix4().makeScale(size, size, size))
    const turn = new Matrix3().getNormalMatrix(local)
    back[m] = local.clone().invert()
    const { position, normal, skinIndex, skinWeight } = geometry.attributes
    const own = new Map<number, number>()
    for (let i = 0; i < position!.count; i++) {
      let weight = 0
      for (let k = 0; k < 4; k++) if (skinIndex!.getComponent(i, k) === bone) weight += skinWeight!.getComponent(i, k)
      if (weight < 0.45) continue
      own.set(i, points.length)
      points.push({
        mesh: m, i, weight,
        at: new Vector3().fromBufferAttribute(position!, i).applyMatrix4(local),
        normal: normal ? new Vector3().fromBufferAttribute(normal, i).applyMatrix3(turn).normalize() : new Vector3(0, 0, 1),
      })
    }
    const index = geometry.index!.array
    for (let t = 0; t < index.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const p = own.get(index[t + k]!), q = own.get(index[t + ((k + 1) % 3)]!)
        if (p !== undefined && q !== undefined) edges.push([p, q])
      }
  })
  return { points, back, edges }
}

/**
 * The thumb: what hangs together above the crook of the hand and is not the
 * fingers. `at` has each point's place across (x) and along (y) the hand.
 */
function thumbOf(at: readonly { u: number; v: number }[], points: HandPoint[], edges: readonly Edge[], long: number) {
  // Points on both sides of a seam in the texture are one place.
  const places = new Map<string, number>()
  const place = points.map((p, i) => {
    const key = p.at.toArray().map((x) => Math.round(x * 1e4)).join()
    if (!places.has(key)) places.set(key, i)
    return places.get(key)!
  })
  let found: { points: Set<number>; crook: number } | undefined
  for (let crook = 0.66; crook > 0.34; crook -= 0.02) {
    const parent = place.slice()
    const top = (i: number): number => (parent[i] === i ? i : (parent[i] = top(parent[i]!)))
    for (const [p, q] of edges) if (at[p]!.v > crook * long && at[q]!.v > crook * long) parent[top(place[p]!)] = top(place[q]!)
    const parts = new Map<number, number[]>()
    at.forEach((q, i) => {
      if (q.v <= crook * long) return
      const key = top(place[i]!)
      if (!parts.has(key)) parts.set(key, [])
      parts.get(key)!.push(i)
    })
    const across = (part: number[]) => part.reduce((sum, i) => sum + at[i]!.u, 0) / part.length
    const whole = [...parts.values()].filter((part) => part.length > 5).sort((p, q) => across(q) - across(p))
    const first = whole[0]
    if (first && whole.length > 1 && Math.max(...first.map((i) => at[i]!.v)) < long * 0.86) found = { points: new Set(first), crook: crook * long }
    else if (found) break
  }
  return found
}

/**
 * Bends the points of one hand round a shaft of `radius`, in place. `u` runs
 * toward the thumb, `v` toward the fingertips and `n` out of the back of the
 * hand.
 */
function close(points: HandPoint[], edges: readonly Edge[], side: Side, radius: number): Hold | undefined {
  if (points.length < 60) return
  const far = quantile(points.map((p) => p.at.y), 0.99)
  const tips = points.filter((p) => p.at.y > far * 0.7)
  const v = tips.reduce((sum, p) => sum.add(p.at), new Vector3()).normalize()
  // The fingers lie side by side: the long way across them is `u`.
  let [xx, xz, zz] = [0, 0, 0]
  const middle = tips.reduce((sum, p) => sum.add(p.at), new Vector3()).divideScalar(tips.length)
  for (const { at } of tips) {
    const x = at.x - middle.x, z = at.z - middle.z
    xx += x * x, xz += x * z, zz += z * z
  }
  const angle = 0.5 * Math.atan2(2 * xz, xx - zz)
  const u = new Vector3(Math.cos(angle), 0, Math.sin(angle))
  u.addScaledVector(v, -u.dot(v)).normalize()
  // Most rigs have the thumb at -x on the right hand, but they were fitted
  // automatically: where it clearly stands out on the other side, it is there.
  const beyond = (part: HandPoint[], way: number) => quantile(part.map((p) => p.at.dot(u) * way), 0.98)
  const low = points.filter((p) => p.at.y > far * 0.3 && p.at.y < far * 0.62)
  const lean = beyond(low, 1) - beyond(tips, 1) - beyond(low, -1) + beyond(tips, -1)
  if (lean + 0.02 * (side === 'Right' ? -u.x : u.x) < 0) u.negate()
  const n = new Vector3().crossVectors(u, v)
  if (side === 'Right') n.negate()

  const flat = points.map((p) => ({ p, u: p.at.dot(u), v: p.at.dot(v), n: p.at.dot(n) }))
  const long = quantile(flat.map((q) => q.v), 0.995)
  const fingers = flat.filter((q) => q.v > long * 0.72).map((q) => q.u)
  const edge = quantile(fingers, 0.98), outer = quantile(fingers, 0.02)
  const thumb = thumbOf(flat, points, edges, long)
  const loose = flat.map((_, i) => !!thumb?.points.has(i))
  // The knuckles, lower toward the little finger, so the shaft lies aslant.
  const slant = 0.3
  const knuckle = (at: number) => long * 0.53 - slant * (edge - at)
  // How deep each finger lies, by its width and length: the relaxed curl that
  // the model has is taken out before the fingers are rolled up.
  const columns = 6, rows = 12
  const cell = (q: { u: number; v: number }) => [
    MathUtils.clamp(((q.u - outer) / (edge - outer)) * columns - 0.5, 0, columns - 1.001),
    MathUtils.clamp((q.v / long) * rows - 0.5, 0, rows - 1.001),
  ] as const
  const front = new Array<number>(columns * rows).fill(Infinity), back = new Array<number>(columns * rows).fill(-Infinity)
  for (const [i, q] of flat.entries()) {
    if (loose[i]) continue
    const [c, r] = cell(q), k = Math.round(r) * columns + Math.round(c)
    front[k] = Math.min(front[k]!, q.n), back[k] = Math.max(back[k]!, q.n)
  }
  // An empty cell (past a short finger) takes after the one before it.
  for (let k = columns; k < front.length; k++) if (front[k] === Infinity) front[k] = front[k - columns]!, back[k] = back[k - columns]!
  const depth = (q: { u: number; v: number }) => {
    const [c, r] = cell(q), i = Math.floor(c), j = Math.floor(r)
    const mid = (a: number, b: number) => {
      const k = Math.min(rows - 1, b) * columns + Math.min(columns - 1, a)
      return Number.isFinite(front[k]!) ? (front[k]! + back[k]!) / 2 : 0
    }
    return MathUtils.lerp(MathUtils.lerp(mid(i, j), mid(i + 1, j), c - i), MathUtils.lerp(mid(i, j + 1), mid(i + 1, j + 1), c - i), r - j)
  }
  const palm = quantile(flat.filter((q, i) => !loose[i] && q.v > long * 0.36 && q.v < long * 0.52).map((q) => q.n), 0.12)
  const thick = 0.0165, centre = palm - radius
  // The finger's middle runs round the shaft at this distance.
  const bend = radius + thick / 2

  // The thumb: from its root to its tip, then across the fingers.
  const own = new Vector3(), middleOf = (part: typeof flat) => part.reduce((sum, q) => sum.add(own.set(q.u, q.v, q.n)), new Vector3()).divideScalar(Math.max(1, part.length))
  const free = flat.filter((_, i) => loose[i])
  const neck = middleOf(free.filter((q) => q.v < (thumb?.crook ?? 0) + 0.014))
  const base = new Vector3(Math.min(neck.x - 0.004, edge + 0.012), long * 0.27, MathUtils.lerp(neck.z, palm + 0.012, 0.5))
  const tip = free.reduce((best, q) => (Math.hypot(q.u - base.x, q.v - base.y) > Math.hypot(best.u - base.x, best.v - base.y) ? q : best), free[0] ?? { u: edge + 0.02, v: long * 0.6, n: palm, p: points[0]! })
  const reach = new Vector3(tip.u, tip.v, tip.n).sub(base), length = reach.length()
  reach.divideScalar(length)
  const goal = new Vector3(edge - 0.02, long * 0.5, centre - bend - thick * 0.9).sub(base).normalize()
  const swing = new Quaternion().setFromUnitVectors(reach, goal), part = new Quaternion(), none = new Quaternion()
  const bones = Array.from({ length: 13 }, () => new Vector3().copy(base))
  const turned = (s: number) => part.slerpQuaternions(none, swing, smoothstep(s, -0.1, 0.62) * 1.12)
  for (let k = 1; k < 13; k++) bones[k]!.copy(bones[k - 1]!).addScaledVector(reach.clone().applyQuaternion(turned((k - 0.5) / 12)), length / 12)

  const at = new Vector3(), normal = new Vector3(), was = new Vector3()
  for (const [i, q] of flat.entries()) {
    const { p } = q
    at.set(q.u, q.v, q.n)
    normal.set(p.normal.dot(u), p.normal.dot(v), p.normal.dot(n))
    was.copy(at)
    const along = MathUtils.clamp(own.copy(at).sub(base).dot(reach) / length, 0, 1)
    own.addScaledVector(reach, -along * length)
    // Below the crook the ball of the thumb goes with it, less and less.
    const mine = !thumb ? 0 : loose[i] ? 1 : q.v < thumb.crook + 0.004 ? 1 - smoothstep(Math.hypot(own.x, own.y), 0.012, 0.03) : 0
    const s = q.v - knuckle(q.u)
    if (mine > 0) {
      const k = Math.min(11, Math.floor(along * 12)), spin = turned(along)
      own.applyQuaternion(spin)
      at.copy(bones[k]!).lerp(bones[k + 1]!, along * 12 - k).add(own)
      at.lerp(was, 1 - mine)
      own.copy(normal).applyQuaternion(spin)
      normal.lerp(own, mine).normalize()
    } else if (s > -0.012) {
      const level = MathUtils.lerp(q.n, palm + thick / 2 + (q.n - depth(q)), smoothstep(s, -0.012, 0.012))
      const round = Math.max(0, s) / bend, out = level - centre
      at.set(q.u + (MathUtils.lerp(outer, edge, 0.5) - q.u) * 0.12 * Math.min(1, round / 2),
        knuckle(q.u) + Math.min(0, s) + out * Math.sin(round), s > 0 ? centre + out * Math.cos(round) : level)
      const [cos, sin] = [Math.cos(round), Math.sin(round)]
      normal.set(normal.x, normal.y * cos + normal.z * sin, normal.z * cos - normal.y * sin)
    }
    const share = smoothstep(p.weight, 0.45, 0.8)
    at.lerp(was, 1 - share)
    p.at.set(0, 0, 0).addScaledVector(u, at.x).addScaledVector(v, at.y).addScaledVector(n, at.z)
    p.normal.set(0, 0, 0).addScaledVector(u, normal.x).addScaledVector(v, normal.y).addScaledVector(n, normal.z)
  }
  const mid = MathUtils.lerp(outer, edge, 0.5)
  const along = u.clone().addScaledVector(v, slant).normalize()
  return {
    centre: new Vector3().addScaledVector(u, mid).addScaledVector(v, knuckle(mid)).addScaledVector(n, centre),
    along, ahead: v.clone().addScaledVector(along, -v.dot(along)).normalize(),
  }
}

/**
 * Prepares closed hands for a figure: each side with the radius of the shaft
 * it goes round. `closed` puts them on or takes them off.
 */
export function fists(root: Object3D, sides: Partial<Record<Side, number>>) {
  const meshes: SkinnedMesh[] = []
  root.updateWorldMatrix(true, true)
  root.traverse((node) => void (node instanceof SkinnedMesh && meshes.push(node)))
  const open = meshes.map((mesh) => mesh.geometry)
  const shut = meshes.map((mesh) => finer(mesh))
  const holds: Partial<Record<Side, Hold>> = {}
  for (const [side, radius] of Object.entries(sides) as [Side, number][]) {
    const { points, back, edges } = handPoints(shut.map((geometry, m) => ({ geometry, skeleton: meshes[m]!.skeleton, bindMatrix: meshes[m]!.bindMatrix })), side)
    const hold = close(points, edges, side, radius)
    if (!hold) continue
    holds[side] = hold
    const turn = back.map((m) => new Matrix3().getNormalMatrix(m))
    for (const { mesh, i, at, normal } of points) {
      at.applyMatrix4(back[mesh]!)
      normal.applyMatrix3(turn[mesh]!).normalize()
      shut[mesh]!.attributes.position!.setXYZ(i, at.x, at.y, at.z)
      shut[mesh]!.attributes.normal?.setXYZ(i, normal.x, normal.y, normal.z)
    }
  }
  return {
    holds,
    closed: (on: boolean) => meshes.forEach((mesh, m) => { mesh.geometry = (on ? shut : open)[m]! }),
  }
}
