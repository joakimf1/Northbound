// Hens, the cockerel, ravens, gulls and black grouse, sculpted in rigid parts that the game
// moves itself. Pure. Frame: metres, +Y up, facing +Z; every part has its
// origin at its joint. Drawing is in birds.ts.
import { eye, joinSkins, mirror, sculpt, touch, tube, type Flesh, type Skin, type V } from './beast-form.ts'

const bones = ['part']
const hex = (h: number): V => {
  const c = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return [c(((h >> 16) & 255) / 255), c(((h >> 8) & 255) / 255), c((h & 255) / 255)]
}
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const step = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** One flight or tail feather: a keeled blade from `root` along `dir`, which
 * bends down by `droop` and sideways by `sweep`. */
export function feather(root: V, dir: V, up: V, length: number, width: number, droop: number, tone: (t: number, edge: number) => V, blunt = 0.5, sweep = 0): Skin {
  const rows = 7, cols = 2, count = (rows + 1) * (cols + 1)
  const l = Math.hypot(...dir), d: V = [dir[0] / l, dir[1] / l, dir[2] / l]
  let s: V = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]
  const sl = Math.hypot(...s) || 1
  s = [s[0] / sl, s[1] / sl, s[2] / sl]
  const n: V = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]]
  const skin: Skin = {
    position: new Float32Array(count * 3), normal: new Float32Array(count * 3), color: new Float32Array(count * 3),
    coat: new Float32Array(count * 3), comb: new Float32Array(count * 3), joints: new Uint8Array(count * 4),
    weights: new Float32Array(count * 4), index: new Uint32Array(rows * cols * 6),
  }
  let q = 0
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const o = i * (cols + 1) + j, t = i / rows, e = j - 1
      const w = width * 0.5 * Math.min(1, 0.35 + t * 5) * Math.max(0.04, 1 - Math.max(0, (t - blunt) / (1 - blunt)) ** 2) ** 0.6
      const drop = -droop * t * t * length - Math.abs(e) * w * 0.22
      for (let c = 0; c < 3; c++) {
        skin.position[o * 3 + c] = root[c]! + d[c]! * t * length + s[c]! * (e * w - sweep * t ** 2.4 * length) + n[c]! * drop
        skin.normal[o * 3 + c] = n[c]! * 0.95 + s[c]! * e * 0.3
        skin.comb[o * 3 + c] = d[c]!
      }
      skin.color.set(tone(t, Math.abs(e)), o * 3)
      skin.coat.set([0, 0.45, 0.7 + 0.3 * t], o * 3)
      skin.weights[o * 4] = 1
      if (i < rows && j < cols) {
        const k = o + cols + 1
        skin.index.set([o, k, o + 1, o + 1, k, k + 1], q)
        q += 6
      }
    }
  return skin
}

const f = (a: V, b: V, ra: number, rb: number, tone: V, more: Partial<Flesh> = {}): Flesh => ({ bone: 'part', a, b, ra, rb, tone, hair: 1, gloss: 0.3, ...more })
const shape = (flesh: Flesh[], cell: number, paint?: (p: V, n: V, tone: [number, number, number]) => void) =>
  sculpt({ flesh, bones, soft: cell * 0.8, cell: { x: () => cell, y: () => cell, z: () => cell * 1.25 }, paint })
/** A shape that belongs to one side only: sculpted clear of the middle, where
 * the sculptor mirrors, and moved back. */
function limb(flesh: Flesh[], cell: number): Skin {
  const off = 0.12, moved = (p: V): V => [p[0] + off, p[1], p[2]]
  const s = shape(flesh.map((o) => ({ ...o, a: moved(o.a), b: moved(o.b) })), cell)
  const n = s.position.length / 6
  const left: Skin = {
    position: s.position.slice(0, n * 3), normal: s.normal.slice(0, n * 3), color: s.color.slice(0, n * 3), coat: s.coat.slice(0, n * 3),
    comb: s.comb.slice(0, n * 3), joints: s.joints.slice(0, n * 4), weights: s.weights.slice(0, n * 4), index: s.index.slice(0, s.index.length / 2),
  }
  for (let i = 0; i < n; i++) left.position[i * 3]! -= off
  return left
}
const pair = (s: Skin) => [s, mirror(s, 0)]

