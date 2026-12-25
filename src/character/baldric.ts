// How the traveller carries something on his back. It lies against what he
// wears, in a strap over his right shoulder, across the chest and in under
// the left arm, and a cloak that hangs there is held in to him by both.
import { CatmullRomCurve3, CylinderGeometry, Euler, MathUtils, Matrix4, Quaternion, TubeGeometry, Vector3, type Material, type SkinnedMesh } from 'three'
import type { Held } from './cloak-held.ts'
import type { Outside, Weights } from './outside.ts'
import { turned } from './sling.ts'
import type { Carried, Socket, Place } from './sockets.ts'
import { between, Straps, thick, type Picture } from './straps.ts'

const { lerp, smoothstep } = MathUtils
const back = new Vector3(0, 0, -1), front = new Vector3(0, 0, 1)

/** Where `carried` goes: moved and leaned until it lies on his back in two places, with `room` for a cloak in between. */
export function lay({ bone, position, rotation, touches }: Carried, { reach }: Outside, room = 0): Socket<Place> {
  const turn = turned(rotation), at = new Vector3(position[0], position[1], 0), p = new Vector3()
  const lie: [along: number, deep: number][] = []
  for (const [along, half, inner] of touches) {
    const cloth = [-1, 0, 1].flatMap((side) => reach(p.set(side * half, along, 0).applyQuaternion(turn).add(at), back) ?? [])
    if (cloth.length) lie.push([along, Math.max(...cloth) + inner + room])
  }
  // The line past all of them that leaves the least room under it.
  let best: [foot: number, slope: number] | undefined, least = Infinity
  for (const [i, [a, d]] of lie.entries()) for (const [b, e] of lie.slice(i + 1)) {
    const slope = (e - d) / (b - a), under = lie.map(([along, deep]) => d + slope * (along - a) - deep)
    const sum = under.reduce((all, one) => all + one, 0)
    if (sum < least && Math.min(...under) > -1e-6) { least = sum; best = [d - slope * a, slope] }
  }
  if (!best) return { bone, position, rotation }
  const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.atan(best[1]))
  const { x, y, z } = new Euler().setFromQuaternion(turn.multiply(lean)), degrees = MathUtils.RAD2DEG
  return { bone, position: [position[0], position[1], -best[0]], rotation: [x * degrees, y * degrees, z * degrees] }
}

/** A line drawn tight round him, `far` being how far out he is from the middle every way it goes past. */
export function taut(far: readonly (number | undefined)[], angle: (i: number) => number) {
  const kept: [i: number, a: number, b: number][] = []
  far.forEach((r, i) => {
    if (r === undefined) return
    const [a, b] = [r * Math.cos(angle(i)), r * Math.sin(angle(i))]
    for (;;) {
      const [p, q] = kept.slice(-2)
      // It bends one way only.
      if (!p || !q || (q[1] - p[1]) * (b - q[2]) - (q[2] - p[2]) * (a - q[1]) > 0) break
      kept.pop()
    }
    kept.push([i, a, b])
  })
  const tight = Array.from(far, () => 0)
  for (const [n, [j, c, d]] of kept.entries()) {
    const [i, a, b] = kept[Math.max(0, n - 1)]!
    for (let k = i; k <= j; k++) {
      const across = Math.cos(angle(k)) * (d - b) - Math.sin(angle(k)) * (c - a)
      tight[k] = Math.abs(across) < 1e-9 ? Math.hypot(c, d) : (a * (d - b) - b * (c - a)) / across
    }
  }
  return tight
}

const wide = .038, many = 84
/** The leather for the strap is at the top of the quiver's picture (tools/quiver-model.mjs). */
export const picture: Picture = { along: 2.7, across: [1 - .6 / .61, 1 - .5605 / .61], metal: [.5, 1 - .254 / .61] }
/** A buckle, across x and along z: a bar, a rounded loop, and a tongue that rests on that. */
const loop = new TubeGeometry(new CatmullRomCurve3(([[-.5, -.42], [-.5, 0], [-.44, .36], [-.25, .56], [0, .6], [.25, .56], [.44, .36], [.5, 0], [.5, -.42], [.25, -.46], [-.25, -.46]] as const)
  .map(([x, z]) => new Vector3(x * .047, 0, z * .027)), true, 'catmullrom', .35), 44, .0022, 8, true)
const tongue = new CylinderGeometry(.0011, .0018, .031, 8).rotateX(Math.PI / 2 + .05)

export interface Slung {
  strap?: SkinnedMesh
  /** Where a cloak is held in. */
  held: readonly Held[]
}

