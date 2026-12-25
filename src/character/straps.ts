// Leather straps on the traveller. They are made to lie on his clothes, and
// each place on one follows the bones the cloth under it does.
import {
  BufferGeometry, Color, Float32BufferAttribute, Matrix4, Quaternion, SkinnedMesh, SphereGeometry, Uint16BufferAttribute, Vector3, type Material,
} from 'three'
import type { Weights } from './outside.ts'

export const thick = .0032
const hide = new Color(0x4b3221), metal = new Color(0x9a7a45), up = new Vector3(0, 1, 0)
const stud = new SphereGeometry(.0052, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .6, 1)

/** Leather in a picture: how much of it goes to a metre, and what is across the strap; and a place of plain metal. */
export interface Picture { along: number; across: readonly [low: number, high: number]; metal: readonly [u: number, v: number] }
export interface Strap {
  path: readonly Vector3[]
  weights: readonly Weights[]
  /** Metres across it at a place on the path. */
  width: (i: number) => number
  /** The way across it there, a unit vector. Otherwise it lies on what is round the bone. */
  sides?: readonly Vector3[]
}

/** A share `t` of the way from the bones of `a` to those of `b`. */
export function between(a: Weights, b: Weights, t: number): Weights {
  const mixed = new Map([...a].map(([bone, share]) => [bone, share * (1 - t)]))
  for (const [bone, share] of b) mixed.set(bone, (mixed.get(bone) ?? 0) + share * t)
  return mixed
}

/** The four bones that count the most, for a skin, with whole shares. */
export function heaviest(weights: Weights) {
  const most = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4), whole = most.reduce((sum, [, share]) => sum + share, 0) || 1
  return most.map(([bone, share]) => [bone, share / whole] as const)
}

/** Straps and what is on them, in one mesh. */
export class Straps {
  private readonly at: number[] = []
  private readonly shades: number[] = []
  private readonly seen: number[] = []
  private readonly index: number[] = []
  private readonly joints: number[] = []
  private readonly shares: number[] = []
  private readonly picture?: Picture
  constructor(picture?: Picture) { this.picture = picture }

  private point(p: Vector3, colour: Color, shade: number, weights: Weights, [u, v]: readonly [number, number] = [0, 0]) {
    p.toArray(this.at, this.at.length)
    this.shades.push(colour.r * shade, colour.g * shade, colour.b * shade)
    this.seen.push(u, v)
    const four = heaviest(weights)
    for (let k = 0; k < 4; k++) {
      this.joints.push(four[k]?.[0] ?? 0)
      this.shares.push(four[k]?.[1] ?? 0)
    }
  }

  /** A strap, its flat side outward: rubbed on the face, dark at the edges. */
  strap({ path, weights, width, sides }: Strap) {
    const round = 16, first = this.at.length / 3, { along: often = 0, across: [low, high] = [0, 0] } = this.picture ?? {}
    const along = new Vector3(), across = new Vector3(), face = new Vector3(), p = new Vector3()
    let far = 0
    path.forEach((point, i) => {
      along.subVectors(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(0, i - 1)]!).normalize()
      if (sides) across.copy(sides[i]!)
      else across.crossVectors(along, face.set(point.x, 0, point.z).normalize())
      across.addScaledVector(along, -across.dot(along)).normalize()
      face.crossVectors(across, along)
      if (i) far += point.distanceTo(path[i - 1]!)
      for (let k = 0; k < round; k++) {
        const angle = (k / round) * Math.PI * 2, flatter = (v: number, by: number) => Math.sign(v) * Math.abs(v) ** by
        const c = flatter(Math.cos(angle), .7), s = flatter(Math.sin(angle), .35)
        p.copy(point).addScaledVector(across, c * width(i) / 2).addScaledVector(face, s * thick / 2)
        this.point(p, hide, (1.08 + .12 * Math.sin(i * 1.7 + 2.3 * c)) * (1 - .55 * Math.abs(c) ** 6), weights[i]!, [far * often, low + (high - low) * (c + 1) / 2])
        if (!i) continue
        const [a, b] = [first + i * round + k, first + i * round + (k + 1) % round]
        this.index.push(a - round, a, b, a - round, b, b - round)
      }
    })
    // Shut at the ends.
    for (const [i, turn] of [[0, 1], [path.length - 1, -1]] as const)
      for (let k = 1; k < round - 1; k++) { const e = first + i * round; this.index.push(e, e + (turn > 0 ? k : k + 1), e + (turn > 0 ? k + 1 : k)) }
  }

  /** A fitting of metal, placed by `matrix`. */
  fitting(shape: BufferGeometry, matrix: Matrix4, weights: Weights) {
    const first = this.at.length / 3, { position } = shape.attributes, p = new Vector3()
    for (let i = 0; i < position!.count; i++) this.point(p.fromBufferAttribute(position!, i).applyMatrix4(matrix), metal, 1, weights, this.picture?.metal)
    for (const i of shape.index!.array) this.index.push(first + i)
  }

  /** A stud at `on`, on the face of a strap that is `out` from him. */
  stud(on: Vector3, out: Vector3, weights: Weights) {
    const at = new Matrix4().compose(on.clone().addScaledVector(out, thick / 2 - .0004), new Quaternion().setFromUnitVectors(up, out), new Vector3(1, 1, 1))
    this.fitting(stud, at, weights)
  }

  /** On his body, `made` being what takes them to where that is. */
  mesh(name: string, material: Material, body: SkinnedMesh, made: Matrix4) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.at, 3).applyMatrix4(made))
    geometry.setAttribute('color', new Float32BufferAttribute(this.shades, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.seen, 2))
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(this.joints, 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(this.shares, 4))
    geometry.setIndex(this.index)
    geometry.computeVertexNormals()
    const straps = new SkinnedMesh(geometry, material)
    straps.name = name
    straps.bind(body.skeleton, body.bindMatrix)
    straps.castShadow = straps.receiveShadow = true
    // Skinned bounds follow the bind pose, not the animation.
    straps.frustumCulled = false
    straps.layers.mask = body.layers.mask
    body.add(straps)
    return straps
  }
}
