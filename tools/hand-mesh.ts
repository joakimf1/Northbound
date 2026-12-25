// The hands of a packed figure, taken out of its GLB for tools/rig-hands.ts:
// welded points, triangles and weights in metres in the hand bone's own frame
// (fingers along +y, the back of the hand toward +z).
import { NodeIO, type Document, type Node, type Primitive } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { Matrix3, Matrix4, Vector3 } from 'three'

export type Side = 'Right' | 'Left'
export const sides: readonly Side[] = ['Right', 'Left']

export async function files() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  return new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
}

/** A name without the rig's prefix. */
export const plain = (node: Node) => node.getName().replace(/^mixamorig:?/, '')

/** The figure's skinned mesh and its joints. */
export function body(doc: Document) {
  const root = doc.getRoot(), skin = root.listSkins()[0]!
  const node = root.listNodes().find((n) => n.getSkin() === skin)!
  return { skin, joints: skin.listJoints(), primitives: node.getMesh()!.listPrimitives(), node }
}

/** From the mesh's own space to metres in the frame of joint `slot`. */
export function handFrame(doc: Document, slot: number) {
  const { skin, joints } = body(doc)
  const inverse = new Matrix4().fromArray(skin.getInverseBindMatrices()!.getElement(slot, new Array(16)))
  const size = new Vector3().setFromMatrixScale(new Matrix4().fromArray(joints[slot]!.getWorldMatrix())).x
  return inverse.premultiply(new Matrix4().makeScale(size, size, size))
}

export interface Hand {
  /** Points in one place, whatever seams in the texture part them. */
  spots: Vector3[]
  normals: Vector3[]
  /** How much of each spot goes with the hand. */
  held: number[]
  triangles: [number, number, number][]
  /** The mesh's own vertices of each spot. */
  own: { primitive: Primitive; vertex: number }[][]
}

export function handOf(doc: Document, side: Side, least = 0.02): Hand | undefined {
  const { joints, primitives } = body(doc)
  const slot = joints.findIndex((n) => plain(n) === side + 'Hand')
  if (slot < 0) return
  const frame = handFrame(doc, slot), turn = new Matrix3().getNormalMatrix(frame)
  const hand: Hand = { spots: [], normals: [], held: [], triangles: [], own: [] }
  const places = new Map<string, number>()
  const at = new Vector3(), way = new Vector3(), four = [0, 0, 0, 0], parts = [0, 0, 0, 0]
  for (const primitive of primitives) {
    const [position, normal, joint, weight] = ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0'].map((name) => primitive.getAttribute(name)!) as [any, any, any, any]
    const spotOf = new Map<number, number>()
    for (let i = 0; i < position.getCount(); i++) {
      joint.getElement(i, four), weight.getElement(i, parts)
      const share = four.reduce((sum, j, k) => sum + (j === slot ? parts[k]! : 0), 0)
      if (share < least) continue
      at.fromArray(position.getElement(i, [0, 0, 0])).applyMatrix4(frame)
      way.fromArray(normal.getElement(i, [0, 0, 0])).applyMatrix3(turn).normalize()
      const key = at.toArray().map((x) => Math.round(x * 2e4)).join()
      let spot = places.get(key)
      if (spot === undefined) {
        places.set(key, spot = hand.spots.length)
        hand.spots.push(at.clone()), hand.normals.push(new Vector3()), hand.held.push(share), hand.own.push([])
      }
      hand.normals[spot]!.add(way), hand.own[spot]!.push({ primitive, vertex: i })
      spotOf.set(i, spot)
    }
    const index = primitive.getIndices()!
    for (let t = 0; t < index.getCount(); t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => spotOf.get(index.getScalar(t + k)))
      if (a !== undefined && b !== undefined && c !== undefined && a !== b && b !== c && c !== a) hand.triangles.push([a, b, c])
    }
  }
  for (const n of hand.normals) n.normalize()
  return hand
}

/** The same hand on the other side: a left hand looks like a right one. */
export function mirrored(hand: Hand): Hand {
  const flip = (v: Vector3) => new Vector3(-v.x, v.y, v.z)
  return { ...hand, spots: hand.spots.map(flip), normals: hand.normals.map(flip), triangles: hand.triangles.map(([a, b, c]) => [a, c, b]) }
}

/** What stands free of the rest of the hand: a tip, how far it is free, and where it grows together with its neighbour. */
export interface Tip { spot: number; free: number; from: number; spots: Set<number> }

/** Fingers by the way over the skin from the wrist: each is a hill of that distance. */
export function tipsOf(hand: Hand, least = 0.008): Tip[] {
  const n = hand.spots.length, near = Array.from({ length: n }, () => new Map<number, number>())
  for (const t of hand.triangles)
    for (let k = 0; k < 3; k++) {
      const a = t[k]!, b = t[(k + 1) % 3]!, d = hand.spots[a]!.distanceTo(hand.spots[b]!)
      near[a]!.set(b, d), near[b]!.set(a, d)
    }
  const way = hand.spots.map((p) => (p.y < 0.03 ? Math.max(0, p.y) : Infinity)), done = new Set<number>()
  for (;;) {
    let next = -1
    for (let i = 0; i < n; i++) if (!done.has(i) && way[i]! < Infinity && (next < 0 || way[i]! < way[next]!)) next = i
    if (next < 0) break
    done.add(next)
    for (const [j, d] of near[next]!) way[j] = Math.min(way[j]!, way[next]! + d)
  }
  const order = [...done].sort((a, b) => way[b]! - way[a]!)
  const parent = new Map<number, number>(), top = (i: number): number => {
    const p = parent.get(i)!
    if (p === i) return i
    const t = top(p)
    parent.set(i, t)
    return t
  }
  const hills = new Map<number, { tip: number; spots: number[] }>(), found: Tip[] = []
  for (const i of order) {
    const roots = [...new Set([...near[i]!.keys()].filter((j) => parent.has(j)).map(top))].sort((a, b) => way[hills.get(b)!.tip]! - way[hills.get(a)!.tip]!)
    if (!roots.length) {
      parent.set(i, i), hills.set(i, { tip: i, spots: [i] })
      continue
    }
    const main = hills.get(roots[0]!)!
    for (const r of roots.slice(1)) {
      const hill = hills.get(r)!, free = way[hill.tip]! - way[i]!
      if (free > least) {
        found.push({ spot: hill.tip, free, from: way[i]!, spots: new Set(hill.spots) })
        // Where the lower one ends, its taller neighbour is free as well.
        if (!found.some((f) => f.spot === main.tip)) found.push({ spot: main.tip, free: way[main.tip]! - way[i]!, from: way[i]!, spots: new Set(main.spots) })
      }
      parent.set(r, roots[0]!)
      main.spots.push(...hill.spots)
    }
    parent.set(i, roots[0]!), main.spots.push(i)
  }
  return found
}
