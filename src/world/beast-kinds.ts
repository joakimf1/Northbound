// The animals of Hrafnfjord: skeletons, muscles, colours and gait of each kind.
// Sculpted by beast-form.ts, moved by beast-pose.ts. Pure. Metres, feet at
// y = 0, facing +Z, in a square standing pose (the hare sits).
import { ear, eye, finish, joinSkins, mirror, sculpt, sculpting, touch, tube, type Flesh, type Painter, type Skin, type V } from './beast-form.ts'

const parents = {
  root: '', pelvis: 'root', spine: 'pelvis', chest: 'spine', neck1: 'chest', neck2: 'neck1',
  head: 'neck2', jaw: 'head', earL: 'head', earR: 'head', tail1: 'pelvis', tail2: 'tail1', tail3: 'tail2',
  'foreL.upper': 'chest', 'foreL.lower': 'foreL.upper', 'foreL.cannon': 'foreL.lower', 'foreL.foot': 'foreL.cannon',
  'foreR.upper': 'chest', 'foreR.lower': 'foreR.upper', 'foreR.cannon': 'foreR.lower', 'foreR.foot': 'foreR.cannon',
  'hindL.upper': 'pelvis', 'hindL.lower': 'hindL.upper', 'hindL.cannon': 'hindL.lower', 'hindL.foot': 'hindL.cannon',
  'hindR.upper': 'pelvis', 'hindR.lower': 'hindR.upper', 'hindR.cannon': 'hindR.lower', 'hindR.foot': 'hindR.cannon',
} as const
export type Bone = keyof typeof parents
export const bones = Object.keys(parents) as Bone[]
export const parentOf = bones.map((b) => bones.indexOf(parents[b] as Bone))
const id = (b: Bone) => bones.indexOf(b)

/** Shoulder, elbow, wrist, fetlock, toe; or hip, stifle, hock, fetlock, toe. */
export type Leg = readonly [V, V, V, V, V]

export interface Kind {
  name: string
  joints: Record<Bone, V>
  fore: Leg
  hind: Leg
  build: (coarse: boolean) => Skin
  /** The same in short steps. */
  making: (coarse: boolean) => Generator<void, Skin>
  /** The nose at rest. */
  nose: V
  /** How far below level the neck and the head point when feeding. */
  graze: readonly [number, number]
  /** Height of the body when lying down, as a share of standing. */
  lie: number
  /** Metres covered by a full walking and running cycle. */
  walk: number
  run: number
  /** 'trot' animals pair diagonal legs; 'bound' ones push off with both hinds. */
  fast: 'trot' | 'bound'
  /** Longest hair, for the fur shells. */
  fur: number
  /** Half the body's width: how high it lies on its side. */
  girth: number
}

const hex = (h: number): V => {
  const c = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return [c(((h >> 16) & 255) / 255), c(((h >> 8) & 255) / 255), c((h & 255) / 255)]
}
const step = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const blend = (tone: [number, number, number], to: V, k: number) => {
  for (let i = 0; i < 3; i++) tone[i]! += (to[i]! - tone[i]!) * k
}
const mid = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

interface LegLook {
  /** Radii at the top and bottom of upper, lower and cannon, then the pastern. */
  r: readonly [number, number, number, number, number, number, number]
  /** Paw or hoof radius. */
  foot: number
  hoof: boolean
  tones: readonly [V, V, V]
  hair: number
  wide?: number
}

function leg(end: 'fore' | 'hind', [top, bend, wrist, ball, toe]: Leg, o: LegLook): Flesh[] {
  const part = (s: string) => `${end}L.${s}`
  const [upper, lower, sock] = o.tones
  const [a, b, c, d, e, f, g] = o.r
  const list: Flesh[] = [
    { bone: part('upper'), a: top, b: bend, ra: a, rb: b, wide: o.wide ?? 0.62, blend: a * 0.8, tone: upper, hair: o.hair },
    { bone: part('lower'), a: mid(bend, wrist, 0.02), b: wrist, ra: c, rb: d, wide: 0.82, blend: c * 0.7, tone: lower, hair: o.hair * 0.5 },
    { bone: part('cannon'), a: wrist, b: ball, ra: d * 1.06, rb: d * 1.02, blend: d * 0.6, tone: sock, hair: o.hair * 0.3 },
    { bone: part('cannon'), a: mid(wrist, ball, 0.12), b: ball, ra: e, rb: f, blend: d * 0.7, tone: sock, hair: o.hair * 0.3 },
  ]
  // The wrist bulges; the shaft below it is slimmer.
  list[2] = { ...list[2]!, b: mid(wrist, ball, 0.03) }
  if (o.hoof) {
    const cuff: V = [toe[0], toe[1] + o.foot * 1.25, mid(ball, toe, 0.62)[2]]
    list.push(
      { bone: part('foot'), a: ball, b: cuff, ra: g * 1.12, rb: g, blend: g * 0.7, tone: sock, hair: o.hair * 0.4 },
      { bone: part('foot'), a: [toe[0], toe[1] + o.foot * 1.02, cuff[2] + o.foot * 0.12], b: [toe[0], toe[1] + o.foot * 0.62, toe[2]], ra: o.foot * 0.8, rb: o.foot, wide: 0.9, blend: g * 0.25, tone: hex(0x191512), gloss: 0.45 },
    )
  } else {
    list.push(
      { bone: part('foot'), a: [ball[0], o.foot * 0.98, ball[2]], b: [toe[0], o.foot * 0.75, toe[2] - o.foot * 1.0], ra: o.foot * 0.98, rb: o.foot * 0.75, wide: 1.12, blend: o.foot * 0.6, tone: sock, hair: o.hair * 0.35 },
    )
    // Four toes, the middle pair ahead.
    for (const [x, ahead] of [[-0.78, 0.72], [-0.27, 0.42], [0.27, 0.42], [0.78, 0.72]] as const)
      list.push({ bone: part('foot'), a: [toe[0] + x * o.foot * 0.86, o.foot * 0.56, toe[2] - o.foot * (ahead + 0.7)], b: [toe[0] + x * o.foot, o.foot * 0.44, toe[2] - o.foot * ahead], ra: o.foot * 0.4, rb: o.foot * 0.42, blend: o.foot * 0.12, tone: sock, hair: o.hair * 0.25 })
  }
  return list
}

interface HeadShape {
  poll: V
  /** Poll to nose, metres; nose this far below level (radians). */
  length: number
  pitch: number
}
/** Head lobes drawn in units of its length, nose along +z from the poll. */
function seat(h: HeadShape) {
  const c = Math.cos(h.pitch), s = Math.sin(h.pitch), k = h.length
  const at = (v: V): V => [h.poll[0] + v[0] * k, h.poll[1] + (v[1] * c - v[2] * s) * k, h.poll[2] + (v[2] * c + v[1] * s) * k]
  const turn = (v: V): V => [v[0], v[1] * c - v[2] * s, v[2] * c + v[1] * s]
  const flesh = (list: Flesh[]): Flesh[] =>
    list.map((f) => ({ ...f, a: at(f.a), b: at(f.b), ra: f.ra * k, rb: f.rb * k, blend: (f.blend ?? 0.7 * Math.min(f.ra, f.rb)) * k, across: f.across && turn(f.across) }))
  return { at, turn, flesh, k }
}

type Seat = ReturnType<typeof seat>

/** Dark or pale marks laid over the coat: capsules with soft edges. */
interface Mark { a: V; b: V; r: number; tone: V; soft?: number; strength?: number }
const marks = (list: readonly Mark[]): Painter => (p, _n, tone) => {
  for (const m of list) {
    const x = Math.abs(p[0])
    const dx = m.b[0] - m.a[0], dy = m.b[1] - m.a[1], dz = m.b[2] - m.a[2]
    const l2 = dx * dx + dy * dy + dz * dz
    const t = l2 ? Math.max(0, Math.min(1, ((x - m.a[0]) * dx + (p[1] - m.a[1]) * dy + (p[2] - m.a[2]) * dz) / l2)) : 0
    const d = Math.hypot(x - m.a[0] - dx * t, p[1] - m.a[1] - dy * t, p[2] - m.a[2] - dz * t)
    const k = (1 - step(m.r * (1 - (m.soft ?? 0.5)), m.r * (1 + (m.soft ?? 0.5)), d)) * (m.strength ?? 1)
    if (k > 0) blend(tone, m.tone, k)
  }
}
/** Gentle uneven tone, so no two hand-breadths of coat match. */
const mottle = (p: V, scale: number, depth: number) =>
  1 + depth * (Math.sin(p[0] * scale + p[1] * scale * 1.7) * Math.sin(p[2] * scale * 1.3 - p[1] * scale * 0.6) + 0.5 * Math.sin(p[2] * scale * 2.9 + p[0] * scale * 2.1))

interface Plan {
  name: string
  spine: { pelvis: V; spine: V; chest: V; neck1: V; neck2: V }
  head: HeadShape
  jaw: V
  tail: readonly [V, V, V]
  fore: Leg
  hind: Leg
  foreLook: LegLook
  hindLook: LegLook
  body: Flesh[]
  skull: Flesh[]
  eye: { at: V; r: number; iris: V; out?: V }
  ear: { at: V; up: V; face: V; length: number; width: number; outside: V; inside: V; round: number; hair: number; tip?: V }
  paint: (p: V, n: V, tone: [number, number, number]) => void
  marks?: (at: (v: V) => V, k: number) => Mark[]
  extras?: (seat: Seat, skin: (from: V, out: V) => V, coarse: boolean) => Skin[]
  /** Finest cell, metres. */
  cell: number
  soft: number
  bump?: (p: V) => number
  graze: Kind['graze']
  lie: number
  walk: number
  run: number
  fast: Kind['fast']
  girth: number
}

