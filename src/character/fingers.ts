// Fingers that close round what a hand holds. The figures have three joints in
// each finger (tools/rig-hands.ts); how far each one bends is found by closing
// it, joint by joint, until it meets the haft, the way a hand does. So every
// figure holds every haft with its own hands, thick or thin, and also when the
// haft slants across the palm in a stroke.
//
// The frame of a hand bone: +y from the wrist to the middle knuckle, +z out of
// the back of the hand; the thumb is at −x on a right hand and at +x on a left
// one. Lengths are in metres as they are in the world.
import { MathUtils, Quaternion, Vector3, type Object3D } from 'three'

const { clamp, DEG2RAD: deg } = MathUtils

export type Side = 'Right' | 'Left'
const names = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const

/** Something round to close the hand about, in the frame of the hand bone. */
export interface Shaft {
  /** Any place on its axis. */
  at: Vector3
  /** The way it runs; which end is first does not matter. */
  along: Vector3
  radius: number
}

/** How one finger is made: where it begins, and the length and half the thickness of its three parts. */
export interface Digit { root: Vector3; long: readonly [number, number, number]; thick: readonly [number, number, number] }
export interface Build {
  /** 1 for a right hand, −1 for a left one. */
  side: 1 | -1
  /** Thumb, index, middle, ring and little finger. */
  digits: readonly Digit[]
  /** From the knuckles to the skin of the palm. */
  palm: number
}

/** How far a finger's own plane leans to the thumb when it bends, and how far it stands from the middle one, on a right hand. */
const leans = [0, -0.02, 0.02, 0.07, 0.15] as const, spreads = [0, 0.05, 0, -0.045, -0.1] as const
/** The most that knuckle, middle joint and tip bend. */
const most = [92 * deg, 104 * deg, 58 * deg] as const
/** An easy, empty hand: knuckle, middle joint and tip. */
const easy = [[], [15, 26, 15], [22, 32, 17], [27, 35, 18], [30, 33, 17]].map((a) => a.map((x) => x! * deg))
/** Flesh gives: a finger lies this much closer than its half thickness. */
const gives = 0.9

/** Five fingers, three turns each, every one in the frame of the joint before it. */
export type Pose = Quaternion[]
export const pose = (): Pose => Array.from({ length: 15 }, () => new Quaternion())

const X = new Vector3(1, 0, 0)
const p = new Vector3(), q = new Quaternion(), u = new Vector3(), w = new Vector3(), v = new Vector3(), across = new Vector3()

/** One finger's plane: `ahead` along it when it is straight, `down` to the palm. */
function plane(build: Build, f: number, ahead: Vector3, down: Vector3) {
  const spread = spreads[f]!, lean = leans[f]!
  ahead.set(-Math.sin(spread) * build.side, Math.cos(spread), 0)
  down.set(-Math.sin(lean) * build.side, 0, -Math.cos(lean))
  down.addScaledVector(ahead, -down.dot(ahead)).normalize()
}

const at2 = [0, 0, 0, 0, 0, 0, 0, 0]
/** Where the joints of a bent finger are, along `ahead` and `down` from its knuckle. */
function chain({ long }: Digit, bends: ArrayLike<number>, out: number[] = at2) {
  let a = 0, x = 0, y = 0
  out[0] = out[1] = 0
  for (let k = 0; k < 3; k++) {
    a += bends[k]!
    x += Math.cos(a) * long[k]!
    y += Math.sin(a) * long[k]!
    out[k * 2 + 2] = x, out[k * 2 + 3] = y
  }
  return out
}

/** The places along each part of a finger that are tried against the haft. */
const tried = [[0.45, 0.72, 1], [0.35, 0.68, 1], [0.35, 0.7, 0.96]] as const

/** How much room there is between a bent finger, from joint `from` on, and the haft and the palm. */
function room(build: Build, digit: Digit, ahead: Vector3, down: Vector3, bends: ArrayLike<number>, from: number, shaft: Shaft) {
  const line = chain(digit, bends), { at, along, radius } = shaft
  let least = Infinity
  for (let k = from; k < 3; k++)
    for (const t of tried[k]!) {
      const x = line[k * 2]! + (line[k * 2 + 2]! - line[k * 2]!) * t, y = line[k * 2 + 1]! + (line[k * 2 + 3]! - line[k * 2 + 1]!) * t
      const thick = digit.thick[k]! * gives
      // A finger that has gone all the way round comes to the palm.
      if (x < 0.004) least = Math.min(least, y - build.palm * gives - thick)
      p.copy(digit.root).addScaledVector(ahead, x).addScaledVector(down, y).sub(at)
      p.addScaledVector(along, -p.dot(along))
      least = Math.min(least, p.length() - radius - thick)
    }
  return least
}

