// The outside of the chieftain's hall and its footbridge, built by the
// carpenter in joinery.ts on the numbers of hall-layout.ts. The inside, with
// its baked hearth light, is the Blender model (see hall.ts).
// Everything is in the hall's own metres: the origin is the middle of the
// floor, x runs along the ridge and -z faces the harbour.
import { Color, Vector3 } from 'three'
import { hall, hallBridge, hallDoors } from './hall-layout.ts'
import { palette, type Joinery, type Roof } from './joinery.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0)
const tarred = 0x453226,
  stave = 0x6d4c31,
  carved = 0xa67c4b

export const hallRoof: Roof = { x: 0, y: 5.66, z: 0, length: hall.w + 1.3, depth: hall.d + 1.3, drop: 0.775 * (hall.d / 2 + 0.65), sag: 0.05 }

/** `ground` is the terrain's height in the hall's own frame. */
export function longhouse(j: Joinery, ground: (x: number, z: number) => number) {
  const X = hall.w / 2, Z = hall.d / 2, { eaves, wall } = hall
  const south = { u: hallDoors.south.x - hall.x, ...hallDoors.south },
    west = { u: hallDoors.west.z - hall.z, ...hallDoors.west }
  const atDoor = (x: number, z: number) =>
    (z < -Z + 0.5 && Math.abs(x - south.u) < south.width / 2 + 0.24) || (x < -X + 0.5 && Math.abs(z - west.u) < west.width / 2 + 0.3)
  j.footing(0, 0, hall.w, hall.d, 0.2, ground, atDoor)

  // Upright staves between a sill and a wall plate, with a post in every bay.
  const sides = [
    { from: v(-X, 0, -Z), run: v(1, 0, 0), out: v(0, 0, -1), length: hall.w, door: south, at: south.u + X },
    { from: v(-X, 0, Z), run: v(1, 0, 0), out: v(0, 0, 1), length: hall.w },
    { from: v(X, 0, -Z), run: v(0, 0, 1), out: v(1, 0, 0), length: hall.d },
    { from: v(-X, 0, -Z), run: v(0, 0, 1), out: v(-1, 0, 0), length: hall.d, door: west, at: west.u + Z },
  ]
  for (const { from, run, out, length, door, at = 0 } of sides) {
    const p = (u: number, y: number, q: number) => from.clone().addScaledVector(run, u).addScaledVector(up, y).addScaledVector(out, q)
    const stretches = door ? [[0, at - door.width / 2], [at + door.width / 2, length]] : [[0, length]]
    const count = Math.round(length / 0.29)
    for (let i = 0; i < count; i++) {
      const wide = length / count, u = (i + 0.5) * wide
      const over = door && Math.abs(u - at) < door.width / 2 + wide / 2
      const low = over ? door.height + 0.1 : 0.2
      const c = j.tone(stave, 0.2).lerp(new Color(palette.grey), 0.25 + 0.3 * j.rng())
      // Every other stave stands proud and has its edges cut away.
      const proud = i % 2 ? 0.035 : 0
      const lowC = c.clone().lerp(new Color(palette.grey), 0.4).multiplyScalar(0.86), topC = c.clone().multiplyScalar(0.74)
      const a = u - wide / 2, b = u + wide / 2, e = 0.045
      const inside = p(u, 1, -1)
      const strip = (x0: number, x1: number, q0: number, q1: number, shade: number) =>
        j.face('wood', [p(x0, low, q0), p(x0, eaves, q0), p(x1, eaves, q1), p(x1, low, q1)], inside,
          [lowC, topC, topC, lowC].map((k) => k.clone().multiplyScalar(shade)), i * 0.7)
      strip(a + e, b - e, proud, proud, 1)
      strip(a, a + e, -0.03, proud, 0.72)
      strip(b - e, b, proud, -0.03, 0.72)
    }
    for (const [a, b] of stretches as [number, number][]) {
      j.piece('wood', p(a - 0.02, 0.16, 0.02), p(b + 0.02, 0.16, 0.02), out, up, [0.09, 0.13], j.tone(tarred, 0.1), { rough: 0.008 })
      const bays = Math.max(1, Math.round((b - a) / 2.45))
      for (let i = 0; i <= bays; i++) {
        const u = a + ((b - a) * i) / bays
        if (door && Math.abs(u - at) < door.width / 2 + 0.05) continue
        const corner = u < 0.01 || u > length - 0.01
        j.log(p(u, 0.02, corner ? -0.04 : 0.02), p(u, eaves + 0.05, corner ? -0.04 : 0.02), corner ? 0.2 : 0.12, j.tone(tarred, 0.12), { sides: 10, joints: 3, crook: 0.03, groove: 0, caps: false })
      }
    }
    j.piece('wood', p(-0.25, eaves - 0.1, 0.03), p(length + 0.25, eaves - 0.1, 0.03), out, up, [0.075, 0.11], j.tone(tarred, 0.1), { rough: 0.006 })
  }

  // Gables: boards up to a carved beam, then slanting boards to the ridge.
  const rise = hallRoof.y - 0.1 - eaves, beam = 1.42
  for (const end of [-1, 1] as const) {
    j.gable(end * X, 0, hall.d, eaves, rise, end, 0x7c5836)
    const half = (Z * (rise - beam)) / rise
    const out = v(end, 0, 0), x = end * (X + 0.075)
    j.piece('wood', v(x, eaves + beam, -half - 0.12), v(x, eaves + beam, half + 0.12), out, up, [0.05, 0.13], j.tone(tarred, 0.05))
    j.braid([v(x + end * 0.05, eaves + beam, -half + 0.05), v(x + end * 0.05, eaves + beam, half - 0.05)], out, up, 0.075, 0.44, new Color(carved), 0.014)
    j.piece('wood', v(x, eaves + 0.06, -Z + 0.1), v(x, eaves + 0.06, Z - 0.1), out, up, [0.05, 0.12], j.tone(tarred, 0.05))
    // The king post, with a louvre to let the smoke out.
    j.piece('wood', v(x, eaves + 0.1, 0), v(x, eaves + rise - 0.1, 0), out, v(0, 0, 1), [0.045, 0.09], j.tone(tarred, 0.05))
    for (const s of [-1, 1])
      j.piece('wood', v(x, eaves + 0.16, s * 1.5), v(x, eaves + beam - 0.1, s * 0.12), out, v(0, 0.6, s * 0.8).normalize(), [0.035, 0.07], j.tone(tarred, 0.05))
    // Rafter ends and purlins under the overhang.
    for (const q of [0, 0.36, 0.72, 1])
      for (const s of q ? [-1, 1] : [1]) {
        const y = eaves + rise * (1 - q) - 0.1 - (q ? 0.04 : 0.02)
        j.log(v(end * (X - 0.1), y, s * q * Z), v(end * (X + 0.58), y, s * q * Z), 0.11, j.tone(tarred, 0.1), { sides: 8, joints: 1 })
      }
  }

  j.shakes(hallRoof, { color: 0x5b4c3f, exposure: 0.4, wide: 0.25, moss: 0.24 })
  j.bargeboards(hallRoof, { wide: 0.36, cross: -0.06, color: tarred, carved: true, cover: 0.17 })
  for (const end of [-1, 1])
    j.dragon(v(end * (hallRoof.length / 2 - 0.3), hallRoof.y + 0.08, 0), up, v(end, 0, 0), 1.25, j.tone(tarred, 0.05), 0.09)
  // A cut crest along the ridge.
  const crest = Math.round((hallRoof.length - 1) / 0.34)
  for (let i = 0; i < crest; i++) {
    const x = ((i + 0.5) / crest - 0.5) * (hallRoof.length - 1), t = (2 * x) / hallRoof.length
    if (Math.abs(Math.abs(x) - 2.2) < 0.75) continue
    const y = hallRoof.y + 0.1 - hallRoof.sag! * (1 - t * t), c = j.tone(tarred, 0.12)
    const shape = [[-0.16, 0], [-0.16, 0.07], [-0.07, 0.1], [-0.09, 0.16], [0, 0.25], [0.09, 0.16], [0.07, 0.1], [0.16, 0.07], [0.16, 0]] as const
    for (const s of [-1, 1]) j.face('wood', shape.map(([a, b]) => v(x + a, y + b, s * 0.02)), v(x, y, 0), c, i)
    for (const s of [-1, 1])
      j.face('wood', [v(x + s * 0.09, y + 0.16, -0.02), v(x + s * 0.09, y + 0.16, 0.02), v(x, y + 0.25, 0.02), v(x, y + 0.25, -0.02)], v(x, y, 0), c)
  }
  // Two smoke louvres over the long hearth.
  for (const x of [-2.2, 2.2]) {
    const y = hallRoof.y - hallRoof.sag! + 0.02
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) j.board(x + sx * 0.5, y + 0.22, sz * 0.27, 0.08, 0.62, 0.08, tarred)
    for (const sz of [-1, 1]) j.board(x, y + 0.08, sz * 0.31, 1.14, 0.34, 0.05, tarred)
    for (const sx of [-1, 1]) j.board(x + sx * 0.55, y + 0.08, 0, 0.05, 0.34, 0.6, tarred)
    j.shakes({ x, y: y + 0.78, z: 0, length: 1.4, depth: 1.04, drop: 0.34 }, { color: 0x5b4c3f, exposure: 0.3, moss: 0.1 })
  }

  portal(j, v(-X, 0, west.u), v(-1, 0, 0), west.width, west.height, wall, true)
  portal(j, v(south.u, 0, -Z), v(0, 0, -1), south.width, south.height, wall, false)
  // Worn stones before the doors.
  for (const [x, z, w, d] of [[-X - 0.42, west.u, 0.7, 1.9], [south.u, -Z - 0.38, 1.7, 0.64]] as const) j.rock(x, -0.1, z, w, 0.2, d, 0x7f7c74)

  // The household's shields on either side of the great door.
  const paints = [[0x7d2b1f, 0xb9a57c], [0x2f4a52, 0xb08a3e], [0xb9a57c, 0x3a3029]] as const
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [a, b] = paints[(i + (s > 0 ? 1 : 0)) % 3]!
      j.shield(v(-X - 0.14, 1.72 - 0.05 * (i % 2), west.u + s * (1.66 + i * 0.8)), v(-1, 0, 0), up, 0.35, a, b, i * 0.8)
    }
}