function kind(o: Plan): Kind {
  const s = seat(o.head)
  const skull = s.flesh(o.skull)
  const flesh = [...o.body, ...leg('fore', o.fore, o.foreLook), ...leg('hind', o.hind, o.hindLook), ...skull]
  const eyeAt = s.at(o.eye.at)
  const right = (v: V): V => [-v[0], v[1], v[2]]
  const joints = {
    root: [0, 0, 0], ...o.spine, head: o.head.poll, jaw: s.at(o.jaw),
    earL: s.at(o.ear.at), earR: right(s.at(o.ear.at)), tail1: o.tail[0], tail2: o.tail[1], tail3: o.tail[2],
  } as unknown as Record<Bone, V>
  for (const [end, points] of [['fore', o.fore], ['hind', o.hind]] as const)
    for (const [i, name] of (['upper', 'lower', 'cannon', 'foot'] as const).entries()) {
      joints[`${end}L.${name}`] = points[i]!
      joints[`${end}R.${name}`] = right(points[i]!)
    }
  function* making(coarse: boolean): Generator<void, Skin> {
    const c = o.cell * (coarse ? 2.2 : 1), long = coarse ? 1.2 : 1.7
    const snout = s.at([0, 0, 1])
    const headFrom = Math.min(o.head.poll[2], snout[2]) - 0.25 * o.head.length
    const headLow = Math.min(o.head.poll[1], snout[1]) - 0.4 * o.head.length
    const paint = marks(o.marks?.(s.at, s.k) ?? [])
    const body = yield* sculpting({
      // Thin legs keep at least a cell's width in the coarse skin.
      flesh: coarse ? flesh.map((f) => ({ ...f, ra: Math.max(f.ra, c * 0.72), rb: Math.max(f.rb, c * 0.72) })) : flesh,
      bones, soft: o.soft, bump: coarse ? undefined : o.bump,
      cell: {
        x: (x) => c * (x < o.head.length * 0.3 ? 1 : 1.6),
        y: (y) => c * (y < o.fore[2][1] * 0.35 ? 1.25 : y > headLow ? 1.15 : 1.9),
        z: (z) => c * (z > headFrom ? 1.1 : long),
      },
      paint: (p, n, tone) => {
        o.paint(p, n, tone)
        paint(p, n, tone)
      },
      // The coat is short round the eyes.
      trim: (p) => step(1.1, 5.5, Math.hypot(Math.abs(p[0]) - eyeAt[0], p[1] - eyeAt[1], p[2] - eyeAt[2]) / (o.eye.r * s.k)),
    })
    const headFlesh = flesh.filter((f) => ['head', 'neck2', 'jaw'].includes(f.bone))
    const skin = (from: V, out: V) => touch(headFlesh, from, out)
    const out = s.turn(o.eye.out ?? [1, 0.12, 0.35])
    const r = o.eye.r * s.k
    const deep = (0.1 * s.k) / Math.hypot(...out)
    const socket = skin([eyeAt[0] - out[0] * deep, eyeAt[1] - out[1] * deep, eyeAt[2] - out[2] * deep], out)
    const set = (0.6 * r) / Math.hypot(...out)
    const ball = eye(id('head'), [socket[0] - out[0] * set, socket[1] - out[1] * set, socket[2] - out[2] * set], out, r, o.eye.iris)
    const e = o.ear
    const leaf = ear(id('earL'), s.at(e.at), s.turn(e.up), s.turn(e.face), e.length * s.k, e.width * s.k, e.outside, e.inside, e.round, e.hair, e.tip)
    return joinSkins([body, ball, mirror(ball, id('head')), leaf, mirror(leaf, id('earR')), ...(o.extras?.(s, skin, coarse) ?? [])])
  }
  return {
    name: o.name, joints, nose: s.at([0, -0.03, 1]), fore: o.fore, hind: o.hind, making, build: (coarse) => finish(making(coarse)), graze: o.graze, lie: o.lie, walk: o.walk, run: o.run,
    fast: o.fast, girth: o.girth, fur: Math.max(...flesh.map((f) => f.hair ?? 0)),
  }
}
const both = (s: Skin, bone: Bone = 'head') => [s, mirror(s, id(bone))]
const scaleTube = (at: (v: V) => V, path: V[]) => path.map(at)

const nose = hex(0x14110f), gum = hex(0x2a1514), tooth = hex(0xe8dfc8)

// ------------------------------------------------------------------- canines
function canine(o: {
  name: string; s: number; leg: number; mane: number; coat: V; back: V; pale: V; sock: V; earBack: V; tail: number; tailTip: V
  iris: V; ears: number; muzzle: number; brush: readonly [number, number, number, number]
}): Kind {
  const s = o.s
  const m = (x: number, y: number, z: number): V => [x * s, y * s, z * s]
  // Leg thickness and neck ruff vary with the animal; the frame is shared.
  const t = o.leg * s
  const fore: Leg = [m(0.1, 0.55, 0.35), m(0.105, 0.45, 0.235), m(0.1, 0.205, 0.265), m(0.1, 0.05, 0.27), m(0.1, 0, 0.335)]
  const hind: Leg = [m(0.085, 0.67, -0.36), m(0.105, 0.47, -0.235), m(0.095, 0.245, -0.475), m(0.095, 0.05, -0.415), m(0.095, 0, -0.35)]
  const headLength = 0.355 * s
  const hair = 0.036 * s, ruff = 0.075 * s * o.mane
  return kind({
    name: o.name,
    spine: { pelvis: m(0, 0.7, -0.36), spine: m(0, 0.72, -0.08), chest: m(0, 0.7, 0.2), neck1: m(0, 0.74, 0.37), neck2: m(0, 0.82, 0.49) },
    head: { poll: m(0, 0.905, 0.6), length: headLength, pitch: 0.2 },
    jaw: [0, -0.1, 0.26],
    tail: [m(0, 0.72, -0.49), m(0, 0.62, -0.62), m(0, 0.45, -0.7)],
    fore, hind,
    foreLook: { r: [0.075 * t, 0.055 * t, 0.046 * t, 0.029 * t, 0.025 * t, 0.027 * t, 0.027 * t], foot: 0.037 * t, hoof: false, tones: [o.coat, o.sock, o.sock], hair: 0.032 * s },
    hindLook: { r: [0.115 * t, 0.07 * t, 0.058 * t, 0.027 * t, 0.024 * t, 0.026 * t, 0.026 * t], foot: 0.034 * t, hoof: false, tones: [o.coat, o.coat, o.sock], hair: 0.036 * s },
    body: [
      { bone: 'chest', a: m(0, 0.64, 0.34), b: m(0, 0.61, 0.1), ra: 0.13 * s, rb: 0.17 * s, wide: 0.72, blend: 0.09 * s, tone: o.coat, hair: hair * 1.3 },
      { bone: 'spine', a: m(0, 0.62, 0.08), b: m(0, 0.67, -0.2), ra: 0.165 * s, rb: 0.118 * s, wide: 0.78, blend: 0.09 * s, tone: o.coat, hair },
      { bone: 'pelvis', a: m(0, 0.7, -0.2), b: m(0, 0.685, -0.43), ra: 0.105 * s, rb: 0.085 * s, wide: 0.95, blend: 0.08 * s, tone: o.coat, hair },
      { bone: 'chest', a: m(0, 0.79, 0.24), b: m(0, 0.775, -0.02), ra: 0.055 * s, rb: 0.05 * s, blend: 0.09 * s, tone: o.back, hair: hair * 1.5 },
      { bone: 'chest', a: m(0.065, 0.77, 0.2), b: m(0.1, 0.565, 0.34), ra: 0.065 * s, rb: 0.07 * s, wide: 0.6, blend: 0.07 * s, tone: o.coat, hair },
      { bone: 'neck1', a: m(0, 0.81, 0.5), b: m(0, 0.69, 0.31), ra: 0.098 * s * o.mane, rb: 0.142 * s, wide: 0.84, blend: 0.09 * s, tone: o.coat, hair: ruff },
      { bone: 'neck2', a: m(0, 0.89, 0.61), b: m(0, 0.81, 0.5), ra: 0.068 * s, rb: 0.096 * s * o.mane, wide: 0.92, blend: 0.07 * s, tone: o.coat, hair: ruff },
      { bone: 'neck1', a: m(0, 0.77, 0.54), b: m(0, 0.58, 0.38), ra: 0.055 * s, rb: 0.085 * s, wide: 0.85, blend: 0.06 * s, tone: o.pale, hair: ruff },
      { bone: 'tail1', a: m(0, 0.72, -0.48), b: m(0, 0.63, -0.615), ra: o.brush[0] * s, rb: o.brush[1] * s, blend: 0.05 * s, tone: o.coat, hair: 0.05 * s * o.tail },
      { bone: 'tail2', a: m(0, 0.63, -0.615), b: m(0, 0.45, -0.7), ra: o.brush[1] * s, rb: o.brush[2] * s, blend: 0.04 * s, tone: o.coat, hair: 0.07 * s * o.tail },
      { bone: 'tail3', a: m(0, 0.45, -0.7), b: m(0, 0.31, -0.74), ra: o.brush[2] * s, rb: o.brush[3] * s, blend: 0.03 * s, tone: o.tailTip, hair: 0.06 * s * o.tail },
    ],
    skull: [
      { bone: 'head', a: [0, 0.055, 0.36], b: [0, 0.05, 0.08], ra: 0.145, rb: 0.185, wide: 1, blend: 0.12, tone: o.coat, hair: 0.05 },
      { bone: 'head', a: [0.13, -0.055, 0.33], b: [0.135, -0.075, 0.08], ra: 0.085, rb: 0.12, blend: 0.1, tone: o.pale, hair: 0.085 * o.mane },
      { bone: 'head', a: [0.07, 0.125, 0.45], b: [0.085, 0.13, 0.32], ra: 0.05, rb: 0.06, blend: 0.07, tone: o.coat, hair: 0.03 },
      { bone: 'head', a: [0, 0.0, 0.9], b: [0, 0.015, 0.46], ra: 0.07 * o.muzzle, rb: 0.118, wide: 0.92, blend: 0.07, tone: o.coat, hair: 0.015 },
      { bone: 'jaw', a: [0, -0.082, 0.83], b: [0, -0.1, 0.34], ra: 0.034, rb: 0.062, wide: 1.1, blend: 0.018, tone: o.pale, hair: 0.018 },
      { bone: 'head', a: [0, 0.034, 0.955], b: [0, 0.03, 0.925], ra: 0.04, rb: 0.04, wide: 1.15, blend: 0.012, tone: nose, gloss: 0.85 },
    ],
    eye: { at: [0.1, 0.085, 0.475], r: 0.036, iris: o.iris, out: [0.82, 0.18, 0.72] },
    ear: { at: [0.115, 0.165, 0.15], up: [0.3, 1, -0.02], face: [0.35, 0, 1], length: 0.38 * o.ears, width: 0.27 * o.ears, outside: o.earBack, inside: hex(0xa58a78), round: 0.12, hair: 0.012 * s },
    paint: (p, n, tone) => {
      const y = p[1] / s, z = p[2] / s
      const k = mottle([p[0] / s, y, z], 21, 0.07)
      // A dark saddle and pale underside, grizzled between.
      if (z < 0.62 && y > 0.5) blend(tone, o.back, step(0.35, 0.95, n[1]) * step(0.62, 0.78, y) * 0.8)
      if (y > 0.34 && z < 0.5) blend(tone, o.pale, step(-0.35, -0.9, n[1]) * 0.85)
      for (let i = 0; i < 3; i++) tone[i]! *= k
    },
    marks: (at) => [
      { a: at([0.02, 0.07, 0.86]), b: at([0.02, 0.17, 0.4]), r: 0.055 * headLength, tone: o.back, strength: 0.6, soft: 0.9 },
      { a: at([0.06, -0.035, 0.88]), b: at([0.11, -0.05, 0.4]), r: 0.05 * headLength, tone: o.pale, strength: 0.9, soft: 0.6 },
      { a: at([0.04, -0.055, 0.9]), b: at([0.095, -0.075, 0.42]), r: 0.015 * headLength, tone: gum, soft: 0.5 },
      { a: at([0.12, 0.085, 0.5]), b: at([0.135, 0.09, 0.41]), r: 0.036 * headLength, tone: nose, soft: 0.6 },
      { a: at([0.026, 0.03, 0.985]), b: at([0.04, 0.025, 0.96]), r: 0.012 * headLength, tone: [0, 0, 0], soft: 0.4 },
    ],
    extras: ({ at }) => {
      if (o.muzzle < 1) return []
      const r = headLength
      const upper = tube(id('head'), scaleTube(at, [[0.03, -0.03, 0.84], [0.031, -0.058, 0.85], [0.03, -0.082, 0.843]]), [0.013 * r, 0.011 * r, 0.002 * r], () => tooth, 5, 0.8)
      const lower = tube(id('jaw'), scaleTube(at, [[0.022, -0.085, 0.805], [0.023, -0.06, 0.812], [0.022, -0.04, 0.808]]), [0.011 * r, 0.01 * r, 0.002 * r], () => tooth, 5, 0.8)
      return [...both(upper), ...both(lower, 'jaw')]
    },
    cell: 0.0092 * s, soft: 0.012 * s,
    graze: [0.95, 0.85], lie: 0.3, walk: 0.95 * s, run: 2.3 * s, fast: 'trot', girth: 0.12 * s,
  })
}

