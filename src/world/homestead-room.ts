// The one room of the smallholding: bed, wall bench, shelf, chest and lamp,
// built by the carpenter in joinery.ts. A pure plan in the house's own metres:
// the origin is the middle of the floor and the door is towards -z.
import { Color, Vector3 } from 'three'
import { hide } from './hall-interior.ts'
import { chest as place, house } from './homestead-layout.ts'
import type { Joinery } from './joinery.ts'

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const X = v(1), Y = v(0, 1), Z = v(0, 0, 1)
/** The inner faces of the log walls, and half the doorway with its posts. */
const wide = house.w / 2 - 0.118, deep = house.d / 2 - 0.118, door = 0.87
/** The root of the lamp's flame: over the chest's end, clear of whoever opens it. */
export const lampFlame = { x: -2.2, y: 1.205, z: 0.86 } as const
const iron = 0x3a3b39

export function homesteadRoom(j: Joinery) {
  sills(j)
  bed(j)
  bench(j)
  shelf(j)
  chest(j)
  lamp(j)
}

/** Hewn sills along the foot of the walls, over the ends of the floor. */
function sills(j: Joinery) {
  const lay = (from: Vector3, to: Vector3, side: Vector3) => {
    const middle = from.clone().lerp(to, 0.4 + 0.2 * j.rng())
    for (const [a, b] of [[from, middle], [middle, to]] as const)
      j.piece('wood', a, b, side, Y, [0.045, 0.06], j.tone(0x5d4630, 0.14), { rough: 0.004 })
  }
  lay(v(-wide, 0.06, deep - 0.03), v(wide, 0.06, deep - 0.03), Z)
  for (const s of [-1, 1]) {
    lay(v(s * (wide - 0.03), 0.06, -deep), v(s * (wide - 0.03), 0.06, deep), X)
    lay(v(s * door, 0.06, 0.03 - deep), v(s * wide, 0.06, 0.03 - deep), Z)
  }
}

/** How full a sack is at a spot, from -1 to 1 both ways: soft at the seams. */
const full = (a: number, b: number) => Math.sqrt(Math.max(0, (1 - a ** 4) * (1 - b ** 4)))

/** A sack of straw or wool that lies on its flat side. */
function sack(j: Joinery, at: Vector3, [w, h, l]: readonly [number, number, number], color: number) {
  const rows = j.plain ? 4 : 16, columns = j.plain ? 4 : 12, seed = j.rng() * 9, c = j.tone(color, 0.05)
  // Points crowd towards the seams, where it curves.
  const q = (k: number, n: number) => Math.sin((k / n - 0.5) * Math.PI)
  const line = (n: number) => Array.from({ length: n + 1 }, (_, k) => q(k, n))
  j.sheet('cloth', line(rows).map((b) => line(columns).map((a) =>
    v(at.x + a * w, at.y + h * full(a, b) * (1 + 0.06 * Math.sin(a * 5 + seed) * Math.sin(b * 8 - seed)), at.z + b * l))),
  (k, i) => c.clone().multiplyScalar(0.6 + 0.4 * full(q(i, columns), q(k, rows))), true)
}