const bends = [0, 0, 0]
/** Bends one finger, joint after joint, until each part meets the haft. */
function wrap(build: Build, f: number, shaft: Shaft, ahead: Vector3, down: Vector3) {
  const digit = build.digits[f]!
  bends[0] = -8 * deg, bends[1] = 4 * deg, bends[2] = 4 * deg
  for (let k = 0; k < 3; k++) {
    const begin = bends[k]!, end = most[k]!, step = 5 * deg
    let low = begin, high = begin
    while (high < end) {
      bends[k] = high = Math.min(end, high + step)
      if (room(build, digit, ahead, down, bends, k, shaft) < 0) break
      low = high
    }
    if (low < high) for (let n = 0; n < 6; n++) {
      bends[k] = (low + high) / 2
      if (room(build, digit, ahead, down, bends, k, shaft) < 0) high = bends[k]!
      else low = bends[k]!
    }
    bends[k] = low
  }
  return bends
}

/** Turns a finger's three joints as told by its bends. */
function turned(ahead: Vector3, down: Vector3, angles: ArrayLike<number>, f: number, out: Pose) {
  // x = y × z, with z out of the back of the finger.
  const cos = Math.cos(angles[0]!), sin = Math.sin(angles[0]!)
  v.copy(ahead).multiplyScalar(cos).addScaledVector(down, sin)
  w.copy(down).multiplyScalar(-cos).addScaledVector(ahead, sin)
  basis(across.crossVectors(v, w), v, w, out[f * 3]!)
  out[f * 3 + 1]!.setFromAxisAngle(X, -angles[1]!)
  out[f * 3 + 2]!.setFromAxisAngle(X, -angles[2]!)
}

/** A turn from its three axes. */
function basis(x: Vector3, y: Vector3, z: Vector3, out: Quaternion) {
  const trace = x.x + y.y + z.z
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    return out.set((y.z - z.y) * s, (z.x - x.z) * s, (x.y - y.x) * s, 0.25 / s)
  }
  if (x.x > y.y && x.x > z.z) {
    const s = 2 * Math.sqrt(1 + x.x - y.y - z.z)
    return out.set(0.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s)
  }
  if (y.y > z.z) {
    const s = 2 * Math.sqrt(1 + y.y - x.x - z.z)
    return out.set((y.x + x.y) / s, 0.25 * s, (z.y + y.z) / s, (z.x - x.z) / s)
  }
  const s = 2 * Math.sqrt(1 + z.z - x.x - y.y)
  return out.set((z.x + x.z) / s, (z.y + y.z) / s, 0.25 * s, (x.y - y.x) / s)
}

// The thumb has no plane of its own: it swings at its root and is brought to
// where it should lie by a few steps of least squares.
const unknowns = 5
interface Goal {
  /** Where the pad of the thumb goes, and the way its nail then looks. */
  tip: Vector3
  nail: Vector3
  /** What it may not go through: capsules from `a` to `b`. */
  solids: { a: Vector3; b: Vector3; radius: number }[]
  /** So far before the palm at least, along z, to come round a haft and not lie beside it. */
  before?: number
}
const home = new Quaternion(), ends = [new Vector3(), new Vector3(), new Vector3(), new Vector3()], swung = new Quaternion(), back = new Vector3()
/** Where the thumb is with these turns: swing about x, y and z, then the bends of its two outer joints. */
function thumbAt({ root, long }: Digit, side: number, s: ArrayLike<number>) {
  const angle = Math.hypot(s[0]!, s[1]!, s[2]!)
  swung.setFromAxisAngle(angle > 1e-6 ? p.set(s[0]! / angle, (s[1]! * side) / angle, (s[2]! * side) / angle) : X, angle)
  home.copy(thumbHome[side > 0 ? 0 : 1]!).premultiply(swung)
  q.copy(home)
  ends[0]!.copy(root)
  for (let k = 0; k < 3; k++) {
    if (k) q.multiply(swung.setFromAxisAngle(X, -s[2 + k]!))
    ends[k + 1]!.copy(p.set(0, long[k]!, 0).applyQuaternion(q)).add(ends[k]!)
  }
  back.set(0, 0, 1).applyQuaternion(q)
}
/** How a thumb lies in an easy hand: beside the index finger and a little before the palm, its nail out to the side. */
const thumbHome = ([1, -1] as const).map((side) => {
  const y = new Vector3(-0.42 * side, 0.82, -0.38).normalize(), z = new Vector3(-0.72 * side, -0.1, 0.62)
  z.addScaledVector(y, -z.dot(y)).normalize()
  return basis(new Vector3().crossVectors(y, z), y, z, new Quaternion())
})
/** How freely each turn is used, and the least and the most of the bends. */
const freely = [0.5, 0.5, 0.45, 0.5, 0.55] as const, bendsFrom = [-8 * deg, -12 * deg] as const, bendsTo = [58 * deg, 74 * deg] as const

