// How an animal stands and moves: gaits with planted feet, grazing, lying
// down, biting and falling. Pure. Angles turn about X (+ = nose down), bones
// start unrotated, and each leg is solved in the plane it swings in.
import { bones, type Bone, type Kind, type Leg } from './beast-kinds.ts'

export interface Stance {
  /** Ground speed (m/s) and the gait's clock in cycles. */
  speed: number
  phase: number
  /** Seconds, for breath, ears and tail; `seed` sets animals apart. */
  time: number
  seed: number
  /** 0 head up … 1 mouth in the grass. */
  graze: number
  /** 0 standing … 1 lying. */
  lie: number
  /** Where it looks, radians to its left and up. */
  look: number
  /** Turning, radians a second. */
  turn: number
  /** 0 … 1 through a bite or a blow: a crouch, then a spring. */
  strike: number
  /** 0 … 1 flinch. */
  flinch: number
  /** 0 … 1 down on its side. */
  fall: number
  /** Ground height under a point of the animal (left, ahead), relative to its origin. */
  ground: (left: number, ahead: number) => number
}
export const still = (over: Partial<Stance> = {}): Stance => ({
  speed: 0, phase: 0, time: 0, seed: 0, graze: 0, lie: 0, look: 0, turn: 0, strike: 0, flinch: 0, fall: 0,
  ground: () => 0, ...over,
})

export interface Pose {
  /** Pitch, yaw and roll of every bone, in its parent's frame. */
  turn: Float32Array
  /** Where the root sits (left, up): the roll of a fall. */
  root: [number, number]
  /** How far the back is carried from its standing place (up, ahead). */
  carry: [number, number]
  /** Where each toe is, animal frame: fore left, fore right, hind left, hind right. */
  toes: { x: number; y: number; z: number; planted: boolean }[]
}

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const frac = (x: number) => x - Math.floor(x)
const at = Object.fromEntries(bones.map((b, i) => [b, i])) as Record<Bone, number>

const legs = [
  { end: 'fore', side: 1, bone: 'foreL' }, { end: 'fore', side: -1, bone: 'foreR' },
  { end: 'hind', side: 1, bone: 'hindL' }, { end: 'hind', side: -1, bone: 'hindR' },
] as const
/** When each foot lands, in cycles, in the order of `legs`. */
const landings = {
  walk: [0.23, 0.73, 0, 0.5],
  trot: [0.5, 1, 0, 0.5],
  gallop: [0.44, 0.58, 0, 0.11],
}

/** How much of each gait this speed calls for, by the length of the legs. */
export function gaits(kind: Kind, speed: number) {
  const pace = Math.sqrt(9.81 * kind.fore[0][1])
  // A hare hops at any speed.
  const quick = kind.name === 'hare' ? 1 : smooth(0.62 * pace, 0.86 * pace, speed)
  const full = kind.fast === 'bound' ? quick : quick * smooth(1.35 * pace, 1.7 * pace, speed)
  return { walk: 1 - quick, trot: quick - full, gallop: full, pace }
}

/** Metres covered in one cycle at this speed. */
export function strideLength(kind: Kind, speed: number) {
  const { walk, pace } = gaits(kind, speed)
  if (kind.name === 'hare') return mix(kind.walk * 0.6, kind.run, clamp(speed / 5.5) ** 0.7)
  const slow = kind.walk * mix(0.55, 1, clamp(speed / (0.7 * pace)))
  const fast = mix(kind.walk * 1.15, kind.run, clamp((speed / pace - 0.7) / 1.4))
  return mix(fast, slow, walk)
}