/** A scaly leg with three toes ahead and one behind, from the hip down. */
function shank(x: number, top: number, foot: number, r: number, toe: number, tone: V, web = false): Skin[] {
  const claw = mix(tone, [0.02, 0.015, 0.01], 0.75)
  const parts = [tube(0, [[x, top, 0], [x, (top + foot) / 2, -r], [x, foot + r, 0]], [r * 1.25, r * 0.85, r * 1.1], () => tone, 7, 0.3)]
  for (const a of [-0.52, 0, 0.52, Math.PI]) {
    const l = a > 3 ? toe * 0.5 : toe, s = Math.sin(a) * l, c = Math.cos(a) * l
    parts.push(tube(0, [[x, foot + r * 0.9, 0], [x + s * 0.5, foot + r * 1.1, c * 0.5], [x + s * 0.85, foot + r * 0.6, c * 0.85], [x + s, foot + r * 0.15, c]], [r * 0.95, r * 0.85, r * 0.65, r * 0.2], (t) => (t > 0.7 ? claw : tone), 5, 0.35))
  }
  if (web) parts.push(feather([x, foot + r * 0.7, 0], [0, 0, 1], [0, 1, 0], toe * 0.86, toe * 0.85, 0, () => mix(tone, [0.5, 0.2, 0.12], 0.3), 0.85))
  return parts
}

// ------------------------------------------------------------------- poultry
const plume = hex(0xf1ece0), beak = hex(0xc9963f), red = hex(0xb01c14), leg = hex(0xb98c2e)