function strayed(build: Build, s: ArrayLike<number>, goal: Goal, out: number[]) {
  const digit = build.digits[0]!
  thumbAt(digit, build.side, s)
  let n = 0
  p.copy(ends[3]!).addScaledVector(back, -digit.thick[2]! * 0.55).sub(goal.tip)
  out[n++] = p.x / 0.0025, out[n++] = p.y / 0.0025, out[n++] = p.z / 0.0025
  out[n++] = (1 - back.dot(goal.nail)) * 1.6
  for (let k = 0; k < unknowns; k++) out[n++] = (s[k]! / freely[k]!) * 0.55
  for (let k = 0; k < 2; k++) out[n++] = (Math.min(0, s[3 + k]! - bendsFrom[k]!) + Math.max(0, s[3 + k]! - bendsTo[k]!)) * 24
  for (const { a, b, radius } of goal.solids)
    for (let k = 1; k < 3; k++)
      for (const t of [0.25, 0.6, 0.95]) {
        v.lerpVectors(ends[k]!, ends[k + 1]!, t)
        w.subVectors(b, a)
        const along = clamp(u.subVectors(v, a).dot(w) / w.lengthSq(), 0, 1)
        const free = u.addScaledVector(w, -along).length() - radius - digit.thick[k]! * gives
        out[n++] = Math.min(0, free) / 0.0012
      }
  out[n++] = Math.max(0, ends[3]!.z - (goal.before ?? Infinity)) / 0.0018
  // It stays before the palm, and does not go through the hand to the other side.
  for (let k = 1; k < 3; k++)
    for (const t of [0.25, 0.6, 0.95]) {
      v.lerpVectors(ends[k]!, ends[k + 1]!, t)
      const within = clamp(((v.x - build.digits[1]!.root.x) * build.side) / 0.006 + 1, 0, 1)
      out[n++] = (within * Math.max(0, v.z + build.palm * gives + digit.thick[k]! * gives - build.digits[1]!.root.z)) / 0.0012
    }
  return n
}

const now: number[] = [], next: number[] = [], rows = Array.from({ length: unknowns }, () => [] as number[]), tryOut = new Float64Array(unknowns)
/** Brings the thumb to its goal from the turns in `s`, in place. */
function bring(build: Build, s: Float64Array, goal: Goal, steps: number) {
  let damp = 0.02
  let n = strayed(build, s, goal, now), cost = 0
  for (let i = 0; i < n; i++) cost += now[i]! ** 2
  const A = new Float64Array(unknowns * unknowns), g = new Float64Array(unknowns)
  for (let pass = 0; pass < steps; pass++) {
    for (let k = 0; k < unknowns; k++) {
      const was = s[k]!
      s[k] = was + 1e-3
      strayed(build, s, goal, next)
      s[k] = was
      for (let i = 0; i < n; i++) rows[k]![i] = (next[i]! - now[i]!) / 1e-3
    }
    let better = false
    for (let tries = 0; tries < 4 && !better; tries++) {
      for (let a = 0; a < unknowns; a++) {
        g[a] = 0
        for (let i = 0; i < n; i++) g[a]! -= rows[a]![i]! * now[i]!
        for (let b = 0; b < unknowns; b++) {
          let sum = 0
          for (let i = 0; i < n; i++) sum += rows[a]![i]! * rows[b]![i]!
          A[a * unknowns + b] = sum + (a === b ? damp * (sum + 1) : 0)
        }
      }
      solve(A, g)
      for (let k = 0; k < unknowns; k++) tryOut[k] = s[k]! + clamp(g[k]!, -0.5, 0.5)
      n = strayed(build, tryOut, goal, next)
      let after = 0
      for (let i = 0; i < n; i++) after += next[i]! ** 2
      if (after < cost) {
        better = true
        if (cost - after < 1e-5 * cost) pass = steps
        cost = after, damp = Math.max(1e-4, damp * 0.3)
        s.set(tryOut)
        for (let i = 0; i < n; i++) now[i] = next[i]!
      } else damp *= 6
    }
    if (!better) break
  }
  return cost
}
function solve(A: Float64Array, b: Float64Array) {
  const n = unknowns
  for (let j = 0; j < n; j++) {
    const d = A[j * n + j]! || 1e-9
    for (let i = j + 1; i < n; i++) {
      const f = A[i * n + j]! / d
      for (let k = j; k < n; k++) A[i * n + k]! -= A[j * n + k]! * f
      b[i]! -= b[j]! * f
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) b[i]! -= A[i * n + k]! * b[k]!
    b[i]! /= A[i * n + i]! || 1e-9
  }
}
function thumb(build: Build, s: Float64Array, out: Pose) {
  thumbAt(build.digits[0]!, build.side, s)
  out[0]!.copy(home)
  out[1]!.setFromAxisAngle(X, -s[3]!)
  out[2]!.setFromAxisAngle(X, -s[4]!)
}