/** A carved doorway in a wall that faces `out`, under a small roof or lintel. */
export function portal(j: Joinery, sill: Vector3, out: Vector3, width: number, height: number, wall: number, grand: boolean, beasts = grand) {
  const run = new Vector3().crossVectors(up, out)
  const p = (u: number, y: number, q: number) => sill.clone().addScaledVector(run, u).addScaledVector(up, y).addScaledVector(out, q)
  const jamb = grand ? 0.17 : 0.11, pale = new Color(carved)
  for (const s of [-1, 1]) {
    const u = s * (width / 2 + jamb)
    // The reveal goes right through the wall; the carved plank stands before it.
    j.piece('wood', p(s * (width / 2 + 0.03), 0, -wall / 2), p(s * (width / 2 + 0.03), height + 0.1, -wall / 2), out, run, [wall / 2 + 0.03, 0.03], j.tone(tarred, 0.05))
    j.piece('wood', p(u, 0, 0.07), p(u, height + (grand ? 0.28 : 0.14), 0.07), run, out, [jamb, 0.055], j.tone(0x5d3f28, 0.06))
    j.braid([p(u, 0.18, 0.115), p(u, height + 0.06, 0.115)], out, run, jamb * 0.62, grand ? 0.5 : 0.36, pale, grand ? 0.018 : 0.013)
    if (grand) j.braid([p(u, 0.3, 0.115), p(u, height - 0.08, 0.115)], out, run, jamb * 0.3, 0.34, new Color(0x8c3c26), 0.012)
  }
  j.piece('wood', p(-width / 2 - jamb * 2 - 0.1, height + 0.12, 0.08), p(width / 2 + jamb * 2 + 0.1, height + 0.12, 0.08), out, up, [0.08, 0.13], j.tone(0x5d3f28, 0.05))
  j.piece('wood', p(-width / 2, height + 0.04, -wall / 2), p(width / 2, height + 0.04, -wall / 2), out, up, [wall / 2 + 0.02, 0.04], j.tone(tarred, 0.05))
  j.braid([p(-width / 2 - jamb, height + 0.12, 0.155), p(width / 2 + jamb, height + 0.12, 0.155)], out, up, 0.07, 0.42, pale, 0.014)
  j.piece('wood', p(-width / 2, 0.02, -wall / 2), p(width / 2, 0.02, -wall / 2), out, up, [wall / 2 + 0.06, 0.035], j.tone(palette.grey, 0.1))
  if (!grand) return
  // A hood on brackets, so that nobody waits in the rain.
  const reach = 0.95, half = width / 2 + jamb * 2 + 0.12, foot = height + 0.34, top = foot + 0.62
  for (const s of [-1, 1]) {
    j.piece('wood', p(s * (half - 0.1), foot - 0.02, 0.02), p(s * (half - 0.1), foot - 0.02, reach), run, up, [0.05, 0.06], j.tone(tarred, 0.06))
    // Two short lengths make the brace a curve.
    const knee = p(s * (half - 0.1), foot - 0.32, 0.2)
    j.piece('wood', p(s * (half - 0.1), foot - 0.72, 0.05), knee, run, out.clone().multiplyScalar(0.9).addScaledVector(up, -0.35).normalize(), [0.04, 0.05], j.tone(tarred, 0.06))
    j.piece('wood', knee, p(s * (half - 0.1), foot - 0.05, reach - 0.25), run, up.clone().multiplyScalar(0.9).addScaledVector(out, -0.4).normalize(), [0.04, 0.05], j.tone(tarred, 0.06))
    // Shakes on either side of a little ridge that points out over the step.
    const slope = v(0, 0, 0).subVectors(p(s * half, foot, 0), p(0, top, 0)), long = slope.length()
    slope.normalize()
    const lift = new Vector3().crossVectors(slope, out).multiplyScalar(-s).normalize()
    if (lift.y < 0) lift.negate()
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 5; i++) {
        const low = long - (k * long) / 4 + 0.07 + 0.05 * (j.rng() - 0.5), high = Math.max(0, low - 0.52)
        const q = -0.02 + ((i + 0.5) * (reach + 0.1)) / 5
        const at = (d: number, h: number) => p(0, top, q).addScaledVector(slope, d).addScaledVector(lift, h)
        j.piece('wood', at(high, 0.02), at(low, 0.07), out, lift, [(reach + 0.1) / 10 - 0.004, 0.017], j.tone(0x5b4c3f, 0.2), { rough: 0.004 })
      }
    // The front of the hood, with crossed beasts.
    const f = (d: number) => p(0, top, reach + 0.11).addScaledVector(slope, d)
    j.piece('wood', f(-0.05), f(long + 0.12), out, lift, [0.02 + (s > 0 ? 0.008 : 0), 0.085], j.tone(0x5d3f28, 0.04))
    j.braid([f(0.15).addScaledVector(out, 0.03), f(long).addScaledVector(out, 0.03)], out, lift, 0.045, 0.3, pale, 0.009)
    if (beasts) j.dragon(f(-0.06).addScaledVector(out, s * 0.012), lift, slope.clone().negate(), 0.36, j.tone(tarred, 0.04), 0.035)
  }
  j.face('wood', [p(-half, foot, reach), p(half, foot, reach), p(0, top, reach)], p(0, foot, 0), new Color(0x60432b))
}