/** The strap for what is at `place`, lying on all he wears. `under`: how thick a cloak is that goes in under it. */
export function baldric({ rings, touches, shoulder, side }: Carried, place: Socket<Place>, outside: Outside, leather: Material, pictured: boolean, under = 0): Slung {
  const { body, bone, made } = outside
  if (!body) return { held: [] }
  const turn = turned(place.rotation), at = new Vector3(...place.position), on = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(turn).add(at)
  const ends = rings.map((ring) => on(...ring)) as [Vector3, Vector3]
  // It lies along a plane from the top of his shoulder to under the other arm.
  const middle = new Vector3((shoulder[0] + side[0]) / 2, (shoulder[1] + side[1]) / 2, -.023)
  const up = new Vector3(shoulder[0] - side[0], shoulder[1] - side[1], 0).normalize(), across = new Vector3().crossVectors(front, up)
  const [from, to] = ends.map((end) => { const q = end.clone().sub(middle); return { angle: Math.atan2(q.dot(front), q.dot(up)), far: Math.hypot(q.dot(front), q.dot(up)), aside: q.dot(across) } }) as [End, End]
  if (to.angle < from.angle) to.angle += Math.PI * 2
  const angle = (i: number) => lerp(from.angle, to.angle, i / many), way = (i: number) => up.clone().multiplyScalar(Math.cos(angle(i))).addScaledVector(front, Math.sin(angle(i)))
  // The rings are to the side of that plane.
  const aside = (i: number) => from.aside * (1 - smoothstep(i / many, 0, .3)) + to.aside * smoothstep(i / many, .72, 1)
  const width = (i: number) => lerp(.015, wide, smoothstep(Math.min(i, many - i), 0, 5))
  const near = outside.near(middle, across, .09), fast: Weights = new Map([[bone, 1]])
  const weights: Weights[] = []
  const lines = [-1, 0, 1].map((edge) => taut(Array.from({ length: many + 1 }, (_, i) => {
    if (!i) return from.far
    if (i === many) return to.far
    const cloth = near.hit(middle.clone().addScaledVector(across, aside(i) + edge * width(i) / 2), way(i))
    if (!edge) weights[i] = cloth?.weights() ?? weights[i - 1] ?? fast
    return cloth && cloth.far + thick / 2 + .001 + under * smoothstep(i / many, .66, .74)
  }), angle)) as [number[], number[], number[]]
  weights[0] = weights[many] = fast
  const eased = <T>(list: T[], mix: (a: T, b: T, t: number) => T, times: number) => {
    for (let n = 0; n < times; n++) { const was = [...list]; for (let i = 1; i < list.length - 1; i++) list[i] = mix(was[i]!, mix(was[i - 1]!, was[i + 1]!, .5), .5) }
    return list
  }
  eased(weights, between, 4)
  for (let i = 0; i <= many; i++) weights[i] = between(fast, weights[i]!, smoothstep(Math.min(i, many - i), 1, 11))
  const far = eased(lines[1].map((r, i) => Math.max(r, (lines[0][i]! + lines[2][i]!) / 2)), lerp, 2)
  const slopes = eased(lines[2].map((r, i) => (r - lines[0][i]!) / width(i)), lerp, 3)
  const ways = Array.from({ length: many + 1 }, (_, i) => way(i))
  const path = ways.map((w, i) => middle.clone().addScaledVector(across, aside(i)).addScaledVector(w, far[i]!))
  const sides = ways.map((w, i) => across.clone().addScaledVector(w, slopes[i]!).normalize())
  const all = new Straps(pictured ? picture : undefined)
  all.strap({ path, weights, width, sides })

  /** The way out from him at a place on the strap. */
  const outward = (i: number) => new Vector3().crossVectors(sides[i]!, path[Math.min(many, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!)).normalize()
  for (const i of [3, many - 3]) all.stud(path[i]!, outward(i), weights[i]!)
  // It is buckled on the chest, and the end goes on over it.
  const buckle = Math.round(many * .32), out = outward(buckle), along = path[buckle + 1]!.clone().sub(path[buckle - 1]!).normalize()
  const frame = (up: number) => new Matrix4().makeBasis(new Vector3().crossVectors(out, along), out, along).setPosition(path[buckle]!.clone().addScaledVector(out, up))
  all.fitting(loop, frame(thick * 1.25), weights[buckle]!)
  all.fitting(tongue, frame(thick * 2.1), weights[buckle]!)
  const loose = Array.from({ length: 9 }, (_, i) => buckle + i)
  const lies = (i: number) => path[i]!.clone().addScaledVector(outward(i), thick * .98)
  all.strap({ path: loose.map(lies), weights: loose.map((i) => weights[i]!), sides: loose.map((i) => sides[i]!), width: (i) => wide * [.8, .86, .9, .9, .9, .9, .88, .74, .3][i]! })
  all.stud(lies(buckle + 7), outward(buckle + 7), weights[buckle + 7]!)

  // Under it all lies a cloak, if he has one: against what is on his back,
  // and round his side as far as the strap goes.
  const held: Held[] = [], p = new Vector3()
  const hold = (x: number, y: number, to: Vector3) => { p.set(x, y, to.z).applyMatrix4(made); held.push({ x: p.x, y: p.y, to: to.applyMatrix4(made) }) }
  if (under) {
    for (const [along, half, inner] of touches) for (const side of [-1.5, -.75, 0, .75, 1.5]) {
      const to = on(side * half, along, inner), cloth = outside.reach(new Vector3(to.x, to.y, 0), back)
      to.z = Math.min(to.z + .003, cloth === undefined ? 0 : -cloth - .003)
      hold(to.x, to.y, to)
    }
    let round = 0
    for (let i = many; i > many / 2 && round < .2; i--) {
      if (i < many) round += Math.hypot(path[i]!.x - path[i + 1]!.x, path[i]!.z - path[i + 1]!.z)
      hold(ends[1].x + round, path[i]!.y, path[i]!.clone().addScaledVector(ways[i]!, -thick / 2 - .002))
    }
  }
  return { strap: all.mesh('gear:baldric', leather, body, made), held }
}
interface End { angle: number; far: number; aside: number }