const ahead = new Vector3(), down = new Vector3()
/** An empty hand at rest. */
export function eased(build: Build, out = pose()) {
  for (let f = 1; f < 5; f++) {
    plane(build, f, ahead, down)
    turned(ahead, down, easy[f]!, f, out)
  }
  const index = build.digits[1]!, s = new Float64Array(unknowns)
  s[3] = 12 * deg, s[4] = 14 * deg
  // Beside the first part of the index finger, a little before it.
  const tip = index.root.clone().add(new Vector3(-0.013 * build.side, index.long[0]! * 0.5, -0.021))
  bring(build, s, { tip, nail: new Vector3(-0.8 * build.side, 0, 0.6), solids: [] }, 14)
  thumb(build, s, out)
  return out
}

const reach = Array.from({ length: 2 }, () => Array.from({ length: 4 }, () => new Vector3()))
const goal: Goal = { tip: new Vector3(), nail: new Vector3(), solids: Array.from({ length: 5 }, () => ({ a: new Vector3(), b: new Vector3(), radius: 0 })) }
/** Folded over the fingers on a thin haft, or spread round a thick one: from these the thumb begins to look for its place. */
const thumbs = [[0.4, -1, 0.25, 0.1, 0.4], [-0.25, 0.5, -0.9, -0.1, -0.2]] as const, better = new Float64Array(unknowns)
/** So far each turn of the thumb, and each joint of a finger, goes at once when the hand has the haft already. */
const slides = 6 * deg, slips = 9 * deg
/** Some of them were not yet where they should be after the last call. */
let underway = false
/** Goes from `was` toward `to`, so far at once. */
function goes(was: number, to: number, most: number) {
  if (Math.abs(to - was) <= most) return to
  underway = true
  return was + Math.sign(to - was) * most
}
/**
 * A hand closed round a haft. `turns` keeps the thumb's own turns between
 * calls and `bent` the fingers', so that a haft which only slants a little
 * more takes a step or two when the hand has it already.
 */