function hen(cock: boolean): Record<string, Skin> {
  // The hen's plumage stays pale: each bird's own colour is laid over it.
  const body = cock ? hex(0x8c2f12) : plume, breast = cock ? hex(0x1b1a1a) : plume
  const hackle = cock ? hex(0xd98424) : plume, wing = cock ? hex(0x5e1f10) : hex(0xd8d0c0), dark = cock ? hex(0x0c1f1c) : hex(0xbdb4a2)
  const flesh = [
    f([0, 0, 0.062], [0, 0, -0.03], 0.066, 0.08, breast, { wide: 0.92, blend: 0.05 }),
    f([0, 0.004, -0.03], [0, 0.05, -0.115], 0.078, 0.038, body, { wide: 0.92, blend: 0.05 }),
    f([0, 0.095, 0.1], [0, 0.03, 0.045], 0.032, 0.062, hackle, { blend: 0.045 }),
    f([0.066, 0.018, 0.036], [0.056, 0.036, -0.105], 0.046, 0.018, wing, { wide: 0.4, blend: 0.008 }),
    f([0.066, 0.002, -0.01], [0.054, 0.022, -0.115], 0.026, 0.011, dark, { wide: 0.4, blend: 0.006 }),
    f([0, -0.03, -0.055], [0, -0.012, -0.105], 0.048, 0.03, cock ? breast : plume, { blend: 0.035 }),
    f([0.044, -0.035, -0.008], [0.045, -0.085, -0.004], 0.034, 0.016, cock ? breast : plume, { blend: 0.02 }),
  ]
  const trunk = [shape(flesh, 0.0092)]
  for (let i = 0; i < 6; i++) {
    const a = 0.1 + i * 0.13
    if (cock) {
      // Sickles arching over and down.
      const sheen = (t: number, e: number) => mix(hex(0x0d2b26), hex(0x16453a), (1 - e) * (0.4 + 0.6 * t))
      trunk.push(...pair(feather([0.008 + i * 0.004, 0.07 - i * 0.004, -0.1], [0.06 + i * 0.05, 1.15 - i * 0.12, -0.75 - i * 0.05], [0, 0.6, 0.8], 0.23 - i * 0.014, 0.028, 0.75 - i * 0.06, sheen, 0.6)))
    } else
      trunk.push(...pair(feather([0.006 + i * 0.003, 0.062 - i * 0.006, -0.105], [Math.sin(a) * 0.7, 0.95 - i * 0.09, -0.8], [0.9, 0, 0.35], 0.098 - i * 0.005, 0.034, 0.05, (t, e) => mix(plume, dark, 0.35 * e + 0.3 * t), 0.75)))
  }
  const skull = [
    f([0, 0.048, 0.024], [0, 0.044, 0.008], 0.024, 0.027, hackle, { blend: 0.02 }),
    f([0, 0.035, 0.004], [0, -0.012, -0.012], 0.025, 0.033, hackle, { blend: 0.02 }),
    f([0.012, 0.045, 0.034], [0.013, 0.038, 0.03], 0.014, 0.014, red, { hair: 0, blend: 0.006 }),
  ]
  const size = cock ? 1.55 : 1
  const comb: Flesh[] = Array.from({ length: 5 }, (_, i) => {
    const z = 0.042 - i * 0.0125, h = (0.017 + 0.007 * Math.sin((i / 4) * Math.PI)) * size
    return f([0, 0.066, z], [0, 0.066 + h, z - 0.004], 0.0062 * size ** 0.5, 0.0034, red, { hair: 0, gloss: 0.25, wide: 0.6, blend: 0.006 })
  })
  comb.push(f([0.006, 0.022, 0.044], [0.007, 0.022 - 0.016 * size, 0.042], 0.0045, 0.0068 * size ** 0.5, red, { hair: 0, gloss: 0.25, wide: 0.6, blend: 0.004 }))
  const at = touch(skull, [0.01, 0.052, 0.03], [1, 0.05, 0.35])
  const head = joinSkins([
    shape(skull, 0.0042), shape(comb, 0.0027),
    tube(0, [[0, 0.043, 0.04], [0, 0.041, 0.056], [0, 0.034, 0.068]], [0.0095, 0.0072, 0.0015], () => beak, 7, 0.4),
    ...pair(eye(0, [at[0] - 0.0022, at[1], at[2]], [1, 0.05, 0.35], 0.0048, hex(0xe08a2a))),
  ])
  return {
    body: joinSkins(trunk), head,
    leg: joinSkins([limb([f([0, 0.0, 0], [0, -0.045, 0.004], 0.024, 0.011, cock ? breast : plume, { blend: 0.02 })], 0.006), ...shank(0, -0.035, -0.14, cock ? 0.0068 : 0.0058, 0.042, leg)]),
  }
}

// ------------------------------------------------ ravens, gulls and grouse
export interface Flyer { body: Skin; head: Skin; folded: Skin; armL: Skin; armR: Skin; handL: Skin; handR: Skin }

