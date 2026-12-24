// How a hand lies on a haft that it cannot turn, because the other hand holds
// it too. Each hand finds its own way round the haft: to where its forearm
// comes from, with the wrist as straight, the forearm as little wrung and the
// elbow as near its usual place as all three can be, and not far from where it
// lay a moment ago, since a hand does not leap round what it holds. Where a
// forearm runs along the haft every way round is as good for the wrist, and
// only the last two decide.
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { sink } from './fingers.ts'

/** Of one hand, from frame to frame. */
export interface Lay {
  /** Which way the fingers go round the haft; nothing before the hand is on it. */
  fingers: Vector3
  /** The haft tips so far from square across the palm, toward the fingers, in radians. */
  slant: number
  /** The elbow is so far round from its usual place, in radians. */
  swivel: number
}
export const lay = (): Lay => ({ fingers: new Vector3(), slant: 0, swivel: 0 })

/** An arm and what it reaches for, in the world. */
export interface Arm {
  /** 1 for the right one, −1 for the left one. */
  side: 1 | -1
  shoulder: Vector3
  upper: number
  lower: number
  /** Where a haft that runs level across the palm lies in the closed hand, in the frame of its bone. */
  palm: Vector3
  /** How far from there one that slants stays in its place (`sink` in fingers.ts). */
  aside: number
  /** The usual place of the elbow, as a direction. */
  pole: Vector3
}

const slants = { least: -0.45, most: 0.75 } as const
/** Radians an elbow goes round, and a hand rolls round the haft in a second. */
const round = 1.33, rolls = 42
/** How many places are tried round the haft and to each side of the elbow's own before the best is looked at closely. */
const places = 9, elbows = 3

const p = new Vector3(), e1 = new Vector3(), e2 = new Vector3(), k = new Vector3(), thumb = new Vector3(), ahead = new Vector3(), palm = new Vector3()
const line = new Vector3(), out = new Vector3(), aside = new Vector3(), fore = new Vector3(), bone = new Vector3(), flat = new Vector3(), wrist = new Vector3()
const fist = new Vector3(), m = new Matrix4()
let slant = 0

/** Puts the hand `roll` round the haft and the elbow `swivel` round the arm, and tells how ill at ease that is. */
function tried(arm: Arm, to: Vector3, roll: number, swivel: number, lies: number) {
  const { side, shoulder, upper, lower } = arm, c = Math.cos(lies), s = Math.sin(lies)
  k.copy(e1).multiplyScalar(Math.cos(roll)).addScaledVector(e2, Math.sin(roll))
  thumb.copy(p).multiplyScalar(c).addScaledVector(k, -s)
  ahead.copy(p).multiplyScalar(s).addScaledVector(k, c)
  palm.crossVectors(p, k)
  sink(fist.copy(arm.palm), arm.aside, lies)
  wrist.copy(to).addScaledVector(thumb, side * fist.x).addScaledVector(ahead, -fist.y).addScaledVector(palm, side * fist.z)
  line.copy(wrist).sub(shoulder)
  const d = MathUtils.clamp(line.length(), Math.abs(upper - lower) + 0.02, (upper + lower) * 0.998)
  line.normalize()
  out.copy(arm.pole).addScaledVector(line, -arm.pole.dot(line)).normalize()
  aside.crossVectors(line, out)
  out.multiplyScalar(Math.cos(swivel)).addScaledVector(aside, Math.sin(swivel))
  const a = (upper * upper - lower * lower + d * d) / (2 * d), h = Math.sqrt(Math.max(0, upper * upper - a * a))
  bone.copy(line).multiplyScalar(a).addScaledVector(out, h)
  fore.copy(line).multiplyScalar(d).sub(bone).normalize()
  // The wrist gives what is left when the haft has tipped in the palm.
  const up = fore.dot(p), on = fore.dot(k)
  slant = MathUtils.clamp(Math.atan2(up, on), slants.least, slants.most)
  const bend = Math.acos(MathUtils.clamp(Math.cos(slant) * on + Math.sin(slant) * up, -1, 1))
  // Not wrung is a palm toward the middle, square to the plane of the elbow.
  // A straight arm turns in the shoulder.
  flat.crossVectors(bone, fore)
  const bent = flat.length() / upper
  flat.normalize()
  const wrung = Math.abs(Math.atan2(aside.crossVectors(flat, palm).dot(fore), -flat.dot(palm)))
  return 4 * bend ** 2 + 60 * Math.max(0, bend - 0.85) ** 2
    + MathUtils.smoothstep(bent, 0.15, 0.5) * (0.3 * wrung ** 2 + 14 * Math.max(0, wrung - 1.3) ** 2 + 120 * Math.max(0, wrung - 1.6) ** 2)
    + 1.1 * swivel ** 2
}

/**
 * Lays the hand round a haft that goes through `to` along `haft`, its head on
 * the side of the thumb: into `hand` how the hand is turned, into `at` where
 * the wrist is and into `elbow` which way the elbow goes. `edge` is where the
 * fingers go round it when what is held must face that way.
 */
export function layHand(arm: Arm, to: Vector3, haft: Vector3, was: Lay, dt: number, hand: Quaternion, at: Vector3, elbow: Vector3, edge?: Vector3) {
  const anew = !was.fingers.lengthSq()
  p.copy(haft)
  const begins = edge ?? (anew ? arm.pole : was.fingers)
  e1.copy(begins).addScaledVector(p, -begins.dot(p))
  if (e1.lengthSq() < 1e-6) e1.set(p.y, -p.x, 0).lengthSq() > 1e-6 || e1.set(0, p.z, -p.y)
  e1.normalize()
  e2.crossVectors(p, e1)
  const stays = anew ? 0 : 1
  const cost = (roll: number, swivel: number) => tried(arm, to, roll, swivel, was.slant) + stays * (0.5 * roll ** 2 + 0.8 * (swivel - was.swivel) ** 2)
  let least = Infinity, roll = 0, swivel = 0
  const see = (r: number, w: number) => {
    if (Math.abs(w) > round) return
    const now = cost(r, w)
    if (now < least) least = now, roll = r, swivel = w
  }
  see(0, was.swivel)
  for (let i = 0; i < (edge ? 1 : places); i++)
    for (let n = -elbows; n <= elbows; n++) see(edge ? 0 : (i / places) * 2 * Math.PI - Math.PI, (n / elbows) * round)
  const ways = edge ? [0] : [-1, 0, 1]
  for (let step = 0.5; step > 0.006; step /= 2) {
    const [r, w] = [roll, swivel]
    for (const x of ways) for (const y of [-1, 0, 1]) if (x || y) see(r + x * step, w + y * step * 0.5)
  }
  if (stays) {
    const most = rolls * dt
    roll = MathUtils.clamp(roll, -most, most)
    swivel = was.swivel + MathUtils.clamp(swivel - was.swivel, -most / 2, most / 2)
  }
  for (let n = 0; n < 4; n++) {
    tried(arm, to, roll, swivel, was.slant)
    was.slant += (slant - was.slant) * 0.7
  }
  tried(arm, to, roll, swivel, was.slant)
  was.fingers.copy(k)
  was.swivel = swivel
  at.copy(wrist)
  elbow.copy(out)
  return hand.setFromRotationMatrix(m.makeBasis(thumb.multiplyScalar(-arm.side), ahead, palm.multiplyScalar(-arm.side)))
}