type P2 = [number, number]
const angle = (y: number, z: number) => Math.atan2(z, y)
const turned = (y: number, z: number, a: number): P2 => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Bends a leg from its root at (y, z) so that the toe reaches its target. */
function solve(leg: Leg, y: number, z: number, toeY: number, toeZ: number, cannon: number, foot: number) {
  const v = (i: number): P2 => [leg[i + 1]![1] - leg[i]![1], leg[i + 1]![2] - leg[i]![2]]
  const [v1, v2, v3, v4] = [v(0), v(1), v(2), v(3)]
  const [fy, fz] = turned(...v4, foot)
  const [cy, cz] = turned(...v3, cannon)
  const dy = toeY - fy - cy - y, dz = toeZ - fz - cz - z
  const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2)
  const d = clamp(Math.hypot(dy, dz), Math.abs(l1 - l2) * 1.02 + 1e-4, (l1 + l2) * 0.998)
  const bend = Math.sign(v1[0] * v2[1] - v1[1] * v2[0])
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1))
  const line = angle(dy, dz)
  const first = line - bend * a
  const ky = Math.cos(first) * l1, kz = Math.sin(first) * l1
  const second = angle(Math.cos(line) * d - ky, Math.sin(line) * d - kz)
  return [wrap(first - angle(...v1)), wrap(second - angle(...v2))] as const
}

/** How to feed: the bends of neck and head, and how far the front dips. */
const bows = new Map<Kind, { neck1: number; neck2: number; head: number; dip: number }>()
function bow(kind: Kind) {
  const known = bows.get(kind)
  if (known) return known
  const j = kind.joints
  const below = (a: readonly number[], b: readonly number[]) => Math.atan2(a[1]! - b[1]!, b[2]! - a[2]!)
  const neck = kind.graze[0] - below(j.neck1, j.head), nose = kind.graze[1] - below(j.head, kind.nose)
  const mouth = (k: number) => {
    let y = j.neck1[1]
    for (const [turn, from, to] of [[neck * 0.55 * k, j.neck1, j.neck2], [neck * 1.25 * k, j.neck2, j.head], [nose * k, j.head, kind.nose]] as const)
      y += turned(to[1] - from[1], to[2] - from[2], turn)[0]
    return y
  }
  let k = 1
  if (mouth(1) < 0) {
    let low = 0
    for (let i = 0; i < 24; i++) {
      const m = (low + k) / 2
      if (mouth(m) > 0) low = m
      else k = m
    }
  }
  const dip = Math.max(0, Math.asin(clamp(mouth(k) / (j.neck1[2] - j.pelvis[2]), 0, 0.34)))
  const found = { neck1: neck * 0.55 * k, neck2: neck * 0.7 * k, head: (nose - neck * 1.25) * k, dip }
  bows.set(kind, found)
  return found
}

/** A flick now and then: a short pulse at uneven intervals. */
const flick = (time: number, seed: number, every: number, length: number) => {
  const n = Math.floor(time / every), r = frac(Math.sin((n + seed * 7.3) * 91.7) * 4375.5)
  const t = time - n * every - r * (every - length)
  return t > 0 && t < length ? Math.sin((t / length) * Math.PI) : 0
}