/** The footbridge: planks on two logs between stone abutments, with rails. */
export function footbridge(j: Joinery, ground: (x: number, z: number) => number) {
  const { x, z, w, d } = hallBridge, top = hallBridge.y
  for (const s of [-1, 1]) j.log(v(x - w / 2 - 0.2, top - 0.24, z + s * 0.6), v(x + w / 2 + 0.2, top - 0.24, z + s * 0.6), 0.16, j.tone(palette.grey, 0.1), { sides: 10, joints: 5, crook: 0.03 })
  const count = Math.round(w / 0.21)
  for (let i = 0; i < count; i++) {
    const px = x + ((i + 0.5) / count - 0.5) * w, off = (j.rng() - 0.5) * 0.09
    j.piece('wood', v(px + (j.rng() - 0.5) * 0.015, top - 0.035, z - d / 2 + off - 0.03), v(px, top - 0.035, z + d / 2 + off + 0.03), v(1, 0, 0), up,
      [w / count / 2 - 0.006, 0.033], j.tone(palette.grey, 0.22), { rough: 0.006 })
  }
  for (const end of [-1, 1])
    for (let k = 0; k < 4; k++)
      for (const [i, wide] of [[0, 0.6], [1, 0.52], [2, 0.64], [3, 0.5]] as const) {
        const px = x + end * (w / 2 + 0.02 + 0.03 * k), pz = z - 0.86 + i * 0.57 + (k % 2) * 0.12
        const y = top - 0.28 - k * 0.24
        if (y > ground(px, pz) - 0.3) j.rock(px, y, pz, 0.46, 0.27, wide, j.rng() < 0.3 ? 0x656a4c : palette.stone)
      }
  for (const s of [-1, 1]) {
    const pz = z + s * (d / 2 - 0.03)
    const posts = [-1, -0.34, 0.34, 1].map((t) => {
      const px = x + (t * (w - 0.3)) / 2
      j.log(v(px, top - 0.42, pz), v(px + (j.rng() - 0.5) * 0.05, top + 0.92, pz + s * 0.03), 0.062, j.tone(palette.grey, 0.12), { sides: 7, joints: 2 })
      return px
    })
    j.log(v(posts[0]! - 0.28, top + 0.86, pz + s * 0.03), v(posts[3]! + 0.3, top + 0.9, pz + s * 0.03), 0.055, j.tone(palette.warm, 0.12), { sides: 7, joints: 6, crook: 0.1 })
    j.log(v(posts[0]! - 0.12, top + 0.45, pz + s * 0.09), v(posts[3]! + 0.12, top + 0.42, pz + s * 0.09), 0.04, j.tone(palette.grey, 0.12), { sides: 6, joints: 5, crook: 0.1 })
  }
}