const wolf = () => canine({
  name: 'wolf', s: 1.02, leg: 1.14, mane: 1.12, coat: hex(0x857a6c), back: hex(0x3b3835), pale: hex(0xcfc4b0), sock: hex(0x9c8a74),
  earBack: hex(0x6d5d4e), tail: 1, tailTip: hex(0x2b2927), iris: hex(0xd9a13a), ears: 0.8, muzzle: 1.1, brush: [0.034, 0.05, 0.046, 0.016],
})
const fox = () => canine({
  name: 'fox', s: 0.56, leg: 0.8, mane: 0.96, coat: hex(0xb4551f), back: hex(0x8f3f18), pale: hex(0xe6dccb), sock: hex(0x2a1d18),
  earBack: hex(0x1e1714), tail: 1.7, tailTip: hex(0xeee6d8), iris: hex(0xd08a2a), ears: 1.0, muzzle: 0.85, brush: [0.04, 0.085, 0.09, 0.03],
})

// --------------------------------------------------------------------- deer
const antler = hex(0x6b4e33), antlerTip = hex(0xd9c7a0)
const horn = (t: number): V => {
  const k = step(0.45, 1, t)
  return [antler[0] + (antlerTip[0] - antler[0]) * k, antler[1] + (antlerTip[1] - antler[1]) * k, antler[2] + (antlerTip[2] - antler[2]) * k]
}
const curve = (points: V[], n: number): V[] => {
  // A smooth path through the points (Catmull–Rom).
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!
  return Array.from({ length: n + 1 }, (_, k) => {
    const u = (k / n) * (points.length - 1), i = Math.min(points.length - 2, Math.floor(u)), t = u - i
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    return [0, 1, 2].map((x) => 0.5 * (2 * b[x]! + (c[x]! - a[x]!) * t + (2 * a[x]! - 5 * b[x]! + 4 * c[x]! - d[x]!) * t * t + (3 * b[x]! - a[x]! - 3 * c[x]! + d[x]!) * t * t * t)) as unknown as V
  })
}
const taper = (n: number, from: number, to: number, power = 1) => Array.from({ length: n + 1 }, (_, i) => from + (to - from) * (i / n) ** power)

function stag(): Kind {
  const coat = hex(0x84553a), mane = hex(0x563522), pale = hex(0xc9a67c), sock = hex(0x74492e), back = hex(0x5f3a22)
  const poll: V = [0, 1.56, 0.86]
  return kind({
    name: 'stag',
    spine: { pelvis: [0, 1.04, -0.5], spine: [0, 1.08, -0.08], chest: [0, 1.03, 0.34], neck1: [0, 1.1, 0.54], neck2: [0, 1.33, 0.72] },
    head: { poll, length: 0.42, pitch: 0.42 },
    jaw: [0, -0.1, 0.22],
    tail: [[0, 1.1, -0.68], [0, 1.03, -0.735], [0, 0.97, -0.75]],
    fore: [[0.12, 0.86, 0.45], [0.13, 0.73, 0.31], [0.115, 0.42, 0.345], [0.115, 0.13, 0.33], [0.115, 0, 0.39]],
    hind: [[0.1, 1.04, -0.5], [0.135, 0.77, -0.35], [0.115, 0.53, -0.62], [0.115, 0.13, -0.52], [0.115, 0, -0.46]],
    foreLook: { r: [0.1, 0.075, 0.062, 0.035, 0.0245, 0.026, 0.0255], foot: 0.042, hoof: true, tones: [coat, sock, sock], hair: 0.014, wide: 0.6 },
    hindLook: { r: [0.17, 0.1, 0.084, 0.037, 0.027, 0.028, 0.026], foot: 0.041, hoof: true, tones: [coat, coat, sock], hair: 0.014, wide: 0.56 },
    body: [
      { bone: 'chest', a: [0, 1.0, 0.46], b: [0, 0.97, 0.1], ra: 0.17, rb: 0.232, wide: 0.72, blend: 0.14, tone: coat, hair: 0.024 },
      { bone: 'spine', a: [0, 0.97, 0.1], b: [0, 1.02, -0.3], ra: 0.232, rb: 0.185, wide: 0.8, blend: 0.14, tone: coat, hair: 0.02 },
      { bone: 'pelvis', a: [0, 1.04, -0.28], b: [0, 1.04, -0.58], ra: 0.185, rb: 0.135, wide: 0.92, blend: 0.12, tone: coat, hair: 0.02 },
      { bone: 'chest', a: [0, 1.18, 0.34], b: [0, 1.185, -0.1], ra: 0.07, rb: 0.06, blend: 0.14, tone: back, hair: 0.03 },
      { bone: 'chest', a: [0, 0.86, 0.5], b: [0, 0.8, 0.2], ra: 0.085, rb: 0.1, wide: 0.8, blend: 0.1, tone: mane, hair: 0.03 },
      { bone: 'chest', a: [0.08, 1.14, 0.3], b: [0.12, 0.87, 0.45], ra: 0.085, rb: 0.09, wide: 0.55, blend: 0.1, tone: coat, hair: 0.018 },
      { bone: 'pelvis', a: [0.06, 1.06, -0.6], b: [0.08, 0.88, -0.6], ra: 0.09, rb: 0.075, wide: 0.8, blend: 0.08, tone: pale, hair: 0.022 },
      { bone: 'neck1', a: [0, 1.34, 0.74], b: [0, 1.06, 0.5], ra: 0.125, rb: 0.175, wide: 0.74, blend: 0.12, tone: mane, hair: 0.05 },
      { bone: 'neck1', a: [0, 1.22, 0.76], b: [0, 0.96, 0.56], ra: 0.075, rb: 0.1, wide: 0.7, blend: 0.08, tone: mane, hair: 0.075 },
      { bone: 'neck2', a: [0, 1.54, 0.88], b: [0, 1.34, 0.74], ra: 0.085, rb: 0.125, wide: 0.8, blend: 0.09, tone: mane, hair: 0.035 },
      { bone: 'tail1', a: [0, 1.12, -0.66], b: [0, 1.03, -0.735], ra: 0.036, rb: 0.034, blend: 0.03, tone: pale, hair: 0.03 },
      { bone: 'tail2', a: [0, 1.03, -0.735], b: [0, 0.97, -0.745], ra: 0.034, rb: 0.018, blend: 0.02, tone: coat, hair: 0.03 },
    ],
    skull: [
      { bone: 'head', a: [0, 0.035, 0.32], b: [0, 0.02, 0.05], ra: 0.13, rb: 0.15, wide: 0.92, blend: 0.1, tone: coat, hair: 0.03 },
      { bone: 'head', a: [0.075, -0.07, 0.3], b: [0.07, -0.08, 0.08], ra: 0.08, rb: 0.1, blend: 0.1, tone: coat, hair: 0.025 },
      { bone: 'head', a: [0.075, 0.08, 0.4], b: [0.09, 0.085, 0.28], ra: 0.048, rb: 0.05, blend: 0.06, tone: coat, hair: 0.015 },
      { bone: 'head', a: [0, -0.035, 0.89], b: [0, 0.005, 0.38], ra: 0.083, rb: 0.118, wide: 0.86, blend: 0.08, tone: coat, hair: 0.01 },
      { bone: 'jaw', a: [0, -0.112, 0.82], b: [0, -0.13, 0.2], ra: 0.036, rb: 0.068, wide: 0.95, blend: 0.018, tone: pale, hair: 0.014 },
      { bone: 'head', a: [0, -0.032, 0.945], b: [0, -0.02, 0.91], ra: 0.064, rb: 0.066, wide: 1.1, blend: 0.015, tone: nose, gloss: 0.8 },
    ],
    eye: { at: [0.1, 0.06, 0.38], r: 0.034, iris: hex(0x4a2a16), out: [1, 0.2, 0.42] },
    ear: { at: [0.105, 0.085, 0.07], up: [0.86, 0.66, -0.2], face: [0.4, -0.2, 0.95], length: 0.46, width: 0.21, outside: hex(0x7a4c30), inside: hex(0xc7ab8d), round: 0.1, hair: 0.008 },
    paint: (p, n, tone) => {
      if (p[2] < 0.55 && p[1] > 0.7) {
        blend(tone, back, step(0.5, 1, n[1]) * step(1.1, 1.25, p[1]) * 0.75)
        blend(tone, pale, step(-0.4, -0.95, n[1]) * 0.55)
      }
      const k = mottle(p, 13, 0.06)
      for (let i = 0; i < 3; i++) tone[i]! *= k
    },
    marks: (at, k) => [
      { a: at([0.05, -0.075, 0.9]), b: at([0.05, -0.1, 0.72]), r: 0.05 * k, tone: pale, strength: 0.8 },
      { a: at([0.05, -0.082, 0.92]), b: at([0.075, -0.098, 0.5]), r: 0.012 * k, tone: gum },
      { a: at([0.1, 0.055, 0.42]), b: at([0.115, 0.06, 0.33]), r: 0.034 * k, tone: nose, soft: 0.6 },
      { a: at([0.05, -0.02, 0.965]), b: at([0.056, -0.012, 0.935]), r: 0.016 * k, tone: [0, 0, 0], soft: 0.4 },
    ],
    extras: ({ at }, _skin, coarse) => {
      const o = at([0.055, 0.15, 0.2])
      const p = (x: number, y: number, z: number): V => [o[0] + x, o[1] + y, o[2] + z]
      const n = coarse ? 5 : 12, m = coarse ? 3 : 7, sides = coarse ? 4 : 7
      const t = (points: V[], a: number, b: number, k = m) => tube(id('head'), curve(points, k), taper(k, a, b, 1.3), horn, sides, 0.4)
      const beam = t([p(0, -0.03, 0), p(0.045, 0.1, -0.05), p(0.13, 0.28, -0.12), p(0.21, 0.46, -0.13), p(0.25, 0.63, -0.06), p(0.24, 0.78, 0.03)], 0.026, 0.007, n)
      return [
        beam,
        t([p(0.018, 0.03, -0.01), p(0.04, 0.06, 0.12), p(0.055, 0.16, 0.23), p(0.055, 0.25, 0.27)], 0.019, 0.004),
        t([p(0.055, 0.13, -0.06), p(0.1, 0.17, 0.05), p(0.125, 0.27, 0.13)], 0.016, 0.004),
        t([p(0.165, 0.36, -0.13), p(0.225, 0.4, 0.0), p(0.25, 0.49, 0.08)], 0.016, 0.004),
        t([p(0.25, 0.62, -0.065), p(0.31, 0.71, -0.07), p(0.335, 0.81, -0.03)], 0.014, 0.004),
        t([p(0.245, 0.67, -0.04), p(0.2, 0.77, -0.08), p(0.17, 0.86, -0.07)], 0.013, 0.004),
      ].flatMap((x) => both(x))
    },
    cell: 0.0135, soft: 0.016, graze: [1.2, 1.1], lie: 0.32, walk: 1.5, run: 3.4, fast: 'trot', girth: 0.17,
  })
}