export function closed(build: Build, shaft: Shaft, turns: Float64Array, out = pose(), has = false, bent?: Float64Array) {
  underway = false
  for (let f = 1; f < 5; f++) {
    plane(build, f, ahead, down)
    wrap(build, f, shaft, ahead, down)
    if (bent) for (let k = 0; k < 3; k++) {
      const i = (f - 1) * 3 + k
      if (has) bends[k] = goes(bent[i]!, bends[k]!, slips)
      bent[i] = bends[k]!
    }
    turned(ahead, down, bends, f, out)
    if (f > 2) continue
    const line = chain(build.digits[f]!, bends)
    reach[f - 1]!.forEach((point, k) => point.copy(build.digits[f]!.root).addScaledVector(ahead, line[k * 2]!).addScaledVector(down, line[k * 2 + 1]!))
  }
  // Across the outside of the index and the middle finger, or straight on the
  // haft where that is too thick for their tips to come round.
  const [index, middle] = reach as [Vector3[], Vector3[]], { digits } = build
  const over = p.lerpVectors(index[1]!, index[2]!, 0.72).lerp(u.lerpVectors(middle[1]!, middle[2]!, 0.72), 0.45)
  goal.tip.copy(over)
  // Out from the haft at that place.
  v.copy(over).sub(shaft.at)
  v.addScaledVector(shaft.along, -v.dot(shaft.along)).normalize()
  goal.nail.copy(v)
  goal.tip.addScaledVector(v, digits[1]!.thick[1]! * 0.96)
  const solids = goal.solids
  for (let k = 0; k < 4; k++) {
    const one = solids[k]!, line = k < 2 ? index : middle, part = (k % 2) + 1
    one.a.copy(line[part]!), one.b.copy(line[part + 1]!), (one.radius = digits[k < 2 ? 1 : 2]!.thick[part]! * gives)
  }
  solids[4]!.a.copy(shaft.at).addScaledVector(shaft.along, -0.2), solids[4]!.b.copy(shaft.at).addScaledVector(shaft.along, 0.2)
  solids[4]!.radius = shaft.radius
  goal.before = shaft.at.z - 0.3 * shaft.radius
  if (has) {
    // A thumb that finds a better place on what it holds slides there.
    better.set(turns)
    bring(build, turns, goal, 3)
    for (let k = 0; k < unknowns; k++) turns[k] = goes(better[k]!, turns[k]!, slides)
  } else {
    let least = Infinity
    for (const begin of thumbs) {
      turns.set(begin)
      const cost = bring(build, turns, goal, 18)
      if (cost < least) least = cost, better.set(turns)
    }
    turns.set(better)
  }
  thumb(build, turns, out)
  return out
}

/** The middle of the fist, from side to side. */
const midst = (digits: Build['digits']) => (digits[1]!.root.x + digits[2]!.root.x + digits[3]!.root.x + digits[4]!.root.x) / 4
/** From the middle of the fist to the root of the index finger, across the palm. */
export const asideAt = ({ digits }: Build) => Math.abs(digits[1]!.root.x - midst(digits))
/**
 * Moves `place`, where the middle of a level haft lies in the fist, to where
 * it lies when the haft slants toward the fingers. It stays at the root of the
 * index finger, `aside` from the middle, and goes down over the heel of the
 * hand, which is thicker than the palm: else the index finger would have
 * nothing but its tip to close with.
 */
export function sink(place: Vector3, aside: number, slant: number) {
  const down = aside * Math.tan(clamp(slant, 0, 0.95))
  place.y -= down
  place.z -= 0.2 * down
  return place
}
/** How a haft along `along` slants across the palm, toward the fingers on the side of the thumb, in radians. */
export const slantOf = (side: 1 | -1, along: Vector3) => Math.atan2(along.x * side > 0 ? -along.y : along.y, Math.abs(along.x))

/** Where the middle of a haft of this radius lies in the fist, when it slants so much. */
export function fistAt(build: Build, radius: number, out = new Vector3(), slant = 0) {
  const { digits, palm } = build
  // The knuckles in the middle, not the little finger's, say how far down.
  out.set(
    midst(digits),
    (digits[1]!.root.y + digits[2]!.root.y + digits[3]!.root.y) / 3 + 0.002,
    (digits[2]!.root.z + digits[3]!.root.z) / 2 - palm - radius * 0.97,
  )
  return sink(out, asideAt(build), slant)
}

/** An archer's hand on the string: knuckle, middle joint and tip. The little finger has no part in it. */
const hook = [[], [8, 72, 40], [8, 72, 40], [8, 72, 40], [40, 70, 40]].map((a) => a.map((x) => x! * deg))
/** Three fingers round the string of a bow, the thumb folded before the palm. */
export function hooked(build: Build, out = pose()) {
  for (let f = 1; f < 5; f++) {
    plane(build, f, ahead, down)
    turned(ahead, down, hook[f]!, f, out)
  }
  const s = new Float64Array(unknowns), tip = build.digits[2]!.root.clone().add(new Vector3(0, -0.026, -build.palm - 0.016))
  bring(build, s, { tip, nail: new Vector3(-0.35 * build.side, 0, -0.94), solids: [] }, 14)
  thumb(build, s, out)
  return out
}
/** Where the string lies in that hand: inside the outer joints, between the index and the middle finger. */
export function stringAt(build: Build, out = new Vector3()) {
  out.set(0, 0, 0)
  for (const f of [1, 2]) {
    const digit = build.digits[f]!, [a, b, c] = hook[f] as [number, number, number], line = chain(digit, hook[f]!), along = a + b + c / 2
    plane(build, f, ahead, down)
    p.copy(digit.root).addScaledVector(ahead, line[4]! - Math.sin(along) * digit.thick[2]).addScaledVector(down, line[5]! + Math.cos(along) * digit.thick[2])
    out.addScaledVector(p, 0.5)
  }
  return out
}

