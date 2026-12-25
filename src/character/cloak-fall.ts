// The long part of a cloak. It is one cloth with what lies over his shoulders:
// it goes on from the line behind where that ends (`fall` in
// garment-traveller.glb), and falls from there over whatever he has on. This is
// how it hangs at rest; cloth-motion.ts moves it.
import { BufferGeometry, Float32BufferAttribute, MathUtils, SkinnedMesh, Uint16BufferAttribute, Vector3, type Material } from 'three'
import { gap, rigCloth, slope } from './cloth-motion.ts'
import type { Weights } from './outside.ts'
import { between, heaviest } from './straps.ts'
import { along, backbone, type Feeler } from './under-cloak.ts'

const { clamp, lerp, smoothstep } = MathUtils
/** Columns across it and rows down it. */
const cols = 72, rows = 52
const up = new Vector3(0, 1, 0)

/** How it is cut, in metres; `u` goes from −1 at his right side to 1 at his left. */
export interface Cut {
  /** How high above the ground the hem is. */
  hem: (u: number) => number
  /** Half its breadth there. */
  wide: number
  /** How deep its folds are there. */
  folds: number
  /** How far the hem hangs to his left. */
  aslant?: number
}

/** A cloth over `walls`, one under the other `down` metres on: straight from each it rests on to the next, and plumb from the last. */
export function falling(walls: ArrayLike<number>, down: ArrayLike<number>) {
  const out = Float64Array.from(walls)
  for (let from = 0; from < out.length - 1;) {
    let next = out.length - 1, steep = 0
    for (let j = from + 1; j < out.length; j++) {
      const slope = (walls[j]! - out[from]!) / (down[j]! - down[from]!)
      if (slope > steep) { steep = slope; next = j }
    }
    for (let j = from + 1; j <= next; j++) out[j] = out[from]! + steep * (down[j]! - down[from]!)
    from = next
  }
  return out
}

/** The folds at `u`, `t` of the way down: how far out the cloth stands, 0 to 1, and which way it leans there. */
function fold(u: number, t: number) {
  const run = Math.PI * (6.4 * u + 0.6 * Math.sin(2.3 * u + 0.8) + 0.32 * Math.sin(5.1 * u + 2.2) + 0.35 * t * Math.sin(3.1 * u + 0.4))
  const big = 0.68 + 0.32 * Math.sin(3.7 * u + 1.3), small = 0.22 * smoothstep(t, 0.3, 0.9)
  const out = (0.5 + 0.5 * Math.cos(run)) * big + (0.5 + 0.5 * Math.cos(2.13 * run + 1)) * small
  return { out: out / 1.2, lean: Math.sin(run) * big }
}

interface Place { at: Vector3; out: Vector3; weights: Weights }
/** The line it falls from, from his right to his left. */
function lineOf({ attributes: { position, normal, uv, skinIndex, skinWeight } }: BufferGeometry) {
  const line: (Place & { along: number })[] = []
  for (let i = 0; i < position!.count; i++) {
    if (uv!.getY(i) > 0.5) continue
    const weights = new Map<number, number>()
    for (let k = 0; k < 4; k++) { const bone = skinIndex!.getComponent(i, k); weights.set(bone, (weights.get(bone) ?? 0) + skinWeight!.getComponent(i, k)) }
    line.push({ along: uv!.getX(i), at: new Vector3().fromBufferAttribute(position!, i), out: new Vector3().fromBufferAttribute(normal!, i), weights })
  }
  line.sort((a, b) => a.along - b.along)
  let long = 0
  line.forEach((place, i) => { place.along = i ? (long += place.at.distanceTo(line[i - 1]!.at)) : 0 })
  /** At `u`, −1 to 1. */
  return (u: number): Place => {
    const far = ((u + 1) / 2) * long, next = Math.max(1, line.findIndex(({ along }) => along >= far - 1e-9)), a = line[next - 1]!, b = line[next]!
    const t = clamp((far - a.along) / (b.along - a.along || 1), 0, 1)
    return { at: a.at.clone().lerp(b.at, t), out: a.out.clone().lerp(b.out, t).normalize(), weights: between(a.weights, b.weights, t) }
  }
}

const grid = (i: number, j: number) => j * (cols + 1) + i

/** For every corner of the cloth `at`: how far it is to the nearer side and down along that, then the same for the hem, measured on the cloth. */
function edges(at: readonly Vector3[]) {
  const out = new Float32Array(at.length * 4), far = (a: number, b: number) => at[a]!.distanceTo(at[b]!)
  const aside = new Float64Array(at.length), left = aside.slice(), down = aside.slice(), round = new Float64Array(cols + 1)
  for (let j = 0; j <= rows; j++) {
    for (let i = 1; i <= cols; i++) aside[grid(i, j)] = aside[grid(i - 1, j)]! + far(grid(i - 1, j), grid(i, j))
    const whole = aside[grid(cols, j)]!
    for (let i = 0; i <= cols; i++) aside[grid(i, j)] = Math.min(aside[grid(i, j)]!, whole - aside[grid(i, j)]!)
  }
  for (let i = 0; i <= cols; i++) {
    for (let j = 1; j <= rows; j++) down[grid(i, j)] = down[grid(i, j - 1)]! + far(grid(i, j - 1), grid(i, j))
    for (let j = rows - 1; j >= 0; j--) left[grid(i, j)] = left[grid(i, j + 1)]! + far(grid(i, j), grid(i, j + 1))
  }
  // Along the hem from the side that is nearer, on from where that ends.
  const half = cols / 2
  for (const way of [1, -1]) {
    const from = way > 0 ? 0 : cols
    round[from] = down[grid(from, rows)]!
    for (let n = 1; n < half + +(way > 0); n++) round[from + way * n] = round[from + way * (n - 1)]! + far(grid(from + way * (n - 1), rows), grid(from + way * n, rows))
  }
  for (let i = 0; i <= cols; i++) {
    const on = i < half ? i + 1 : i - 1, [p, q] = [at[grid(i, rows)]!, at[grid(on, rows)]!], steep = Math.atan2(q.y - p.y, Math.abs(q.x - p.x))
    for (let j = 0; j <= rows; j++) {
      const v = grid(i, j)
      out.set([aside[v]!, down[v]!, left[v]! * Math.cos(steep), round[i]! + left[v]! * Math.sin(steep)], v * 4)
    }
  }
  return out
}