function elk(): Kind {
  const coat = hex(0x3f2a1e), back = hex(0x5a4334), pale = hex(0x8d7a66), sock = hex(0x9c8d7a), dark = hex(0x241812)
  const poll: V = [0, 1.76, 1.1]
  return kind({
    name: 'elk',
    spine: { pelvis: [0, 1.4, -0.62], spine: [0, 1.46, -0.08], chest: [0, 1.4, 0.44], neck1: [0, 1.48, 0.68], neck2: [0, 1.62, 0.92] },
    head: { poll, length: 0.66, pitch: 0.5 },
    jaw: [0, -0.1, 0.2],
    tail: [[0, 1.45, -0.86], [0, 1.38, -0.91], [0, 1.33, -0.92]],
    fore: [[0.16, 1.16, 0.56], [0.17, 0.98, 0.39], [0.145, 0.56, 0.44], [0.145, 0.17, 0.42], [0.145, 0, 0.5]],
    hind: [[0.13, 1.38, -0.62], [0.175, 1.03, -0.42], [0.145, 0.7, -0.79], [0.145, 0.17, -0.66], [0.145, 0, -0.58]],
    foreLook: { r: [0.15, 0.105, 0.083, 0.047, 0.032, 0.034, 0.033], foot: 0.06, hoof: true, tones: [coat, sock, sock], hair: 0.022, wide: 0.6 },
    hindLook: { r: [0.23, 0.13, 0.108, 0.048, 0.035, 0.037, 0.034], foot: 0.058, hoof: true, tones: [coat, back, sock], hair: 0.022, wide: 0.56 },
    body: [
      { bone: 'chest', a: [0, 1.36, 0.58], b: [0, 1.3, 0.12], ra: 0.235, rb: 0.325, wide: 0.68, blend: 0.18, tone: coat, hair: 0.035 },
      { bone: 'spine', a: [0, 1.3, 0.12], b: [0, 1.38, -0.4], ra: 0.32, rb: 0.24, wide: 0.77, blend: 0.18, tone: coat, hair: 0.03 },
      { bone: 'pelvis', a: [0, 1.4, -0.38], b: [0, 1.39, -0.74], ra: 0.24, rb: 0.17, wide: 0.9, blend: 0.15, tone: back, hair: 0.028 },
      { bone: 'chest', a: [0, 1.66, 0.44], b: [0, 1.58, -0.08], ra: 0.13, rb: 0.09, wide: 0.8, blend: 0.2, tone: back, hair: 0.055 },
      { bone: 'chest', a: [0, 1.16, 0.62], b: [0, 1.06, 0.24], ra: 0.12, rb: 0.13, wide: 0.75, blend: 0.14, tone: dark, hair: 0.04 },
      { bone: 'chest', a: [0.1, 1.56, 0.36], b: [0.16, 1.18, 0.55], ra: 0.13, rb: 0.13, wide: 0.55, blend: 0.14, tone: coat, hair: 0.028 },
      { bone: 'neck1', a: [0, 1.62, 0.94], b: [0, 1.42, 0.62], ra: 0.18, rb: 0.26, wide: 0.68, blend: 0.16, tone: coat, hair: 0.05 },
      { bone: 'neck2', a: [0, 1.75, 1.14], b: [0, 1.62, 0.94], ra: 0.135, rb: 0.18, wide: 0.72, blend: 0.12, tone: coat, hair: 0.04 },
      { bone: 'tail1', a: [0, 1.46, -0.84], b: [0, 1.36, -0.91], ra: 0.045, rb: 0.03, blend: 0.04, tone: back, hair: 0.03 },
    ],
    skull: [
      { bone: 'head', a: [0, 0.03, 0.3], b: [0, 0.01, 0.04], ra: 0.115, rb: 0.135, wide: 0.9, blend: 0.1, tone: coat, hair: 0.03 },
      { bone: 'head', a: [0.065, -0.07, 0.3], b: [0.06, -0.08, 0.08], ra: 0.075, rb: 0.09, blend: 0.1, tone: coat, hair: 0.03 },
      { bone: 'head', a: [0.07, 0.07, 0.36], b: [0.08, 0.07, 0.26], ra: 0.04, rb: 0.042, blend: 0.05, tone: coat, hair: 0.015 },
      { bone: 'head', a: [0, -0.005, 0.8], b: [0, 0.015, 0.34], ra: 0.095, rb: 0.1, wide: 0.84, blend: 0.08, tone: coat, hair: 0.014 },
      // The overhanging upper lip.
      { bone: 'head', a: [0, -0.05, 0.94], b: [0, -0.02, 0.8], ra: 0.082, rb: 0.092, wide: 0.95, blend: 0.05, tone: pale, hair: 0.012 },
      { bone: 'jaw', a: [0, -0.118, 0.8], b: [0, -0.13, 0.2], ra: 0.035, rb: 0.062, wide: 1, blend: 0.016, tone: pale, hair: 0.014 },
      // The bell.
      { bone: 'jaw', a: [0, -0.16, 0.2], b: [-0, -0.42, 0.02], ra: 0.05, rb: 0.028, wide: 0.7, blend: 0.06, tone: dark, hair: 0.08 },
    ],
    eye: { at: [0.09, 0.05, 0.34], r: 0.024, iris: hex(0x3a2114), out: [1, 0.2, 0.36] },
    ear: { at: [0.09, 0.085, 0.05], up: [0.8, 0.72, -0.3], face: [0.45, -0.15, 0.9], length: 0.38, width: 0.19, outside: hex(0x5b4331), inside: hex(0xb49f86), round: 0.1, hair: 0.012 },
    paint: (p, n, tone) => {
      if (p[2] < 0.7 && p[1] > 0.95) {
        blend(tone, back, step(0.35, 1, n[1]) * step(1.35, 1.7, p[1]) * 0.8)
        blend(tone, dark, step(-0.2, -0.9, n[1]) * 0.6)
      }
      const k = mottle(p, 9, 0.07)
      for (let i = 0; i < 3; i++) tone[i]! *= k
    },
    marks: (at, k) => [
      { a: at([0.05, -0.105, 0.92]), b: at([0.07, -0.1, 0.5]), r: 0.01 * k, tone: gum },
      { a: at([0.1, 0.05, 0.37]), b: at([0.11, 0.05, 0.31]), r: 0.026 * k, tone: nose, soft: 0.6 },
      { a: at([0.062, -0.03, 0.965]), b: at([0.074, -0.01, 0.92]), r: 0.021 * k, tone: [0.01, 0.008, 0.007], soft: 0.45 },
    ],
    extras: ({ at }, _skin, coarse) => {
      const o = at([0.06, 0.14, 0.14])
      const p = (x: number, y: number, z: number): V => [o[0] + x, o[1] + y, o[2] + z]
      // A beam out sideways, then a broad palm tipped up, tines on its rim.
      const up: V = [-0.5, 0.86, 0.1]
      const palm = hex(0x84694a), rim = hex(0xcdb88f)
      const f = (a: V, b: V, ra: number, rb: number, tone: V, wide = 1): Flesh => ({ bone: 'head', a, b, ra, rb, wide, across: up, blend: 0.03, tone, gloss: 0.35 })
      const list: Flesh[] = [
        f(p(-0.02, 0, 0), p(0.2, 0.06, 0), 0.034, 0.03, antler),
        f(p(0.2, 0.06, 0), p(0.34, 0.12, -0.04), 0.03, 0.07, palm, 0.5),
        f(p(0.36, 0.14, 0.02), p(0.52, 0.27, -0.2), 0.12, 0.16, palm, 0.16),
        f(p(0.42, 0.18, -0.12), p(0.5, 0.28, -0.34), 0.13, 0.11, palm, 0.16),
      ]
      for (const [a, b] of [
        [p(0.3, 0.1, 0.03), p(0.36, 0.2, 0.3)], [p(0.4, 0.15, 0.08), p(0.52, 0.31, 0.26)], [p(0.52, 0.24, 0.0), p(0.7, 0.45, 0.1)],
        [p(0.6, 0.31, -0.12), p(0.78, 0.53, -0.08)], [p(0.62, 0.33, -0.24), p(0.76, 0.54, -0.28)], [p(0.56, 0.31, -0.36), p(0.66, 0.5, -0.47)],
        [p(0.48, 0.27, -0.42), p(0.52, 0.42, -0.56)],
      ] as const) list.push(f(a, b, 0.024, 0.008, rim))
      const c = coarse ? 0.034 : 0.0155
      const horns = sculpt({ flesh: list, bones, soft: 0, cell: { x: () => c, y: () => c, z: () => c } })
      return [horns]
    },
    cell: 0.0185, soft: 0.022, graze: [1.15, 1.15], lie: 0.3, walk: 2, run: 4.4, fast: 'trot', girth: 0.23,
  })
}