/** Stands for the string of a bow where the radius of a haft is kept. */
const onString = -1
/** The hand of a figure in play. */
export class Hand {
  readonly build: Build
  readonly side: Side
  readonly bone: Object3D
  private readonly bones: Object3D[]
  private readonly open: Pose
  private readonly shut = pose()
  private readonly turns = new Float64Array(unknowns)
  private readonly bent = new Float64Array(12)
  private underway = false
  private readonly last: Shaft = { at: new Vector3(Infinity), along: new Vector3(), radius: 0 }
  private string: Pose | undefined
  private shown = 0
  constructor(side: Side, bone: Object3D, bones: Object3D[]) {
    this.side = side, this.bone = bone, this.bones = bones
    this.open = bones.map((b) => b.quaternion.clone())
    const unit = bone.getWorldScale(p).x
    this.build = {
      side: side === 'Right' ? 1 : -1,
      palm: bone.userData.palm * unit,
      digits: names.map((_, f) => {
        const [a, b, c] = bones.slice(f * 3, f * 3 + 3) as [Object3D, Object3D, Object3D]
        const each = (name: string) => [a, b, c].map((o) => o.userData[name] * unit) as [number, number, number]
        return { root: a.position.clone().multiplyScalar(unit), long: each('long'), thick: each('thick') }
      }),
    }
    // They turn only when the hand does something, not every frame.
    for (const b of bones) b.updateMatrix(), (b.matrixAutoUpdate = false)
  }
  /** Where a haft of this radius lies in the fist, in metres in the bone's frame. */
  fist(radius: number, out?: Vector3, slant?: number) { return fistAt(this.build, radius, out, slant) }
  /** Closes round `shaft`, or part of the way. */
  hold(shaft: Shaft, weight = 1) {
    const { last } = this, moved = this.underway || last.radius !== shaft.radius || last.at.distanceToSquared(shaft.at) > 1e-7 || Math.abs(last.along.dot(shaft.along)) < 0.9999
    if (moved && weight > 0.001) {
      const near = last.radius === shaft.radius && Math.abs(last.along.dot(shaft.along)) > 0.97 && last.at.distanceToSquared(shaft.at) < 1e-4
      closed(this.build, shaft, this.turns, this.shut, near, this.bent)
      this.underway = underway
      last.at.copy(shaft.at), last.along.copy(shaft.along), (last.radius = shaft.radius)
    }
    this.show(weight, moved)
  }
  /** Where the string of a bow lies when it is hooked, in metres in the bone's frame. */
  onString(out?: Vector3) { return stringAt(this.build, out) }
  /** Hooks three fingers round the string of a bow, or part of the way. */
  hook(weight = 1) {
    const { last } = this, anew = last.radius !== onString
    if (anew) {
      this.string ??= hooked(this.build)
      this.shut.forEach((q, i) => q.copy(this.string![i]!))
      last.radius = onString
    }
    this.show(weight, anew)
  }
  private show(weight: number, again: boolean) {
    if (weight === this.shown && !(again && weight)) return
    this.shown = weight
    this.bones.forEach((b, i) => {
      if (weight >= 1) b.quaternion.copy(this.shut[i]!)
      else b.quaternion.slerpQuaternions(this.open[i]!, this.shut[i]!, weight)
      b.updateMatrix()
      b.matrixWorldNeedsUpdate = true
    })
  }
}

const found = new WeakMap<Object3D, Hand | null>()
/** The hand on this bone, or nothing for a skeleton that ends at the wrist. */
export function handOf(bone: Object3D): Hand | undefined {
  if (!found.has(bone)) {
    const side = /Left/.test(bone.name) ? 'Left' : 'Right'
    const bones = names.flatMap((name) => [1, 2, 3].flatMap((k) => bone.getObjectByName(`mixamorig${side}Hand${name}${k}`) ?? []))
    bone.updateWorldMatrix(true, false)
    found.set(bone, bones.length === 15 && bone.userData.palm ? new Hand(side, bone, bones) : null)
  }
  return found.get(bone) ?? undefined
}