export type Fowl = 'raven' | 'gull' | 'grouse'
function flyer(kind: Fowl): Flyer {
  const gull = kind === 'gull', grouse = kind === 'grouse', white = hex(0xe9e6dc)
  const main = grouse ? hex(0x141a2a) : gull ? hex(0xf4f3ee) : hex(0x15151b), back = grouse ? hex(0x35271f) : gull ? hex(0x8a98a5) : hex(0x101015), tip = grouse ? hex(0x2a1f19) : gull ? hex(0x121215) : hex(0x0b0b10)
  const bill = gull ? hex(0xe0a62e) : hex(0x16161a), foot = grouse ? hex(0x4a4038) : gull ? hex(0xd2907a) : hex(0x131316)
  const trunk = [
    shape([
      f([0, -0.004, 0.085], [0, 0, -0.04], 0.058, 0.066, main, { wide: 1, blend: 0.04 }),
      f([0, 0.002, -0.04], [0, 0.004, -0.15], 0.064, 0.026, main, { wide: 1, blend: 0.04 }),
      f([0, 0.052, 0.13], [0, 0.012, 0.07], 0.043, 0.058, main, { blend: 0.035 }),
      ...(gull ? [f([0, 0.05, 0.03], [0, 0.035, -0.09], 0.02, 0.02, back, { wide: 2.4, blend: 0.02 })] : []),
      ...(grouse ? [f([0, -0.018, 0.05], [0, -0.014, -0.05], 0.074, 0.072, main, { wide: 1.08, blend: 0.05 }), f([0, -0.02, -0.12], [0, -0.012, -0.165], 0.036, 0.024, white, { blend: 0.02 })] : []),
    ], 0.0105),
  ]
  // A wedge tail for the raven, a square one for the gull, and for the grouse
  // a lyre whose outer feathers curl away.
  if (grouse)
    for (let i = 0; i < 7; i++) {
      if (i < 4) trunk.push(...pair(feather([0.004 + i * 0.006, 0.006, -0.14], [i * 0.09, -0.1, -1], [0, 1, 0], 0.115, 0.036, 0.03, () => white, 0.8)))
      const out = Math.max(0, i - 2) / 4
      trunk.push(...pair(feather([0.004 + i * 0.005, 0.014, -0.13], [0.03 + i * 0.05, 0.2, -1], [out * 0.35, 1, 0], 0.15 + 0.05 * out, 0.036 - 0.006 * out, 0.04 * out, () => main, 0.85, 0.72 * out)))
    }
  else for (let i = 0; i < 5; i++)
    trunk.push(...pair(feather([0.004 + i * 0.005, 0.01 - i * 0.0012, -0.13], [i * 0.075, -0.05, -1], [0, 1, 0], (gull ? 0.155 : 0.215) - i * (gull ? 0.002 : 0.014), 0.034, 0.02, () => (gull ? main : tip), 0.8)))
  const skull = [
    f([0, 0.02, 0.045], [0, 0.018, 0.02], 0.034, 0.04, main, { blend: 0.025 }),
    f([0, 0.012, 0.02], [0, -0.012, -0.01], 0.038, 0.044, main, { blend: 0.03 }),
    ...(gull || grouse ? [] : [f([0, -0.012, 0.045], [0, -0.035, 0.01], 0.02, 0.032, main, { blend: 0.02 })]),
  ]
  const at = touch(skull, [0.01, 0.028, 0.052], [1, 0.1, 0.35])
  const long = grouse ? 0.03 : gull ? 0.062 : 0.072, deep = grouse ? 0.0125 : gull ? 0.0105 : 0.0155
  const head = joinSkins([
    shape(skull, 0.0062),
    // The red comb over the grouse's eye.
    ...(grouse ? [shape([f([0.022, 0.05, 0.05], [0.026, 0.049, 0.026], 0.0085, 0.0075, red, { hair: 0, gloss: 0.25, wide: 0.7, blend: 0.004 })], 0.0032)] : []),
    // The bill: deep at the root, hooked at the tip.
    tube(0, [[0, 0.018, 0.068], [0, 0.02, 0.068 + long * 0.4], [0, 0.0175, 0.068 + long * 0.8], [0, 0.009, 0.068 + long]], [deep, deep * 0.92, deep * 0.62, deep * 0.12], () => bill, 8, 0.55),
    tube(0, [[0, 0.007, 0.066], [0, 0.0055, 0.068 + long * 0.45], [0, 0.006, 0.068 + long * 0.84]], [deep * 0.62, deep * 0.55, deep * 0.15], (t) => (gull && t > 0.55 ? hex(0xb03a20) : bill), 6, 0.5),
    ...pair(eye(0, [at[0] - 0.0028, at[1], at[2]], [1, 0.1, 0.35], 0.0062, gull ? hex(0xe6c34a) : hex(0x3a2a1c))),
  ])
  // At rest the wings lie along the flanks, tips crossing over the tail.
  const folded = [
    shape([
      f([0.06, 0.02, 0.055], [0.05, 0.024, -0.1], 0.046, 0.03, back, { wide: 0.42, blend: 0.008 }),
      f([0.06, 0.0, 0.03], [0.046, 0.012, -0.14], 0.03, 0.014, back, { wide: 0.42, blend: 0.006 }),
    ], 0.008),
    ...shank(0.03, -0.045, -0.11, 0.0065, 0.045, foot, gull), ...shank(-0.03, -0.045, -0.11, 0.0065, 0.045, foot, gull),
  ]
  for (let i = 0; i < 5; i++)
    folded.push(...pair(feather([0.05 - i * 0.004, 0.03 - i * 0.005, -0.06 - i * 0.008], [-0.13 - i * 0.02, 0.02, -1], [0.75, 0.6, 0], 0.2 + i * 0.012, 0.03, 0.02, (t) => (gull ? mix(back, t > 0.93 ? main : tip, step(0.45, 0.6, t)) : tip), 0.8)))
  // The white patch at the grouse's folded wrist, and the bar behind it.
  if (grouse) for (let i = 0; i < 4; i++) folded.push(...pair(feather([0.079 - i * 0.002, 0.012 - i * 0.012, 0.03 - i * 0.022], [-0.1, 0, -1], [1, 0.25, 0], 0.055, 0.022, 0.05, () => white, 0.6)))
  // Open: an arm with secondaries and a hand with fingered primaries.
  const flat = { across: [0, 1, 0] as V, wide: 0.42 }
  const arm = [limb([f([0, 0, 0.012], [0.19, 0.004, 0.034], 0.03, 0.02, back, { ...flat, blend: 0.02 }), f([0.01, 0.004, -0.02], [0.18, 0.005, 0.0], 0.034, 0.026, back, { ...flat, wide: 0.3, blend: 0.02 })], 0.0095)]
  for (let i = 0; i < 9; i++)
    arm.push(feather([0.012 + i * 0.021, 0.003 - (i % 2) * 0.0015, 0], [0.03 + i * 0.022, 0, -1], [0, 1, 0], 0.142 + i * 0.002, 0.034, 0.05, (t) => (grouse ? mix(white, tip, step(0.42, 0.52, t)) : gull ? mix(back, main, step(0.7, 0.86, t)) : tip), 0.82))
  const hand = [limb([f([-0.005, 0, 0.004], [0.11, 0, -0.01], 0.021, 0.01, back, { ...flat, blend: 0.01 })], 0.008)]
  for (let i = 0; i < 9; i++) {
    const a = 0.28 + (i / 8) ** 1.1 * 1.12
    hand.push(feather([0.004 + i * 0.0135, 0.001 - (i % 2) * 0.0015, 0], [Math.sin(a), 0, -Math.cos(a)], [0, 1, 0], 0.16 + 0.085 * Math.sin((i / 8) * 2.2), gull ? 0.027 : 0.031, 0.05 + i * 0.006, (t) => (gull ? mix(back, t > 0.92 ? main : tip, step(0.62 - i * 0.05, 0.7 - i * 0.05, t)) : tip), 0.72))
  }
  const armL = joinSkins(arm), handL = joinSkins(hand)
  return { body: joinSkins(trunk), head, folded: joinSkins(folded), armL, armR: mirror(armL, 0), handL, handR: mirror(handL, 0) }
}

const once = <P>(make: () => P) => {
  let made: P | undefined
  return () => (made ??= make())
}
export const birds = { hen: once(() => hen(false)), cock: once(() => hen(true)), raven: once(() => flyer('raven')), gull: once(() => flyer('gull')), grouse: once(() => flyer('grouse')) }
/** Where the head, the wings' shoulders and wrists and the legs are jointed. */
export const joints = {
  henNeck: [0, 0.085, 0.092] as V, henHips: [[0.045, -0.06, -0.008], [-0.045, -0.06, -0.008]] as V[],
  neck: [0, 0.055, 0.128] as V, shoulder: [0.042, 0.026, 0.045] as V, wrist: [0.19, 0.003, 0.03] as V,
}