/**
 * Hangs it on `body` from `line`, over what he has on. For the shader every
 * corner has `sewn`, how far it is from the edges, and `made`, where it is at
 * rest and how deep in a fold.
 */
export function fall(body: SkinnedMesh, line: BufferGeometry, under: Feeler, cut: Cut, material: Material) {
  const bones = backbone(body)
  if (bones.includes(-1)) return
  under.stand()
  const from = lineOf(line), tops = Array.from({ length: cols + 1 }, (_, i) => from((2 * i) / cols - 1)), count = (cols + 1) * (rows + 1)
  const at = Array.from({ length: count }, () => new Vector3()), rest = new Float32Array(count), hang = rest.slice(), made = new Float32Array(count * 4)
  tops.forEach((top, i) => {
    const u = (2 * i) / cols - 1, hem = cut.hem(u), long = top.at.y - hem, down = Array.from({ length: rows + 1 }, (_, j) => (long * j) / rows)
    let most = -top.at.z
    const wall = down.map((far, j) => {
      const t = j / rows, x = lerp(top.at.x, u * cut.wide, smoothstep(t, 0, 0.45)) + (cut.aslant ?? 0) * t, y = top.at.y - far
      at[grid(i, j)]!.set(x, y, 0)
      if (!j) return most
      most += (slope(far) * long) / rows
      return Math.min(under.depth(x, y) + gap, most)
    })
    falling(wall, down).forEach((z, j) => { rest[grid(i, j)] = wall[j]!; hang[grid(i, j)] = z })
  })
  // Neighbours come along, so that it does not follow every bump.
  for (let pass = 0; pass < 24; pass++) {
    const was = hang.slice()
    for (let j = 1; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const [left, right, above, below] = [was[grid(Math.max(0, i - 1), j)]!, was[grid(Math.min(cols, i + 1), j)]!, was[grid(i, j - 1)]!, was[grid(i, Math.min(rows, j + 1))]!]
      hang[grid(i, j)] = Math.max(rest[grid(i, j)]!, (left + right + above + below) / 4)
    }
  }
  const joints: number[] = [], shares: number[] = [], index: number[] = []
  const carry = (weights: Weights) => {
    const four = heaviest(weights)
    for (let n = 0; n < 4; n++) { joints.push(four[n]?.[0] ?? 0); shares.push(four[n]?.[1] ?? 0) }
  }
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = grid(i, j), p = at[v]!, t = j / rows, u = (2 * i) / cols - 1, { out, lean } = fold(u, t), top = tops[i]!, down = top.at.y - p.y
    const depth = smoothstep(down, 0.02, 0.3) * 0.4 + 0.6 * t, free = 0.6 + 0.4 * Math.abs(u)
    p.z = -hang[v]! - cut.folds * depth * free * out
    p.x += 0.2 * cut.folds * depth * free * lean
    made.set([p.x, p.y, p.z, depth * (1 - out)], v * 4)
    // From what the cloth on his shoulders follows to his back and hips.
    const [k, on] = along(p.y)
    carry(between(top.weights, new Map([[bones[k]!, 1 - on], [bones[k + 1]!, on]]), smoothstep(down, 0, 0.24)))
    if (i && j) index.push(v - cols - 2, v - cols - 1, v, v - cols - 2, v, v - 1)
  }
  const sewn = [...edges(at)], seen = [...made]
  // In under what it is sewn to, so that there is no gap between them.
  tops.forEach((top, i) => {
    const v = at.push(up.clone().addScaledVector(top.out, -top.out.y).multiplyScalar(0.012).addScaledVector(top.out, -0.004).add(top.at)) - 1
    sewn.push(...sewn.slice(i * 4, i * 4 + 4))
    seen.push(...at[v]!.toArray(), 0)
    carry(top.weights)
    if (i) index.push(v - 1, v, i, v - 1, i, i - 1)
  })
  const geometry = new BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position', new Float32BufferAttribute(at.flatMap((p) => p.toArray()), 3))
  geometry.setAttribute('sewn', new Float32BufferAttribute(sewn, 4))
  geometry.setAttribute('made', new Float32BufferAttribute(seen, 4))
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(shares, 4))
  const panel = new SkinnedMesh(geometry, material)
  panel.bind(body.skeleton, body.bindMatrix)
  panel.castShadow = panel.receiveShadow = true
  panel.name = 'traveller:cloak'
  panel.layers.mask = body.layers.mask
  // Skinned bounds follow the bind pose, not the animation.
  panel.frustumCulled = false
  rigCloth(panel, rows, cols, { under, seam: tops.map(({ out }) => out) })
  body.add(panel)
  return panel
}