// ------------------------------------------------------------- boar and bear
function boar(): Kind {
  const coat = hex(0x4c3c31), back = hex(0x2c231e), pale = hex(0x85705a), sock = hex(0x231b17), skin = hex(0x5a433b)
  return kind({
    name: 'boar',
    spine: { pelvis: [0, 0.6, -0.4], spine: [0, 0.65, -0.08], chest: [0, 0.62, 0.22], neck1: [0, 0.63, 0.38], neck2: [0, 0.65, 0.47] },
    head: { poll: [0, 0.7, 0.53], length: 0.46, pitch: 0.5 },
    jaw: [0, -0.16, 0.22],
    tail: [[0, 0.66, -0.56], [0, 0.55, -0.62], [0, 0.44, -0.62]],
    fore: [[0.105, 0.47, 0.3], [0.115, 0.37, 0.19], [0.1, 0.2, 0.225], [0.1, 0.075, 0.215], [0.1, 0, 0.255]],
    hind: [[0.1, 0.56, -0.4], [0.12, 0.39, -0.29], [0.1, 0.245, -0.47], [0.1, 0.075, -0.405], [0.1, 0, -0.365]],
    foreLook: { r: [0.1, 0.07, 0.055, 0.032, 0.025, 0.026, 0.025], foot: 0.032, hoof: true, tones: [coat, sock, sock], hair: 0.02, wide: 0.6 },
    hindLook: { r: [0.15, 0.09, 0.07, 0.032, 0.026, 0.027, 0.025], foot: 0.031, hoof: true, tones: [coat, coat, sock], hair: 0.02, wide: 0.58 },
    body: [
      { bone: 'chest', a: [0, 0.61, 0.34], b: [0, 0.58, 0.02], ra: 0.205, rb: 0.232, wide: 0.68, blend: 0.12, tone: coat, hair: 0.04 },
      { bone: 'spine', a: [0, 0.58, 0.02], b: [0, 0.59, -0.28], ra: 0.23, rb: 0.182, wide: 0.74, blend: 0.12, tone: coat, hair: 0.035 },
      { bone: 'pelvis', a: [0, 0.6, -0.28], b: [0, 0.58, -0.48], ra: 0.18, rb: 0.125, wide: 0.85, blend: 0.1, tone: coat, hair: 0.032 },
      { bone: 'chest', a: [0, 0.82, 0.28], b: [0, 0.76, -0.12], ra: 0.065, rb: 0.05, wide: 0.6, blend: 0.12, tone: back, hair: 0.085 },
      { bone: 'neck1', a: [0, 0.71, 0.52], b: [0, 0.64, 0.3], ra: 0.175, rb: 0.21, wide: 0.72, blend: 0.12, tone: coat, hair: 0.05 },
      { bone: 'neck2', a: [0, 0.82, 0.5], b: [0, 0.83, 0.32], ra: 0.05, rb: 0.055, wide: 0.6, blend: 0.1, tone: back, hair: 0.085 },
      { bone: 'tail1', a: [0, 0.67, -0.55], b: [0, 0.55, -0.62], ra: 0.018, rb: 0.012, blend: 0.03, tone: coat, hair: 0.01 },
      { bone: 'tail2', a: [0, 0.55, -0.62], b: [0, 0.46, -0.62], ra: 0.012, rb: 0.01, blend: 0.01, tone: coat, hair: 0.012 },
      { bone: 'tail3', a: [0, 0.46, -0.62], b: [0, 0.38, -0.6], ra: 0.017, rb: 0.007, blend: 0.01, tone: back, hair: 0.05 },
    ],
    skull: [
      { bone: 'head', a: [0, 0.03, 0.34], b: [0, 0.02, 0.05], ra: 0.165, rb: 0.24, wide: 0.78, blend: 0.12, tone: coat, hair: 0.06 },
      { bone: 'head', a: [0.11, -0.12, 0.32], b: [0.12, -0.12, 0.06], ra: 0.1, rb: 0.14, blend: 0.1, tone: pale, hair: 0.06 },
      { bone: 'head', a: [0, -0.03, 0.9], b: [0, 0.0, 0.4], ra: 0.073, rb: 0.135, wide: 0.86, blend: 0.08, tone: coat, hair: 0.02 },
      { bone: 'jaw', a: [0, -0.125, 0.8], b: [0, -0.17, 0.24], ra: 0.042, rb: 0.09, wide: 1, blend: 0.02, tone: pale, hair: 0.03 },
      { bone: 'head', a: [0, -0.03, 0.975], b: [0, -0.03, 0.965], ra: 0.086, rb: 0.088, wide: 0.42, across: [0, 0.25, 1], blend: 0.014, tone: skin, gloss: 0.5 },
    ],
    eye: { at: [0.1, 0.07, 0.42], r: 0.02, iris: hex(0x3b2013), out: [0.95, 0.25, 0.55] },
    ear: { at: [0.13, 0.17, 0.1], up: [0.45, 1, 0.05], face: [0.5, 0, 1], length: 0.32, width: 0.24, outside: back, inside: hex(0x4a372e), round: 0.15, hair: 0.03 },
    paint: (p, n, tone) => {
      if (p[2] < 0.6 && p[1] > 0.4) blend(tone, back, step(0.55, 0.98, n[1]) * 0.7)
      const k = mottle(p, 24, 0.09)
      for (let i = 0; i < 3; i++) tone[i]! *= k
    },
    marks: (at, k) => [
      { a: at([0.04, -0.092, 0.92]), b: at([0.095, -0.1, 0.42]), r: 0.014 * k, tone: gum },
      { a: at([0.03, -0.02, 1.03]), b: at([0.03, -0.036, 1.0]), r: 0.02 * k, tone: [0.004, 0.003, 0.003], soft: 0.35 },
      { a: at([0.1, 0.07, 0.45]), b: at([0.11, 0.07, 0.39]), r: 0.028 * k, tone: nose, soft: 0.6 },
    ],
    extras: ({ at, k }) => {
      const lower = tube(id('jaw'), curve([at([0.05, -0.12, 0.7]), at([0.105, -0.08, 0.735]), at([0.135, -0.0, 0.72]), at([0.125, 0.075, 0.665])], 8), taper(8, 0.024 * k, 0.004 * k, 1.5), () => tooth, 6, 0.75)
      const upper = tube(id('head'), curve([at([0.07, -0.06, 0.66]), at([0.12, -0.06, 0.67]), at([0.14, -0.015, 0.65])], 5), taper(5, 0.022 * k, 0.007 * k), () => tooth, 6, 0.7)
      return [...both(lower, 'jaw'), ...both(upper)]
    },
    cell: 0.0105, soft: 0.014, graze: [0.75, 0.8], lie: 0.42, walk: 0.8, run: 2.1, fast: 'trot', girth: 0.17,
  })
}