function bed(j: Joinery) {
  const x0 = wide - 0.8, x1 = wide - 0.035, foot = -0.6, head = 1.14, x = (x0 + x1) / 2, z = (foot + head) / 2
  for (const [end, high, planks] of [[foot, 0.56, [0.31, 0.47]], [head, 0.84, [0.31, 0.5, 0.68]]] as const) {
    for (const side of [x0, x1]) {
      const c = j.tone(0x6a4a2e, 0.1)
      j.piece('wood', v(side, 0, end), v(side, high, end), X, Z, [0.036, 0.036], c, { rough: 0.003 })
      if (!j.plain) j.turned('wood', side, high, end, [[0.034, 0], [0.023, 0.012], [0.041, 0.034], [0.041, 0.056], [0.02, 0.082], [0, 0.086]], c.clone().multiplyScalar(1.12), 14)
    }
    for (const y of planks) j.piece('wood', v(x0, y, end), v(x1, y, end), Z, Y, [0.016, 0.085], j.tone(0x7a5636, 0.13), { rough: 0.004 })
  }
  for (const side of [x0, x1]) j.piece('wood', v(side, 0.31, foot), v(side, 0.31, head), X, Y, [0.018, 0.1], j.tone(0x7a5636, 0.12), { rough: 0.004 })
  // Straw in a linen sack, and a pillow of wool.
  const w = (x1 - x0) / 2 - 0.015, l = (head - foot) / 2 - 0.015, base = 0.29, soft = 0.2
  sack(j, v(x, base, z), [w, soft, l], 0x94815c)
  sack(j, v(x + 0.01, 0.455, head - 0.23), [0.27, 0.115, 0.17], 0xb3a17e)
  // A striped blanket over the lower half, across the near rail and down in front of it.
  const near = x0 - 0.031, top = 0.424, lying = j.plain ? 4 : 12, hanging = j.plain ? 1 : 6, seed = j.rng() * 9
  const cover = (i: number, at: number) => {
    const b = (at - z) / l
    if (i <= lying) {
      const px = x1 - 0.05 + (x0 - 0.012 - (x1 - 0.05)) * Math.sin(((i / lying) * Math.PI) / 2)
      const a = Math.min(1, Math.abs(px - x) / w), edge = Math.min(1, Math.max(0, (x0 + 0.17 - px) / 0.12))
      return v(px, Math.max(base + soft * full(a, b) + 0.014, top - 0.2 * (1 - edge)), at)
    }
    const t = (i - lying) / hanging
    return v(near - 0.016 * t * (1 + Math.sin(at * 19 + seed)), top - 0.018 - t * (0.2 + 0.006 * Math.sin(at * 11 + seed)), at)
  }
  const madder = j.tone(0x6e4130, 0.05), ochre = j.tone(0xa08254, 0.05), woad = j.tone(0x4a5150, 0.05)
  let from = foot + 0.05
  for (const [broad, dye] of [[0.09, madder], [0.02, ochre], [0.05, woad], [0.02, ochre], [0.3, madder], [0.02, ochre], [0.05, woad], [0.02, ochre], [0.3, madder], [0.02, ochre], [0.05, woad], [0.02, ochre], [0.06, madder]] as const) {
    const steps = j.plain ? 1 : Math.max(1, Math.round(broad / 0.05)), begin = from
    j.sheet('cloth', Array.from({ length: steps + 1 }, (_, k) => Array.from({ length: lying + hanging + 1 }, (_, i) => cover(i, begin + (broad * k) / steps))),
      (_, i) => dye.clone().multiplyScalar(0.7 + 0.3 * Math.min(1, i / 3)), true, (p) => [p.z * 0.9, (p.y - p.x) * 0.9])
    from += broad
  }
  if (!j.plain) hide(j, v(x + 0.03, 0.497, foot + 0.34), 0.25, 0.27, 0x5c402b)
}

/** Three split boards on two broad legs, with a fleece where one sits. */
function bench(j: Joinery) {
  const x0 = 0.025 - wide, z0 = -0.44, z1 = 0.82, high = 0.45, x = x0 + 0.235
  for (let k = 0; k < 3; k++)
    j.piece('wood', v(x0 + 0.078 + k * 0.157, high - 0.022, z0 - 0.02 * j.rng()), v(x0 + 0.078 + k * 0.157, high - 0.022, z1 + 0.02 * j.rng()), X, Y, [0.076, 0.022], j.tone(0x80593a, 0.16), { rough: 0.004 })
  for (const z of [z0 + 0.17, z1 - 0.17]) j.piece('wood', v(x, 0, z), v(x, high - 0.044, z), X, Z, [0.19, 0.025], j.tone(0x65462d, 0.12), { end: [0.15, 0.025], rough: 0.004 })
  j.piece('wood', v(x, 0.2, z0 + 0.17), v(x, 0.2, z1 - 0.17), X, Y, [0.018, 0.045], j.tone(0x65462d, 0.12))
  if (!j.plain) hide(j, v(x + 0.01, high + 0.004, 0.06), 0.21, 0.32, 0x9d9176)
}