export function pose(kind: Kind, s: Stance, out?: Pose): Pose {
  const p: Pose = out ?? { turn: new Float32Array(bones.length * 3), root: [0, 0], carry: [0, 0], toes: legs.map(() => ({ x: 0, y: 0, z: 0, planted: true })) }
  const set = (b: Bone, x: number, y = 0, z = 0) => p.turn.set([x, y, z], at[b] * 3)
  p.turn.fill(0)
  const j = kind.joints
  const g = gaits(kind, s.speed)
  const go = smooth(0.02, 0.35 * g.pace, s.speed) * (1 - s.lie) * (1 - s.fall)
  const tall = kind.fore[0][1], tau = Math.PI * 2
  const stride = strideLength(kind, s.speed)
  const awake = 1 - s.fall
  // A strike gathers low, then springs up and forward.
  const gather = Math.sin(Math.PI * clamp(s.strike / 0.55)) * awake
  const spring = Math.sin(Math.PI * clamp((s.strike - 0.5) / 0.5)) * awake
  const rear = kind.name === 'bear' ? 0.42 : 0.16

  // The body: height, pitch along the slope, sway and flex.
  const front = s.ground(0, kind.fore[4][2]), back = s.ground(0, kind.hind[4][2])
  const slope = Math.atan2(back - front, kind.fore[4][2] - kind.hind[4][2]) * awake
  const middle = (front + back) / 2
  const beat = s.phase * tau
  // A hare leaps high at speed and hops low when it is calm.
  const leap = kind.name === 'hare' ? 1.1 + 1.5 * smooth(1, 5, s.speed) : 1
  const bob = go * tall * (g.walk * 0.014 * Math.cos(beat * 2) + g.trot * 0.045 * Math.cos(beat * 2 - 2.2) + g.gallop * 0.075 * leap * (Math.cos(beat - 4.4) + (leap > 1 ? 0.7 * smooth(1, 5, s.speed) : 0)))
  const rock = go * (g.walk * 0.012 * Math.sin(beat * 2) + g.gallop * 0.1 * Math.sin(beat - 4.1))
  const flex = go * g.gallop * 0.2 * Math.sin(beat - 0.9)
  const breath = Math.sin(s.time * 1.7 + s.seed * 5) * (1 - go)
  const sink = s.lie * tall * (1 - kind.lie) + go * 0.02 * tall * (g.trot + g.gallop * 1.6) + gather * 0.12 * tall + s.flinch * 0.05 * tall
  const feeding = s.graze * awake * (1 - s.lie * 0.55), feed = bow(kind)
  const pitch = slope * 0.85 + feeding * feed.dip * (1 - s.lie) + rock - spring * rear + s.lie * 0.02 - gather * 0.04
  const rise = middle + bob - sink + breath * 0.003 * tall + spring * rear * 0.25 * tall
  const pelvis = pitch - flex * 0.6, spine = pitch + flex * 0.2, chest = pitch + flex * 0.75 + breath * 0.006
  const sway = go * g.walk * 0.045 * Math.sin(beat - 0.6), bend = clamp(s.turn * 0.09, -0.28, 0.28)
  set('pelvis', pelvis, -sway - bend * 0.4, go * g.walk * 0.03 * Math.sin(beat))
  set('spine', spine - pelvis, sway + bend * 0.5, 0)
  set('chest', chest - spine, sway * 0.6 + bend * 0.5, -go * g.walk * 0.025 * Math.sin(beat))

  // Forward kinematics of the back, to know where the legs hang.
  const hang = (from: readonly number[], turn: number, base: P2, to: readonly number[]): P2 => {
    const [y, z] = turned(to[1]! - from[1]!, to[2]! - from[2]!, turn)
    return [base[0] + y, base[1] + z]
  }
  const pelvisAt: P2 = [j.pelvis[1] + rise, j.pelvis[2] + spring * 0.1 * tall]
  const spineAt = hang(j.pelvis, pelvis, pelvisAt, j.spine)
  const chestAt = hang(j.spine, spine, spineAt, j.chest)

  const duty = g.walk * 0.63 + g.trot * 0.42 + g.gallop * 0.3
  const reach = (duty * stride * go) / 2
  const slack = 0.3 * Math.sin(s.seed * 9) * s.fall
  for (const [i, { end, side, bone }] of legs.entries()) {
    const leg = kind[end], fore = end === 'fore'
    const root = fore ? hang(j.chest, chest, chestAt, leg[0]) : hang(j.pelvis, pelvis, pelvisAt, leg[0])
    // A flat hind foot (bear, hare) rolls from heel to toe.
    const run = leg[3][2] - leg[2][2], flat = !fore && Math.abs(run) > 1.4 * (leg[2][1] - leg[3][1])
    const length = [0, 1, 2].reduce((sum, i) => sum + Math.hypot(leg[i + 1]![1] - leg[i]![1], leg[i + 1]![2] - leg[i]![2]), 0)
    const far = Math.min(reach, length * 0.62)
    const u = frac(s.phase - g.walk * landings.walk[i]! - g.trot * landings.trot[i]! - g.gallop * landings.gallop[i]!)
    const planted = u < duty
    const k = planted ? u / duty : (u - duty) / (1 - duty)
    // Stance slides back under the body; swing returns in a fold.
    const travel = planted ? 1 - 2 * k : -Math.cos(Math.PI * k) + 0.12 * Math.sin(tau * k)
    const lift = planted ? 0 : Math.sin(Math.PI * k ** 0.85) * go * tall * (g.walk * 0.085 + g.trot * 0.17 + g.gallop * 0.2)
    const x = side * leg[4][0]
    // Feeding, one forefoot stands a little ahead of the other.
    let toeZ = leg[4][2] + travel * far + (fore ? side * 0.1 * tall * feeding * (1 - go) * (1 - s.lie) : 0)
    // A hare's folded hind legs push from behind, not from under its chest.
    if (leap > 1 && !fore) toeZ = leg[4][2] + (travel * 0.62 - 0.5) * far
    else if (!fore) toeZ += g.gallop * go * 0.12 * tall
    let toeY = s.ground(x, toeZ) + lift
    const lean = Math.atan2(root[1] - toeZ + (leg[4][2] - leg[0][2]), Math.max(0.2 * tall, root[0] - toeY))
    const swing = planted ? 0 : Math.sin(Math.PI * k) * go
    const fold = swing * (fore ? 0.62 * g.walk + 1.0 * g.trot + 1.25 * g.gallop : 0.4 * g.walk + 0.65 * g.trot + 0.8 * g.gallop)
    let cannon = lean * (fore ? 0.95 : 0.7) + fold
    if (flat) cannon = go * (planted ? smooth(0.4, 1, k) * 1.05 : 1.05 * (1 - smooth(0.35, 0.95, k)) - 0.25 * Math.sin(Math.PI * k)) + slope
    let foot = (planted ? smooth(0.72, 1, k) * 0.55 : mix(0.55, 0, smooth(0, 0.8, k)) + 0.5 * Math.sin(Math.PI * k)) * go + slope * (planted ? 1 : 0.4)
    if (fore && spring > 0) {
      // The forefeet leave the ground in the spring; a bear cuffs with one.
      const cuff = kind.name === 'bear' && side === 1 ? 1 : 0.45
      toeY += spring * tall * (0.22 + 0.5 * cuff)
      toeZ += spring * tall * (0.12 + 0.5 * cuff)
      cannon -= spring * 0.7 * cuff
    }
    if (s.lie > 0) {
      const tuck = smooth(0, 1, s.lie)
      const by = middle + 0.03 * tall
      toeY = mix(toeY, by + (fore ? 0.02 : 0) * tall, tuck)
      toeZ = mix(toeZ, fore ? leg[0][2] - 0.02 * tall : leg[0][2] + 0.42 * tall, tuck)
      cannon = mix(cannon, fore ? 1.5 : -1.35, tuck)
      foot = mix(foot, fore ? 1.6 : -0.3, tuck)
    }
    if (s.fall > 0) {
      // Limp: the legs keep a loose standing shape, trailing a little.
      const limp = smooth(0.1, 0.7, s.fall)
      toeY = mix(toeY, rise + 0.12 * tall + (side > 0 ? 0.05 : 0) * tall, limp)
      toeZ = mix(toeZ, leg[4][2] + (fore ? 0.22 : -0.2) * tall * (1 + side * 0.25) + slack * tall, limp)
      cannon = mix(cannon, fore ? 0.35 : 0.1, limp)
      foot = mix(foot, 0.5, limp)
    }
    const [upper, lower] = solve(leg, root[0], root[1], toeY, toeZ, cannon, foot)
    const parent = fore ? chest : pelvis
    set(`${bone}.upper`, wrap(upper - parent))
    set(`${bone}.lower`, wrap(lower - upper))
    set(`${bone}.cannon`, wrap(cannon - lower))
    set(`${bone}.foot`, wrap(foot - cannon))
    Object.assign(p.toes[i]!, { x, y: toeY, z: toeZ, planted: planted || go < 0.05 })
  }

  // Neck and head: counter the back, bow to graze, look about, snap to bite.
  const nod = go * (g.walk * 0.05 * Math.sin(beat * 2 + 0.7) + g.gallop * 0.09 * Math.sin(beat - 0.4))
  const alert = (1 - s.graze) * awake
  const look = clamp(s.look, -1.15, 1.15) * awake + s.flinch * 0.35
  const reachOut = go * (g.trot * 0.12 + g.gallop * 0.32) + gather * 0.3 - spring * 0.1
  const tear = s.graze * 0.05 * Math.sin(s.time * 2.6 + s.seed * 3) * (1 - go)
  set('neck1', -chest * 0.65 * alert - (chest - slope) * s.graze + feeding * feed.neck1 + nod * 0.5 + reachOut * 0.8 + breath * 0.008 - s.flinch * 0.25 + s.fall * 0.2, look * 0.3, 0)
  set('neck2', feeding * feed.neck2 + nod * 0.5 + reachOut * 0.4 - s.flinch * 0.1 + tear + s.fall * 0.15, look * 0.35, 0)
  set('head', feeding * feed.head - chest * 0.25 * alert - reachOut * 1.05 - nod * 0.7 + spring * 0.15 + tear - s.fall * 0.1, look * 0.4, look * -0.12 + 0.06 * Math.sin(s.time * 0.31 + s.seed) * alert)
  const chewing = clamp(s.graze * 1.5) * (1 - go) * awake
  const chew = chewing * 0.07 * (0.5 + 0.5 * Math.sin(s.time * 7.5 + s.seed))
  set('jaw', chew + (kind.name === 'wolf' || kind.name === 'bear' ? 0.28 * gather + 0.55 * spring : 0) + 0.12 * s.fall, 0, chewing * 0.02 * Math.sin(s.time * 3.7))

  const pricked = go * 0.35 * (g.trot + g.gallop) + gather * 0.7
  for (const [b, side] of [['earL', 1], ['earR', -1]] as const)
    set(b, -pricked * 0.8 - 0.35 * flick(s.time, s.seed + side * 0.37, 5.3, 0.22), side * (0.35 * flick(s.time, s.seed - side * 0.21, 7.1, 0.9)), side * -pricked * 0.35)

  const wag = (0.1 + 0.12 * go) * Math.sin(s.time * (1.1 + 2.2 * go) + s.seed * 4) + 0.5 * flick(s.time, s.seed + 0.5, 6.1, 0.8) * Math.sin(s.time * 13)
  const carried = (go * (0.25 * g.trot + 0.7 * g.gallop) + gather * 0.35) * awake
  set('tail1', carried * 0.7, wag * awake, 0)
  set('tail2', carried * 0.45, wag * 1.2 * awake, 0)
  set('tail3', carried * 0.3 + 0.1 * Math.sin(s.time * 1.3 + s.seed) * awake, wag * 1.3 * awake, 0)

  // Down on its side: roll about the ground, the flank settling on it.
  const roll = (Math.PI / 2) * smooth(0.12, 0.92, s.fall)
  const centre = j.spine[1] + rise
  set('root', 0, 0, roll)
  p.root[0] = Math.sin(roll) * centre
  p.root[1] = mix(centre, kind.girth + middle, Math.sin(roll)) - Math.cos(roll) * centre
  p.carry[0] = pelvisAt[0] - j.pelvis[1]
  p.carry[1] = pelvisAt[1] - j.pelvis[2]
  return p
}