function bear(): Kind {
  const coat = hex(0x5a3a22), back = hex(0x7c5733), sock = hex(0x3f2818), muzzle = hex(0x9a7448)
  return kind({
    name: 'bear',
    spine: { pelvis: [0, 0.82, -0.5], spine: [0, 0.88, -0.08], chest: [0, 0.84, 0.34], neck1: [0, 0.88, 0.54], neck2: [0, 0.92, 0.7] },
    head: { poll: [0, 0.965, 0.85], length: 0.47, pitch: 0.32 },
    jaw: [0, -0.12, 0.26],
    tail: [[0, 0.92, -0.74], [0, 0.88, -0.8], [0, 0.84, -0.83]],
    fore: [[0.19, 0.74, 0.44], [0.215, 0.52, 0.29], [0.195, 0.17, 0.36], [0.195, 0.06, 0.42], [0.195, 0, 0.55]],
    hind: [[0.17, 0.76, -0.5], [0.215, 0.49, -0.33], [0.185, 0.15, -0.6], [0.185, 0.055, -0.45], [0.185, 0, -0.33]],
    foreLook: { r: [0.17, 0.13, 0.118, 0.086, 0.082, 0.08, 0.078], foot: 0.078, hoof: false, tones: [coat, sock, sock], hair: 0.05, wide: 0.72 },
    hindLook: { r: [0.235, 0.15, 0.135, 0.09, 0.082, 0.075, 0.074], foot: 0.072, hoof: false, tones: [coat, sock, sock], hair: 0.05, wide: 0.68 },
    body: [
      { bone: 'chest', a: [0, 0.82, 0.46], b: [0, 0.76, 0.06], ra: 0.255, rb: 0.32, wide: 0.82, blend: 0.17, tone: coat, hair: 0.065 },
      { bone: 'spine', a: [0, 0.76, 0.06], b: [0, 0.77, -0.36], ra: 0.32, rb: 0.3, wide: 0.86, blend: 0.17, tone: coat, hair: 0.065 },
      { bone: 'pelvis', a: [0, 0.8, -0.36], b: [0, 0.77, -0.62], ra: 0.29, rb: 0.2, wide: 0.95, blend: 0.15, tone: coat, hair: 0.065 },
      { bone: 'chest', a: [0, 1.05, 0.34], b: [0, 1.0, -0.02], ra: 0.135, rb: 0.12, wide: 0.95, blend: 0.18, tone: back, hair: 0.085 },
      { bone: 'chest', a: [0.12, 1.0, 0.26], b: [0.19, 0.76, 0.43], ra: 0.13, rb: 0.14, wide: 0.7, blend: 0.14, tone: coat, hair: 0.06 },
      { bone: 'neck1', a: [0, 0.91, 0.72], b: [0, 0.85, 0.46], ra: 0.185, rb: 0.25, wide: 0.88, blend: 0.14, tone: coat, hair: 0.07 },
      { bone: 'neck2', a: [0, 0.94, 0.86], b: [0, 0.91, 0.72], ra: 0.14, rb: 0.18, wide: 0.92, blend: 0.12, tone: coat, hair: 0.06 },
      { bone: 'tail1', a: [0, 0.92, -0.72], b: [0, 0.86, -0.82], ra: 0.05, rb: 0.035, blend: 0.06, tone: coat, hair: 0.05 },
    ],
    skull: [
      { bone: 'head', a: [0, 0.07, 0.38], b: [0, 0.03, 0.1], ra: 0.2, rb: 0.265, wide: 1, blend: 0.14, tone: coat, hair: 0.08 },
      { bone: 'head', a: [0.16, -0.05, 0.34], b: [0.17, -0.05, 0.1], ra: 0.13, rb: 0.17, blend: 0.12, tone: coat, hair: 0.12 },
      { bone: 'head', a: [0.085, 0.14, 0.5], b: [0.1, 0.17, 0.34], ra: 0.065, rb: 0.075, blend: 0.08, tone: coat, hair: 0.04 },
      { bone: 'head', a: [0, 0.0, 0.9], b: [0, 0.03, 0.5], ra: 0.115, rb: 0.16, wide: 0.92, blend: 0.08, tone: muzzle, hair: 0.018 },
      { bone: 'jaw', a: [0, -0.118, 0.83], b: [0, -0.13, 0.36], ra: 0.055, rb: 0.095, wide: 1.05, blend: 0.02, tone: muzzle, hair: 0.025 },
      { bone: 'head', a: [0, 0.05, 0.985], b: [0, 0.05, 0.945], ra: 0.056, rb: 0.056, wide: 1.2, blend: 0.014, tone: nose, gloss: 0.8 },
    ],
    eye: { at: [0.12, 0.09, 0.54], r: 0.024, iris: hex(0x4a2a12), out: [0.7, 0.2, 0.85] },
    ear: { at: [0.2, 0.24, 0.2], up: [0.5, 1, -0.05], face: [0.35, 0, 1], length: 0.2, width: 0.23, outside: coat, inside: hex(0x6a4c33), round: 1, hair: 0.045 },
    paint: (p, n, tone) => {
      if (p[1] > 0.5 && p[2] < 0.8) blend(tone, back, step(0.2, 1, n[1]) * step(0.8, 1.15, p[1]) * 0.7)
      const k = mottle(p, 11, 0.08)
      for (let i = 0; i < 3; i++) tone[i]! *= k
    },
    marks: (at, k) => [
      { a: at([0.055, -0.07, 0.92]), b: at([0.12, -0.075, 0.46]), r: 0.014 * k, tone: gum },
      { a: at([0.1, 0.09, 0.58]), b: at([0.13, 0.1, 0.52]), r: 0.03 * k, tone: nose, soft: 0.6 },
      { a: at([0.032, 0.04, 1.0]), b: at([0.05, 0.04, 0.97]), r: 0.016 * k, tone: [0.003, 0.003, 0.003], soft: 0.4 },
    ],
    extras: ({ at, k }, _skin, coarse) => {
      const list = [
        ...both(tube(id('head'), [[0.048, -0.05, 0.86], [0.05, -0.09, 0.868], [0.048, -0.12, 0.86]].map((v) => at(v as unknown as V)), [0.019 * k, 0.015 * k, 0.003 * k], () => tooth, 5, 0.8)),
        ...both(tube(id('jaw'), [[0.034, -0.11, 0.81], [0.035, -0.075, 0.818], [0.034, -0.05, 0.81]].map((v) => at(v as unknown as V)), [0.016 * k, 0.013 * k, 0.003 * k], () => tooth, 5, 0.8), 'jaw'),
      ]
      if (coarse) return list
      const claw = hex(0x2a211b)
      for (const [end, x, z, l] of [['foreL.foot', 0.195, 0.55, 0.075], ['hindL.foot', 0.185, -0.335, 0.045]] as const)
        for (let i = -2; i <= 2; i++) {
          const cx = x + i * 0.032, cz = z - Math.abs(i) * 0.012 - 0.018
          const c = tube(id(end), [[cx, 0.05, cz], [cx + i * 0.002, 0.045, cz + l * 0.6], [cx + i * 0.003, 0.012, cz + l]], [0.011, 0.0085, 0.002], () => claw, 5, 0.6)
          list.push(...both(c, end.replace('L', 'R') as Bone))
        }
      return list
    },
    cell: 0.0135, soft: 0.02, graze: [0.95, 0.95], lie: 0.42, walk: 1.35, run: 3.1, fast: 'bound', girth: 0.27,
  })
}

// --------------------------------------------------------------------- hare
function hare(): Kind {
  const coat = hex(0x8f7455), back = hex(0x5f4a36), pale = hex(0xd8cbb6), sock = hex(0xa98d6c)
  const poll: V = [0, 0.225, 0.13]
  return kind({
    name: 'hare',
    spine: { pelvis: [0, 0.15, -0.12], spine: [0, 0.175, -0.04], chest: [0, 0.15, 0.06], neck1: [0, 0.175, 0.1], neck2: [0, 0.2, 0.117] },
    head: { poll, length: 0.106, pitch: 0.42 },
    jaw: [0, -0.12, 0.3],
    tail: [[0, 0.125, -0.195], [0, 0.135, -0.21], [0, 0.145, -0.22]],
    fore: [[0.034, 0.128, 0.098], [0.038, 0.094, 0.066], [0.034, 0.038, 0.094], [0.034, 0.014, 0.1], [0.034, 0, 0.124]],
    hind: [[0.05, 0.13, -0.1], [0.074, 0.1, -0.01], [0.062, 0.03, -0.135], [0.062, 0.014, -0.04], [0.062, 0, 0.0]],
    foreLook: { r: [0.026, 0.02, 0.016, 0.0115, 0.0105, 0.0105, 0.01], foot: 0.0115, hoof: false, tones: [coat, coat, sock], hair: 0.006 },
    hindLook: { r: [0.062, 0.042, 0.032, 0.017, 0.0145, 0.0135, 0.013], foot: 0.0135, hoof: false, tones: [coat, coat, sock], hair: 0.008, wide: 0.6 },
    body: [
      { bone: 'chest', a: [0, 0.142, 0.092], b: [0, 0.145, 0.01], ra: 0.05, rb: 0.066, wide: 0.86, blend: 0.035, tone: coat, hair: 0.012 },
      { bone: 'spine', a: [0, 0.147, 0.01], b: [0, 0.135, -0.09], ra: 0.066, rb: 0.084, wide: 0.86, blend: 0.035, tone: coat, hair: 0.012 },
      { bone: 'pelvis', a: [0, 0.13, -0.09], b: [0, 0.108, -0.145], ra: 0.083, rb: 0.07, wide: 0.95, blend: 0.035, tone: coat, hair: 0.012 },
      { bone: 'neck1', a: [0, 0.21, 0.13], b: [0, 0.165, 0.085], ra: 0.036, rb: 0.05, blend: 0.03, tone: coat, hair: 0.012 },
      { bone: 'tail1', a: [0, 0.12, -0.195], b: [0, 0.145, -0.213], ra: 0.02, rb: 0.021, blend: 0.01, tone: hex(0xf0ebe0), hair: 0.014 },
    ],
    skull: [
      { bone: 'head', a: [0, 0.05, 0.42], b: [0, 0.02, 0.12], ra: 0.215, rb: 0.24, wide: 0.86, blend: 0.14, tone: coat, hair: 0.05 },
      { bone: 'head', a: [0.09, -0.08, 0.5], b: [0.11, -0.09, 0.2], ra: 0.13, rb: 0.15, blend: 0.12, tone: coat, hair: 0.06 },
      { bone: 'head', a: [0, -0.035, 0.8], b: [0, 0.0, 0.5], ra: 0.145, rb: 0.2, wide: 0.92, blend: 0.1, tone: coat, hair: 0.014 },
      { bone: 'jaw', a: [0, -0.16, 0.7], b: [0, -0.17, 0.36], ra: 0.07, rb: 0.11, blend: 0.05, tone: pale, hair: 0.015 },
      { bone: 'head', a: [0, 0.0, 0.93], b: [0, 0.0, 0.91], ra: 0.036, rb: 0.036, wide: 1.3, blend: 0.02, tone: hex(0x4a3029), gloss: 0.4 },
    ],
    eye: { at: [0.17, 0.09, 0.48], r: 0.072, iris: hex(0x9a5a1e), out: [1, 0.2, 0.25] },
    ear: { at: [0.085, 0.2, 0.18], up: [0.18, 1, -0.32], face: [0.65, 0, 0.75], length: 1.0, width: 0.25, outside: hex(0x86694b), inside: hex(0xb79a86), tip: hex(0x17120f), round: 0.25, hair: 0.003 },
    paint: (p, n, tone) => {
      blend(tone, back, step(0.45, 1, n[1]) * step(0.16, 0.21, p[1]) * 0.6)
      blend(tone, pale, step(-0.3, -0.85, n[1]) * 0.9)
      const k = mottle(p, 95, 0.09)
      for (let i = 0; i < 3; i++) tone[i]! *= k
    },
    marks: (at, k) => [
      { a: at([0.16, 0.085, 0.56]), b: at([0.18, 0.09, 0.42]), r: 0.085 * k, tone: hex(0x2a1c13), soft: 0.6 },
      { a: at([0.02, -0.08, 0.93]), b: at([0.09, -0.125, 0.7]), r: 0.022 * k, tone: gum },
    ],
    cell: 0.0046, soft: 0.004, graze: [0.5, 1.05], lie: 0.75, walk: 0.55, run: 1.9, fast: 'bound', girth: 0.06,
  })
}