/** A shelf over the bed with what a small household needs. */
function shelf(j: Joinery) {
  const y = 1.2, x = wide - 0.15, z0 = -0.03, z1 = 1.17, top = y + 0.018
  j.piece('wood', v(x, y, z0), v(x, y, z1), X, Y, [0.145, 0.018], j.tone(0x80593a, 0.1), { rough: 0.004 })
  for (const z of [z0 + 0.17, z1 - 0.17]) {
    const low = v(wide - 0.025, y - 0.24, z), out = v(wide - 0.25, y - 0.03, z)
    j.piece('wood', v(low.x, y - 0.29, z), v(low.x, y - 0.018, z), Z, X, [0.026, 0.022], j.tone(0x5f422b, 0.1))
    j.piece('wood', low, out, Z, v().crossVectors(Z, out.clone().sub(low)).normalize(), [0.02, 0.022], j.tone(0x5f422b, 0.1))
  }
  if (j.plain) return
  const beech = j.tone(0xa97b49, 0.08), clay = j.tone(0x6b4e3a, 0.08)
  j.turned('wood', x, top, 0.15, [[0.04, 0], [0.075, 0.014], [0.112, 0.055], [0.116, 0.078], [0.106, 0.078], [0.07, 0.026], [0, 0.018]], beech, 24)
  j.turned('plain', x + 0.01, top, 0.44, [[0.048, 0], [0.074, 0.03], [0.088, 0.08], [0.079, 0.13], [0.05, 0.172], [0.043, 0.198], [0.053, 0.218], [0.045, 0.218], [0.036, 0.19], [0, 0.15]], clay, 24)
  for (const [z, off] of [[0.63, 0.02], [0.74, -0.03]] as const)
    j.turned('wood', x + off, top, z, [[0.034, 0], [0.036, 0.004], [0.041, 0.082], [0.035, 0.082], [0.031, 0.02], [0, 0.018]], beech.clone().multiplyScalar(0.8 + 0.3 * j.rng()), 18)
  j.ball('plain', v(x, top + 0.04, 0.97), 0.085, j.tone(0xa9783f, 0.05), { tall: 0.5, lumps: 0.02, sides: 18, foot: 0.5 })
}