// -------------------------------------------------------------------- sheep
const lumps = (scale: number, depth: number) => (p: V) =>
  depth * (0.5 + 0.5 * Math.sin(p[0] * scale * 1.1 + 1.3 * Math.sin(p[2] * scale * 0.7)) * Math.sin(p[1] * scale + 0.9 * Math.sin(p[0] * scale)) * Math.sin(p[2] * scale * 0.93 + p[1] * scale * 0.4))

function sheep(horned = false): Kind {
  // Wool is left near white: each animal's own fleece colours it.
  const wool = hex(0xf1ece2), face = hex(0x3a322c), sock = hex(0x40372f)
  return kind({
    name: horned ? 'ram' : 'sheep',
    spine: { pelvis: [0, 0.5, -0.25], spine: [0, 0.53, -0.03], chest: [0, 0.51, 0.18], neck1: [0, 0.55, 0.28], neck2: [0, 0.62, 0.35] },
    head: { poll: [0, 0.705, 0.42], length: 0.27, pitch: 0.55 },
    jaw: [0, -0.12, 0.26],
    tail: [[0, 0.56, -0.41], [0, 0.49, -0.45], [0, 0.42, -0.46]],
    fore: [[0.08, 0.42, 0.24], [0.09, 0.34, 0.16], [0.08, 0.195, 0.185], [0.08, 0.062, 0.175], [0.08, 0, 0.205]],
    hind: [[0.08, 0.48, -0.25], [0.1, 0.35, -0.17], [0.085, 0.225, -0.3], [0.085, 0.062, -0.255], [0.085, 0, -0.225]],
    foreLook: { r: [0.075, 0.055, 0.04, 0.0215, 0.0165, 0.0175, 0.0175], foot: 0.025, hoof: true, tones: [wool, sock, sock], hair: 0.012, wide: 0.7 },
    hindLook: { r: [0.11, 0.075, 0.055, 0.0225, 0.0175, 0.018, 0.0175], foot: 0.024, hoof: true, tones: [wool, wool, sock], hair: 0.012, wide: 0.66 },
    body: [
      { bone: 'chest', a: [0, 0.52, 0.24], b: [0, 0.485, 0], ra: 0.165, rb: 0.195, wide: 0.88, blend: 0.1, tone: wool, hair: 0.045 },
      { bone: 'spine', a: [0, 0.485, 0], b: [0, 0.5, -0.2], ra: 0.198, rb: 0.185, wide: 0.92, blend: 0.1, tone: wool, hair: 0.045 },
      { bone: 'pelvis', a: [0, 0.505, -0.2], b: [0, 0.5, -0.33], ra: 0.18, rb: 0.13, wide: 0.96, blend: 0.09, tone: wool, hair: 0.045 },
      { bone: 'neck1', a: [0, 0.62, 0.36], b: [0, 0.54, 0.22], ra: 0.085, rb: 0.135, wide: 0.85, blend: 0.08, tone: wool, hair: 0.045 },
      { bone: 'neck2', a: [0, 0.685, 0.42], b: [0, 0.62, 0.35], ra: 0.055, rb: 0.086, wide: 0.88, blend: 0.06, tone: wool, hair: 0.04 },
      { bone: 'tail1', a: [0, 0.57, -0.4], b: [0, 0.49, -0.45], ra: 0.035, rb: 0.03, blend: 0.03, tone: wool, hair: 0.03 },
      { bone: 'tail2', a: [0, 0.49, -0.45], b: [0, 0.42, -0.455], ra: 0.03, rb: 0.018, blend: 0.02, tone: wool, hair: 0.03 },
    ],
    skull: [
      { bone: 'head', a: [0, 0.04, 0.34], b: [0, 0.03, 0.08], ra: 0.145, rb: 0.17, wide: 0.88, blend: 0.1, tone: face, hair: 0.02 },
      { bone: 'head', a: [0, 0.12, 0.2], b: [0, 0.07, -0.06], ra: 0.075, rb: 0.15, blend: 0.05, tone: wool, hair: 0.06 },
      { bone: 'head', a: [0, -0.02, 0.87], b: [0, 0.02, 0.4], ra: 0.108, rb: 0.14, wide: 0.86, blend: 0.08, tone: face, hair: 0.012 },
      { bone: 'jaw', a: [0, -0.12, 0.8], b: [0, -0.14, 0.24], ra: 0.044, rb: 0.08, blend: 0.02, tone: face, hair: 0.012 },
      { bone: 'head', a: [0, -0.035, 0.93], b: [0, -0.01, 0.9], ra: 0.078, rb: 0.08, wide: 1.1, blend: 0.02, tone: hex(0x221a18), gloss: 0.5 },
    ],
    eye: { at: [0.11, 0.07, 0.4], r: 0.036, iris: hex(0xb98a35), out: [1, 0.2, 0.35] },
    ear: { at: [0.13, 0.06, 0.12], up: [1, 0.05, -0.05], face: [0.05, -0.35, 1], length: 0.5, width: 0.24, outside: face, inside: hex(0x6d5850), round: 0.2, hair: 0.004 },
    paint: (p, n, tone) => {
      const pale = Math.min(...tone) > 0.45 ? 1 : 0
      // Darker, dirtier wool underneath.
      if (pale) for (let i = 0; i < 3; i++) tone[i]! *= (1 - 0.22 * step(0.1, -0.9, n[1])) * mottle(p, 30, 0.04)
    },
    marks: (at, k) => [
      { a: at([0.04, -0.078, 0.92]), b: at([0.08, -0.098, 0.6]), r: 0.013 * k, tone: [0.004, 0.003, 0.003] },
    ],
    extras: ({ at, k }, _skin, coarse) => {
      if (!horned) return []
      // A ridged horn curling back, down and forward past the cheek.
      const n = coarse ? 9 : 26
      const path = Array.from({ length: n + 1 }, (_, i): V => {
        const t = i / n, a = 2.0 + t * 5.0, r = 0.34 - 0.13 * t
        return at([0.11 + 0.3 * t ** 1.2, 0.02 + Math.sin(a) * r + 0.02, 0.1 + Math.cos(a) * r * 0.95])
      })
      const thick = Array.from({ length: n + 1 }, (_, i) => k * (0.098 * (1 - i / n) ** 0.7 + 0.012) * (1 + (coarse ? 0 : 0.1 * (i % 2))))
      const base = hex(0x6f5f4b), tip = hex(0xb9a888)
      return both(tube(id('head'), path, thick, (t) => mid(base, tip, t), coarse ? 5 : 8, 0.25))
    },
    bump: (p) => (p[1] > 0.3 && p[2] < 0.42 && p[2] > -0.42 ? lumps(58, 0.013)(p) * step(0.3, 0.4, p[1]) : 0),
    cell: 0.0088, soft: 0.012, graze: [1.1, 1.15], lie: 0.4, walk: 0.62, run: 1.35, fast: 'bound', girth: 0.17,
  })
}

// -------------------------------------------------------------------- horse
/** The dun horse of the fjords: short, deep in the body, with a clipped
 * standing mane that is dark in the middle. In harness it wears a collar, a
 * pad with a girth, breeching and a halter. */
function horse(harness = false): Kind {
  const coat = hex(0xc09a68), back = hex(0xa67f50), pale = hex(0xe3cfa9), sock = hex(0x4a3a2c), dark = hex(0x1d1815), cream = hex(0xeadfc4)
  const poll: V = [0, 1.62, 0.9]
  const trunk: Flesh[] = [
    { bone: 'chest', a: [0, 1.06, 0.44], b: [0, 1.03, 0.14], ra: 0.235, rb: 0.3, wide: 0.78, blend: 0.16, tone: coat, hair: 0.012 },
    { bone: 'spine', a: [0, 1.02, 0.14], b: [0, 1.04, -0.26], ra: 0.302, rb: 0.292, wide: 0.88, blend: 0.16, tone: coat, hair: 0.012 },
    { bone: 'pelvis', a: [0, 1.09, -0.3], b: [0, 1.1, -0.56], ra: 0.27, rb: 0.215, wide: 1, blend: 0.14, tone: coat, hair: 0.012 },
    { bone: 'pelvis', a: [0.09, 1.1, -0.42], b: [0.1, 1.0, -0.62], ra: 0.17, rb: 0.15, wide: 0.9, blend: 0.1, tone: coat, hair: 0.012 },
    { bone: 'chest', a: [0, 1.3, 0.3], b: [0, 1.26, -0.05], ra: 0.075, rb: 0.07, blend: 0.16, tone: back, hair: 0.014 },
    { bone: 'chest', a: [0.09, 1.2, 0.3], b: [0.14, 0.98, 0.5], ra: 0.12, rb: 0.12, wide: 0.62, blend: 0.12, tone: coat, hair: 0.012 },
    { bone: 'chest', a: [0.06, 0.95, 0.56], b: [0.06, 0.88, 0.4], ra: 0.1, rb: 0.11, blend: 0.1, tone: coat, hair: 0.012 },
  ]
  return kind({
    name: harness ? 'carthorse' : 'horse',
    spine: { pelvis: [0, 1.18, -0.48], spine: [0, 1.22, -0.06], chest: [0, 1.14, 0.32], neck1: [0, 1.2, 0.5], neck2: [0, 1.42, 0.72] },
    head: { poll, length: 0.51, pitch: 0.82 },
    jaw: [0, -0.12, 0.2],
    tail: [[0, 1.26, -0.74], [0, 1.02, -0.86], [0, 0.72, -0.88]],
    fore: [[0.15, 0.98, 0.45], [0.165, 0.82, 0.3], [0.15, 0.46, 0.35], [0.15, 0.145, 0.335], [0.15, 0, 0.405]],
    hind: [[0.12, 1.14, -0.5], [0.17, 0.86, -0.33], [0.145, 0.53, -0.63], [0.145, 0.145, -0.54], [0.145, 0, -0.47]],
    foreLook: { r: [0.15, 0.105, 0.088, 0.054, 0.039, 0.045, 0.043], foot: 0.064, hoof: true, tones: [coat, coat, sock], hair: 0.01, wide: 0.66 },
    hindLook: { r: [0.235, 0.145, 0.118, 0.056, 0.043, 0.046, 0.044], foot: 0.062, hoof: true, tones: [coat, coat, sock], hair: 0.01, wide: 0.62 },
    body: [
      ...trunk,
      { bone: 'neck1', a: [0, 1.42, 0.7], b: [0, 1.13, 0.42], ra: 0.185, rb: 0.245, wide: 0.62, blend: 0.14, tone: coat, hair: 0.012 },
      { bone: 'neck2', a: [0, 1.58, 0.85], b: [0, 1.38, 0.68], ra: 0.13, rb: 0.185, wide: 0.66, blend: 0.1, tone: coat, hair: 0.012 },
      // The mane stands in a crescent, dark between pale outer hairs.
      { bone: 'neck1', a: [0, 1.595, 0.58], b: [0, 1.345, 0.32], ra: 0.088, rb: 0.05, wide: 0.36, blend: 0.02, tone: dark, hair: 0.05 },
      { bone: 'neck2', a: [0, 1.715, 0.79], b: [0, 1.595, 0.58], ra: 0.07, rb: 0.088, wide: 0.36, blend: 0.02, tone: dark, hair: 0.05 },
      { bone: 'tail1', a: [0, 1.27, -0.72], b: [0, 1.04, -0.85], ra: 0.05, rb: 0.062, wide: 0.9, blend: 0.03, tone: cream, hair: 0.045 },
      { bone: 'tail2', a: [0, 1.04, -0.85], b: [0, 0.72, -0.88], ra: 0.066, rb: 0.075, wide: 0.9, blend: 0.03, tone: dark, hair: 0.07 },
      { bone: 'tail3', a: [0, 0.72, -0.88], b: [0, 0.34, -0.87], ra: 0.075, rb: 0.03, wide: 0.9, blend: 0.03, tone: dark, hair: 0.08 },
    ],
    skull: [
      { bone: 'head', a: [0, 0.02, 0.3], b: [0, 0.01, 0.04], ra: 0.165, rb: 0.17, wide: 0.84, blend: 0.1, tone: coat, hair: 0.014 },
      { bone: 'head', a: [0.085, -0.115, 0.26], b: [0.07, -0.09, 0.06], ra: 0.135, rb: 0.13, wide: 0.6, blend: 0.08, tone: coat, hair: 0.012 },
      { bone: 'head', a: [0.085, 0.07, 0.37], b: [0.09, 0.075, 0.26], ra: 0.05, rb: 0.05, blend: 0.06, tone: coat, hair: 0.01 },
      { bone: 'head', a: [0, -0.02, 0.86], b: [0, 0.015, 0.34], ra: 0.115, rb: 0.155, wide: 0.86, blend: 0.08, tone: coat, hair: 0.008 },
      { bone: 'head', a: [0.045, -0.022, 0.93], b: [0.04, -0.035, 0.82], ra: 0.082, rb: 0.088, blend: 0.06, tone: pale, hair: 0.006 },
      { bone: 'jaw', a: [0, -0.115, 0.885], b: [0, -0.13, 0.2], ra: 0.066, rb: 0.09, wide: 0.9, blend: 0.02, tone: pale, hair: 0.008 },
      // The forelock.
      { bone: 'head', a: [0, 0.155, 0.02], b: [0, 0.165, 0.2], ra: 0.05, rb: 0.03, wide: 0.9, blend: 0.03, tone: dark, hair: 0.05 },
    ],
    eye: { at: [0.1, 0.045, 0.36], r: 0.036, iris: hex(0x2c1a10), out: [1, 0.15, 0.3] },
    ear: { at: [0.07, 0.12, -0.02], up: [0.28, 0.82, -0.5], face: [0.5, 0.35, 0.8], length: 0.25, width: 0.14, outside: back, inside: hex(0xd9c39c), tip: dark, round: 0.14, hair: 0.005 },
    paint: (p, n, tone) => {
      const crest = p[2] > 0.2 && p[1] > 1.35 ? step(0.3, 0.06, tone[0]) : 0
      if (crest) blend(tone, cream, crest * step(0.009, 0.018, Math.abs(p[0])))
      else if (p[2] > -0.68 && p[1] > 0.62) {
        blend(tone, pale, step(-0.35, -0.95, n[1]) * 0.6)
        // The stripe along the spine.
        if (p[2] < 0.36 && n[1] > 0.6) blend(tone, dark, step(0.032, 0.016, Math.abs(p[0])) * step(1.2, 1.26, p[1]) * 0.85)
      }
      // Faint bars above the dark knees.
      if (p[1] < 0.62 && p[1] > 0.36) blend(tone, sock, step(0.62, 0.42, p[1]) * (0.75 + 0.25 * Math.sin(p[1] * 95)))
      const k = mottle(p, 11, 0.05)
      for (let i = 0; i < 3; i++) tone[i]! *= k
    },
    marks: (at, k) => [
      { a: at([0.06, -0.075, 0.95]), b: at([0.075, -0.07, 0.72]), r: 0.013 * k, tone: gum },
      { a: at([0.052, 0.01, 0.955]), b: at([0.062, 0.03, 0.93]), r: 0.024 * k, tone: [0.004, 0.003, 0.003], soft: 0.4 },
      { a: at([0.03, -0.03, 0.99]), b: at([0.05, -0.02, 0.93]), r: 0.05 * k, tone: hex(0x6d5c50), strength: 0.75, soft: 0.8 },
      { a: at([0.1, 0.045, 0.4]), b: at([0.115, 0.05, 0.3]), r: 0.038 * k, tone: nose, soft: 0.6 },
    ],
    extras: ({ at }, skin, coarse) => {
      if (!harness) return []
      const leather = hex(0x3a2417), wool = hex(0x8a2f24), iron = hex(0x55504a)
      const n = coarse ? 6 : 14, sides = coarse ? 4 : 6
      // A strap over half the body, from the crest to the belly, on the skin.
      const strap = (bone: Bone, flesh: Flesh[], c: V, lean: number, r: number, tone: V, from = 0, to = Math.PI, lift = 0.4) => {
        const path = Array.from({ length: n + 1 }, (_, i): V => {
          const a = from + ((to - from) * i) / n, up = Math.cos(a), o: V = [Math.sin(a) + 1e-4, up, up * lean]
          const q = touch(flesh, c, o), l = Math.hypot(...o)
          return [Math.max(0, q[0] + (o[0] / l) * r * lift), q[1] + (o[1] / l) * r * lift, q[2] + (o[2] / l) * r * lift]
        })
        return both(tube(id(bone), path, path.map(() => r), () => tone, sides, 0.35), bone)
      }
      const haunch: Flesh[] = [...trunk, { bone: 'hindL.upper', a: [0.12, 1.14, -0.5], b: [0.17, 0.86, -0.33], ra: 0.235, rb: 0.145, wide: 0.62, blend: 0.19, tone: coat }]
      const shoulder: Flesh[] = [...trunk, { bone: 'neck1', a: [0, 1.4, 0.7], b: [0, 1.12, 0.42], ra: 0.17, rb: 0.235, wide: 0.6, blend: 0.14, tone: coat }]
      const line = (bone: Bone, points: V[], r: number, tone: V) => both(tube(id(bone), points, points.map(() => r), () => tone, sides, 0.35), bone)
      return [
        // A stuffed collar with wooden hames, lying back on the shoulder.
        ...strap('chest', shoulder, [0, 1.12, 0.47], -0.42, 0.05, leather),
        ...strap('chest', shoulder, [0, 1.12, 0.43], -0.42, 0.028, hex(0x8a6842), 0.12, 2.5, 1.6),
        // The pad on a folded wool cloth, its girth, and the breeching.
        ...strap('spine', trunk, [0, 1.05, 0.03], 0, 0.034, wool, 0, 1.0),
        ...strap('spine', trunk, [0, 1.05, -0.03], 0, 0.034, wool, 0, 1.0),
        ...strap('spine', trunk, [0, 1.05, 0], 0, 0.022, leather, 0, Math.PI, 1.6),
        ...strap('pelvis', trunk, [0, 1.1, -0.42], 0, 0.013, leather, 0, 1.75),
        ...line('pelvis', Array.from({ length: n + 1 }, (_, i) => {
          const a = 0.35 - (i / n) * (0.35 + Math.PI / 2), o: V = [Math.cos(a) + 1e-4, 0, Math.sin(a)]
          const q = touch(haunch, [0, 1, -0.42], o)
          return [q[0] + o[0] * 0.01, q[1], q[2] + o[2] * 0.01] as V
        }), 0.019, leather),
        ...line('spine', [[0.02, 1.36, 0.02], [0.025, 1.36, -0.2], [0.02, 1.365, -0.42]], 0.011, leather),
        // Rings that carry the shafts.
        ...line('spine', [[0.3, 1.02, 0.03], [0.345, 1.0, 0.03], [0.345, 0.94, 0.03], [0.3, 0.92, 0.03]], 0.012, iron),
        // The halter: noseband, cheek strap and browband.
        ...line('head', [[0, 0.09, 0.62], [0.06, 0.06, 0.62], [0.09, -0.01, 0.62], [0.085, -0.09, 0.62], [0.05, -0.16, 0.62], [0, -0.18, 0.62]].map((q) => { const w = at(q as unknown as V), c = at([0, -0.03, 0.62]), o: V = [w[0] - c[0] + 1e-4, w[1] - c[1], w[2] - c[2]]; return skin(c, o) }), 0.0095, leather),
        ...line('head', [[0.09, -0.02, 0.62], [0.12, -0.02, 0.44], [0.13, 0.0, 0.24], [0.12, 0.08, 0.08], [0.05, 0.17, 0.02]].map((q) => { const w = at(q as unknown as V); return skin([0, w[1], w[2]], [1, 0, 0]) }), 0.0085, leather),
      ]
    },
    cell: 0.0165, soft: 0.02, graze: [1.25, 1.05], lie: 0.34, walk: 1.55, run: 3.6, fast: 'trot', girth: 0.24,
  })
}

const makers = { wolf, fox, stag, elk, boar, bear, hare, sheep: () => sheep(), ram: () => sheep(true), horse: () => horse(), carthorse: () => horse(true) }
export type BeastName = keyof typeof makers
export const beastNames = Object.keys(makers) as BeastName[]
const made = new Map<BeastName, Kind>()
export function beastKind(name: BeastName): Kind {
  let k = made.get(name)
  if (!k) made.set(name, (k = makers[name]()))
  return k
}