/** A chest with a low arched lid of staves and iron bands. */
function chest(j: Joinery) {
  const x = place.x - house.x, z = place.z - house.z, w = place.w / 2, d = place.d / 2, wall = 0.41
  const front = z - d + 0.018, metal = new Color(iron)
  for (const s of [-1, 1]) {
    // The ends stand on the floor and carry the rest.
    j.piece('wood', v(x + s * (w - 0.02), 0, z), v(x + s * (w - 0.02), wall, z), Z, X, [d, 0.02], j.tone(0x76502f, 0.1), { rough: 0.003 })
    for (const y of [0.158, 0.326]) j.piece('wood', v(x - w + 0.03, y, z + s * (d - 0.02)), v(x + w - 0.03, y, z + s * (d - 0.02)), Z, Y, [0.016, 0.0835], j.tone(0x85603b, 0.12), { rough: 0.002, hidden: '01' })
  }
  j.piece('wood', v(x - w + 0.06, 0.09, z), v(x + w - 0.06, 0.09, z), Z, Y, [d - 0.036, 0.012], j.tone(0x5a3f28, 0.05))
  // The arch: its radius, and half its angle.
  const half = d + 0.018, rise = 0.1, R = (half * half + rise * rise) / (2 * rise), turn = Math.asin(half / R), staves = j.plain ? 3 : 6
  const arc = (a: number, off = 0) => v(0, wall + 0.012 + (Math.cos(a) - Math.cos(turn)) * R + Math.cos(a) * off, z + Math.sin(a) * (R + off))
  for (let k = 0; k < staves; k++) {
    const a = turn * ((2 * k + 1) / staves - 1), p = arc(a)
    j.piece('wood', v(x - w - 0.02, p.y, p.z), v(x + w + 0.02, p.y, p.z), v(0, -Math.sin(a), Math.cos(a)), v(0, Math.cos(a), Math.sin(a)), [(R + 0.016) * turn / staves, 0.016], j.tone(0x94693f, 0.13), { rough: 0.002 })
  }
  for (const s of [-1, 1]) {
    const rim = Array.from({ length: 9 }, (_, k) => arc(turn * (k / 4 - 1), -0.01).setX(x + s * (w - 0.01)))
    j.face('wood', rim, v(x, wall + 0.04, z), j.tone(0x76502f, 0.08))
  }
  if (j.plain) return
  for (const s of [-1, 1]) {
    const at = x + s * 0.33, lift = 0.019, steps = 9
    for (let k = 0; k < steps; k++) {
      const a = turn * ((2 * k) / steps - 1), b = turn * ((2 * (k + 1)) / steps - 1), m = (a + b) / 2
      j.piece('plain', arc(a, lift).setX(at), arc(b, lift).setX(at), X, v(0, Math.cos(m), Math.sin(m)), [0.023, 0.0035], metal)
    }
    for (const side of [-1, 1]) j.piece('plain', v(at, wall + 0.012, z + side * (d + 0.002)), v(at, 0.17, z + side * (d + 0.002)), X, Z, [0.023, 0.0035], metal)
    for (const p of [arc(-0.62 * turn, lift + 0.004), arc(0, lift + 0.004), arc(0.62 * turn, lift + 0.004), v(0, 0.36, front - 0.023), v(0, 0.2, front - 0.023)])
      j.ball('plain', p.setX(at), 0.009, metal.clone().multiplyScalar(1.5), { sides: 8 })
  }
  // The lock, a hasp from the lid and a ring to lift it by.
  j.piece('plain', v(x, 0.25, front - 0.021), v(x, 0.385, front - 0.021), X, Z, [0.056, 0.004], metal, { end: [0.066, 0.004] })
  const hasp = [arc(-turn * 0.45, 0.02), arc(-turn * 0.75, 0.021), arc(-turn, 0.023), v(0, 0.33, front - 0.03)].map((p) => p.setX(x)), bright = metal.clone().multiplyScalar(1.2)
  for (let k = 0; k < 3; k++) {
    const run = hasp[k + 1]!.clone().sub(hasp[k]!)
    j.piece('plain', hasp[k]!, hasp[k + 1]!, X, v().crossVectors(X, run).normalize(), [0.019 - 0.002 * k, 0.004], bright, { end: [0.017 - 0.002 * k, 0.004] })
  }
  j.ring(v(x, 0.31, front - 0.036), v(0, 0, -1), Y, X, 0.03, 0.009, metal.clone().multiplyScalar(1.5), 'plain')
}

/** A soapstone lamp on an arm from the wall. */
function lamp(j: Joinery) {
  const { x, z } = lampFlame, y = 1.13
  j.piece('wood', v(0.02 - wide, y, z), v(x + 0.09, y, z), Z, Y, [0.034, 0.024], j.tone(0x5d422d, 0.08), { rough: 0.003 })
  const low = v(0.02 - wide, y - 0.32, z), out = v(0.36 - wide, y - 0.02, z)
  j.piece('wood', low, out, Z, v().crossVectors(Z, out.clone().sub(low)).normalize(), [0.024, 0.022], j.tone(0x5d422d, 0.08))
  j.turned('stone', x, y + 0.024, z, [[0.045, 0], [0.066, 0.014], [0.078, 0.044], [0.076, 0.056], [0.064, 0.056], [0.05, 0.036], [0, 0.03]], j.tone(0x6b675e, 0.05), 20)
}
