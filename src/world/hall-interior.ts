// Inside the chieftain's hall: staves black with soot towards the ridge, a
// trodden earth floor strewn with rushes, carved posts, benches, the long
// hearth and Hallvard's seat, built by the carpenter in joinery.ts on the
// numbers of hall-layout.ts. Pure plans in the hall's own metres: the origin
// is the middle of the floor and x runs along the ridge.
import { Color, Vector3 } from 'three'
import { random } from './cove.ts'
import { hall, hallBenches, hallDoors, hallHearth, hallPosts } from './hall-layout.ts'
import { palette, type Joinery } from './joinery.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0)
const mix = (a: number | Color, b: number | Color, t: number) => new Color(a).lerp(new Color(b), Math.min(1, Math.max(0, t)))

/** Half the room's length and width, between the inner faces of the walls. */
const X = hall.w / 2 - hall.wall,
  Z = hall.d / 2 - hall.wall
const ridge = hall.h - 0.1
/** Height of the boarding under the roof, `z` from the middle. */
const ceiling = (z: number) => ridge - ((ridge - hall.eaves) * Math.abs(z)) / Z
/** Where the two rows of posts stand, and the plate that rests on them. */
const row = hall.d / 2 - hall.wall - 1.25,
  plate = 3.17
const bays = [...new Set(hallPosts.map((p) => p.x - hall.x))]
const timber = 0x76512f,
  soot = 0x1c1512,
  carved = 0xb98a50,
  madder = 0x8a2f20,
  weld = 0xc39a48,
  woad = 0x2f5064,
  wool = 0xcbb990

/** Smoke hangs under the roof: the higher the timber, the blacker. */
const smoked = (color: Color | number, y: number) => mix(color, soot, 0.82 * Math.min(1, Math.max(0, (y - 1.7) / 2.6)) ** 0.8)

export function hallInterior(j: Joinery) {
  floor(j)
  walls(j)
  roof(j)
  frame(j)
  benches(j)
  hearth(j)
  highSeat(j)
  hangings(j)
}

/** Earth trodden hard along the ways through the hall, ash by the fire. */
function floor(j: Joinery) {
  const step = j.plain ? 1.5 : 0.3
  const nx = Math.round((2 * X) / step), nz = Math.round((2 * Z) / step)
  const south = hallDoors.south.x - hall.x
  const kerb = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - hallHearth.w / 2), Math.max(0, Math.abs(z) - hallHearth.d / 2))
  /** 0 where people walk, 1 where nobody does. */
  const quiet = (x: number, z: number) => {
    const aisle = Math.abs(Math.abs(z) - 1.4) / 0.75, door = Math.hypot(Math.max(0, -z - 4), x - south) / 0.9, end = Math.abs(z) / 0.8 + (x > -2.6 ? 4 : 0)
    return Math.min(1, z < -1 ? Math.min(aisle, door) : aisle, end)
  }
  const at = (i: number, k: number) => {
    const x = -X + (i / nx) * 2 * X, z = -Z + (k / nz) * 2 * Z
    // Level by the walls; worn a finger deep in the aisles.
    return v(x, 0.012 - 0.014 * (1 - quiet(x, z)) + 0.007 * Math.sin(x * 2.3 + z) * Math.sin(z * 3.1 - x), z)
  }
  const rows = Array.from({ length: nz + 1 }, (_, k) => Array.from({ length: nx + 1 }, (_, i) => at(i, k)))
  j.sheet('sod', rows, (k, i) => {
    const { x, z } = rows[k]![i]!, near = kerb(x, z)
    const c = mix(0x5b4733, 0x75634c, (1 - quiet(x, z)) * 0.75)
    c.lerp(new Color(0x8d857b), 0.62 * Math.max(0, 1 - near / 0.75) ** 1.5)
    // The shade under the walls, the bench fronts and around the posts.
    const wall = Math.min(X - Math.abs(x), Math.abs(z) > 2.3 || Math.abs(x) > 8 ? 1 : Math.abs(row + 0.02 - Math.abs(z)) + 0.05)
    const post = Math.min(...bays.map((b) => Math.hypot(x - b, Math.abs(z) - row)))
    return c.multiplyScalar(0.55 + 0.45 * Math.min(1, wall / 0.45, post / 0.5)).multiplyScalar(0.94 + 0.12 * j.rng())
  }, true)
  if (j.plain) return
  // Rushes, kicked aside where people walk.
  for (let i = 0; i < 2600; i++) {
    const x = (j.rng() * 2 - 1) * (X - 0.1), z = (j.rng() * 2 - 1) * (row - 0.05)
    if (j.rng() > quiet(x, z) * 0.85 + 0.13 || kerb(x, z) < 0.42) continue
    const a = j.rng() * Math.PI, long = 0.05 + 0.11 * j.rng(), wide = 0.0025 + 0.0025 * j.rng(), y = 0.016 + 0.012 * j.rng()
    const e = v(Math.cos(a), 0, Math.sin(a)), s = v(-e.z, 0, e.x), p = v(x, y, z), lift = (j.rng() - 0.4) * 0.03
    j.face('plain', [
      p.clone().addScaledVector(e, -long).addScaledVector(s, -wide), p.clone().addScaledVector(e, long).addScaledVector(s, -wide).setY(y + Math.max(0, lift)),
      p.clone().addScaledVector(e, long).addScaledVector(s, wide).setY(y + Math.max(0, lift)), p.clone().addScaledVector(e, -long).addScaledVector(s, wide),
    ], v(x, -1, z), j.tone(j.rng() < 0.35 ? 0x5f5c36 : 0x7d6a40, 0.3))
  }
}

/** Upright staves, tongued into each other, up to the plate or the ridge. */
function walls(j: Joinery) {
  const south = { at: hallDoors.south.x - hall.x + X, ...hallDoors.south }, west = { at: Z, ...hallDoors.west }
  const sides = [
    { from: v(-X, 0, Z), run: v(1, 0, 0), into: v(0, 0, -1), length: 2 * X, door: undefined, gable: false },
    { from: v(-X, 0, -Z), run: v(1, 0, 0), into: v(0, 0, 1), length: 2 * X, door: south, gable: false },
    { from: v(X, 0, -Z), run: v(0, 0, 1), into: v(-1, 0, 0), length: 2 * Z, door: undefined, gable: true },
    { from: v(-X, 0, -Z), run: v(0, 0, 1), into: v(1, 0, 0), length: 2 * Z, door: west, gable: true },
  ]
  for (const { from, run, into, length, door, gable } of sides) {
    const p = (u: number, y: number, q: number) => from.clone().addScaledVector(run, u).addScaledVector(up, y).addScaledVector(into, q)
    const count = Math.round(length / (j.plain ? 0.8 : 0.27)) & ~1, wide = length / count
    for (let i = 0; i < count; i++) {
      const a = i * wide, b = a + wide, middle = (a + b) / 2
      const over = door && Math.abs(middle - door.at) < door.width / 2 + wide * 0.4
      const low = over ? door.height + 0.05 : 0
      const top = (u: number) => (gable ? ceiling(u - Z) : hall.eaves) + 0.02
      const c = j.tone(timber, 0.2), proud = i % 2 ? 0.022 : 0, e = j.plain ? 0 : 0.026
      const back = p(middle, 1, -1)
      const strip = (x0: number, x1: number, q0: number, q1: number, shade: number) => {
        // Darker by the floor, where damp and boots reach, then soot.
        const heights = [low, Math.max(low, 0.5), ...(gable ? [Math.min(top(x0), top(x1), 2.6)] : [])]
        heights.push(NaN)
        for (let k = 0; k + 1 < heights.length; k++) {
          const y0 = heights[k]!, y1 = heights[k + 1]!, l = Number.isNaN(y1) ? top(x0) : y1, r = Number.isNaN(y1) ? top(x1) : y1
          if (Math.max(l, r) - y0 < 0.01) continue
          const tint = (y: number) => smoked(c, y).multiplyScalar(shade * (0.66 + 0.34 * Math.min(1, y / 0.5)))
          j.face('wood', [p(x0, y0, q0), p(x0, l, q0), p(x1, r, q1), p(x1, y0, q1)], back, [tint(y0), tint(l), tint(r), tint(y0)], i * 0.73)
        }
      }
      strip(a + e, b - e, proud, proud, 1)
      if (!e) continue
      strip(a, a + e, -0.012, proud, 0.55)
      strip(b - e, b, proud, -0.012, 0.55)
    }
    // Sill, a rail at the eaves, and the jambs of the door.
    const parts = door ? [[0, door.at - door.width / 2], [door.at + door.width / 2, length]] : [[0, length]]
    for (const [a, b] of parts as [number, number][]) j.piece('wood', p(a, 0.09, 0.03), p(b, 0.09, 0.03), into, up, [0.04, 0.09], j.tone(0x4b3423, 0.1), { rough: 0.005 })
    j.piece('wood', p(0, hall.eaves - 0.08, 0.05), p(length, hall.eaves - 0.08, 0.05), into, up, [0.06, 0.09], smoked(j.tone(0x5d4029, 0.08), 2.2), { rough: 0.005 })
    if (gable) j.piece('wood', p(0.35, 3.62, 0.04), p(length - 0.35, 3.62, 0.04), into, up, [0.045, 0.08], smoked(j.tone(0x5d4029, 0.08), 3.4), { rough: 0.005 })
    if (!door) continue
    for (const s of [-1, 1]) {
      const u = door.at + s * (door.width / 2 + 0.09)
      j.piece('wood', p(u, 0, 0.035), p(u, door.height + 0.16, 0.035), run, into, [0.09, 0.04], j.tone(0x5a3d28, 0.06))
      j.braid([p(u, 0.2, 0.07), p(u, door.height, 0.07)], into, run, 0.05, 0.36, new Color(carved).multiplyScalar(0.72), 0.012)
    }
    j.piece('wood', p(door.at - door.width / 2 - 0.26, door.height + 0.12, 0.045), p(door.at + door.width / 2 + 0.26, door.height + 0.12, 0.045), into, up, [0.05, 0.1], j.tone(0x5a3d28, 0.05))
  }
}

/** Boards on rafters and purlins, tarred by a hundred winters of smoke. */
function roof(j: Joinery) {
  const fall = Math.hypot(Z, ridge - hall.eaves), courses = j.plain ? 3 : 15
  for (const s of [-1, 1]) {
    const on = (x: number, t: number, lift = 0) => v(x, ridge - (ridge - hall.eaves) * t - lift * (Z / fall), s * Z * t - s * lift * ((ridge - hall.eaves) / fall))
    for (let k = 0; k < courses; k++) {
      const t0 = k / courses, t1 = (k + 1) / courses, lap = j.plain ? 0 : (k % 2) * 0.018
      let x = -X
      while (x < X - 0.01) {
        const end = Math.min(X, x + (j.plain ? 2 * X : 2.6 + 2.4 * j.rng())), a = on(x, t0), c = j.tone(0x5d4430, 0.24)
        j.face('wood', [on(x, t0, lap), on(end, t0, lap), on(end, t1, lap), on(x, t1, lap)], on((x + end) / 2, t0, -1),
          [smoked(c, a.y), smoked(c, a.y), smoked(c, on(0, t1).y), smoked(c, on(0, t1).y)], k * 0.41 + x)
        x = end
      }
    }
    const count = j.plain ? 9 : 15
    for (let i = 0; i < count; i++) {
      const x = -X + 0.3 + ((2 * X - 0.6) * i) / (count - 1)
      j.log(on(x, 0.985, 0.1), on(x, 0.02, 0.1), 0.075, smoked(j.tone(0x60452e, 0.16), 3.7), { sides: 7, joints: 4, crook: 0.07, caps: false, groove: 0.2 })
    }
    j.log(on(-X, 0.31, 0.24), on(X, 0.31, 0.24), 0.085, smoked(j.tone(0x60452e, 0.1), 4.2), { sides: 8, joints: 7, crook: 0.05, caps: false })
  }
  j.log(v(-X, ridge - 0.17, 0), v(X, ridge - 0.17, 0), 0.12, smoked(0x60452e, 5), { sides: 8, joints: 7, crook: 0.04, caps: false })
}

/** Two rows of round posts under a plate, with ties and curved braces. */
function frame(j: Joinery) {
  const dark = (y: number, spread = 0.08) => smoked(j.tone(0x6b472c, spread), y)
  for (const s of [-1, 1])
    j.piece('wood', v(-X, plate, s * row), v(X, plate, s * row), v(0, 0, 1), up, [0.1, 0.11], dark(2.7), { rough: 0.008 })
  for (const x of bays) {
    for (const s of [-1, 1]) {
      const z = s * row, seat = s > 0 && Math.abs(x) < 3
      // A stone to stand on, the shaft, and a collar cut out of it.
      if (!j.plain) j.rock(x, 0.03, z, 0.52, 0.12, 0.5, 0x6d6860)
      const sides = j.plain ? 7 : 16, c = j.tone(0x6b472c, 0.08)
      const shape = [[0.175, 0.06], [0.162, 0.3], [0.158, 0.62], [0.182, 0.65], [0.182, 0.71], [0.152, 0.74], [0.148, 1.92], [0.182, 1.95], [0.182, 2.02], [0.15, 2.05], [0.145, plate - 0.1]] as const
      for (let k = 0; k + 1 < shape.length; k++) j.turned('wood', x, 0, z, [shape[k]!, shape[k + 1]!], smoked(c, shape[k]![1]).multiplyScalar(k === 2 || k === 6 ? 0.8 : 1), sides)
      // Carving on the sides towards the fire and along the aisle.
      const facing = seat ? [0, 1, -1] : [0]
      for (const f of facing) {
        const out = v(Math.sin((f * Math.PI) / 2), 0, -s * Math.cos((f * Math.PI) / 2)), across = v(out.z, 0, -out.x)
        const p = (y: number) => v(x, y, z).addScaledVector(out, 0.138)
        j.braid([p(0.78), p(1.9)], out, across, 0.062, 0.37, mix(carved, soot, 0.12), 0.015)
        if (seat) j.braid([p(0.8), p(1.88)], out, across, 0.028, 0.28, new Color(madder), 0.01)
      }
      // Two short lengths make each brace a curve.
      const brace = (dir: Vector3, side: Vector3) => {
        const at = (q: number, y: number) => v(x, y, z).addScaledVector(dir, q)
        const knee = at(0.26, plate - 0.48), a = at(0.1, plate - 0.92), b = at(0.72, plate - 0.1)
        for (const [from, to] of [[a, knee], [knee, b]] as const)
          j.piece('wood', from, to, side, v(0, 0, 0).crossVectors(side, to.clone().sub(from)).normalize(), [0.045, 0.065], dark(2.6))
      }
      for (const d of [-1, 1]) if (Math.abs(x + d * 0.7) < X) brace(v(d, 0, 0), v(0, 0, 1))
      brace(v(0, 0, -s), v(1, 0, 0))
    }
    // The tie beam, and a king post up to the ridge.
    j.piece('wood', v(x, plate + 0.02, -row - 0.16), v(x, plate + 0.02, row + 0.16), v(1, 0, 0), up, [0.09, 0.12], dark(2.8), { rough: 0.008 })
    j.piece('wood', v(x, plate + 0.1, 0), v(x, ridge - 0.2, 0), v(1, 0, 0), v(0, 0, 1), [0.07, 0.08], dark(4))
    for (const s of [-1, 1])
      j.piece('wood', v(x, plate + 0.55, s * 0.05), v(x, ceiling(1.05) - 0.24, s * 1.05), v(1, 0, 0), v(0, 1, -s * 0.8).normalize(), [0.05, 0.05], dark(4.2))
  }
}

/** Broad benches of split boards, with hides on them. */
function benches(j: Joinery) {
  for (const bench of hallBenches) {
    const s = Math.sign(bench.z - hall.z), z = bench.z - hall.z, x0 = bench.x - hall.x - bench.w / 2, x1 = x0 + bench.w, lip = z - (s * bench.d) / 2
    const rows = j.plain ? 1 : 5
    for (let k = 0; k < rows; k++) {
      let x = x0
      while (x < x1 - 0.01) {
        const end = x1 - x < 4.4 ? x1 : x + 2.5 + 1.6 * j.rng(), c = j.tone(0x86613c, 0.18)
        const q = lip + s * (bench.d * (k + 0.5)) / rows
        j.piece('wood', v(x + 0.004, bench.h - 0.03, q), v(end - 0.004, bench.h - 0.03, q), v(0, 0, 1), up, [bench.d / rows / 2 - 0.004, 0.03], c, { hidden: 'b' })
        x = end
      }
    }
    // Panels between short posts, set back under the edge.
    const count = Math.max(1, Math.round(bench.w / 1.25)), wide = bench.w / count
    for (let i = 0; i < count; i++) {
      const a = x0 + i * wide, b = a + wide
      for (const [y, h] of [[0.12, 0.1], [0.31, 0.095]] as const) j.piece('wood', v(a, y, lip + s * 0.075), v(b, y, lip + s * 0.075), v(0, 0, 1), up, [0.018, h], j.tone(0x5f4229, 0.16).multiplyScalar(y < 0.2 ? 0.72 : 0.9))
    }
    for (let i = 0; i <= count; i++) {
      const x = Math.min(x1 - 0.05, Math.max(x0 + 0.05, x0 + i * wide))
      j.piece('wood', v(x, 0, lip + s * 0.045), v(x, bench.h - 0.06, lip + s * 0.045), v(1, 0, 0), v(0, 0, 1), [0.045, 0.035], j.tone(0x553a25, 0.1))
    }
    j.piece('wood', v(x0, bench.h - 0.035, lip + s * 0.012), v(x1, bench.h - 0.035, lip + s * 0.012), v(0, 0, 1), up, [0.02, 0.045], j.tone(0x4f3623, 0.06))
    for (const [end, d] of [[x0, -1], [x1, 1]] as const) j.piece('wood', v(end - d * 0.015, 0.21, lip + s * 0.06), v(end - d * 0.015, 0.21, z + (s * bench.d) / 2), v(1, 0, 0), up, [0.016, 0.2], j.tone(0x5f4229, 0.1))
    if (j.plain) continue
    // Fleeces and hides between the woven throws (hall-furnishings.ts).
    for (let x = x0 + 2.15; x < x1 - 0.5; x += 2.42) hide(j, v(x, bench.h + 0.012, z + s * 0.06), 0.46, 0.5, [0x9d9176, 0x5c402b, 0x756a59][Math.floor(j.rng() * 3)]!)
  }
}

/** A pelt with legs, thick in the middle, whose hair lies out from the spine and over the rim. */
export function hide(j: Joinery, at: Vector3, wide: number, long: number, color: number) {
  const spokes = 28, rings = [0, 0.35, 0.7, 0.92, 1], seed = j.rng() * 9
  const point = (a: number, r: number) => {
    const legs = 0.78 + 0.22 * Math.abs(Math.cos(2 * a)) ** 0.7 * 1.1 + 0.05 * Math.sin(a * 9 + seed) + 0.035 * Math.sin(a * 14 - seed)
    return v(at.x + Math.cos(a) * r * wide * legs, at.y + 0.045 * (1 - r ** 4) + 0.006 * Math.sin(a * 7 + r * 9 + seed), at.z + Math.sin(a) * r * long * legs)
  }
  const rows = rings.map((r) => Array.from({ length: spokes + 1 }, (_, i) => point(((i % spokes) / spokes) * Math.PI * 2, r)))
  const c = j.tone(color, 0.08)
  j.sheet('cloth', rows, (k) => c.clone().multiplyScalar([1.02, 1.05, 0.94, 0.74, 0.5][k]! * (0.9 + 0.2 * j.rng())).multiplyScalar(0.62), true)
  if (j.plain) return
  // The hair has numbers of its own: what is built after it stays the same.
  const rng = random(Math.round(seed * 1e5)), locks = Math.round(2700 * wide * long), hair = 0.19 * Math.min(wide, long)
  for (let k = 0; k < locks; k++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()), root = point(a, r)
    const lie = v(Math.cos(a) * (0.35 + r) + (rng() - 0.5) * 0.9, 0, Math.sin(a) * (0.35 + r) + (rng() - 0.5) * 0.9).normalize()
    const side = v(-lie.z, 0, lie.x), size = hair * (0.7 + 0.6 * rng()), tilt = (rng() - 0.5) * 0.9
    const tip = root.clone().addScaledVector(lie, size).add(v(0, (0.3 - 0.42 * r * r) * size, 0))
    const tone = c.clone().multiplyScalar((0.82 + 0.36 * rng()) * (1.06 - 0.2 * r))
    j.face('plain', [root.clone().addScaledVector(side, -0.15 * size), root.clone().addScaledVector(side, 0.15 * size), tip], v(root.x, root.y - 1, root.z),
      [tone.clone().multiplyScalar(0.62), tone.clone().multiplyScalar(0.62), tone.clone().multiplyScalar(1.2)], 0, up.clone().addScaledVector(side, tilt).normalize())
  }
}

/** A kerb of stones round a bed of ash, with charred logs across the coals. */
function hearth(j: Joinery) {
  const { w, d, h } = hallHearth
  for (const s of [-1, 1]) {
    for (let x = -w / 2 + 0.06; x < w / 2 - 0.1; ) {
      const long = Math.min(0.32 + 0.2 * j.rng(), w / 2 - x)
      j.rock(x + long / 2, h * 0.42, s * (d / 2 - 0.1), long * 1.04, h * (0.86 + 0.24 * j.rng()), 0.23, j.rng() < 0.3 ? 0x57514b : 0x716b62)
      x += long
    }
    for (const z of [-0.27, 0.02, 0.3]) j.rock(s * (w / 2 - 0.1), h * 0.42, z, 0.24, h * (0.85 + 0.2 * j.rng()), 0.32, 0x655f57)
  }
  const nx = j.plain ? 4 : 26, nz = j.plain ? 2 : 8
  const rows = Array.from({ length: nz + 1 }, (_, k) => Array.from({ length: nx + 1 }, (_, i) => {
    const x = (i / nx - 0.5) * (w - 0.3), z = (k / nz - 0.5) * (d - 0.3)
    return v(x, 0.075 + 0.05 * Math.max(0, 1 - (z / 0.42) ** 2) * (0.7 + 0.3 * Math.sin(x * 4)) + 0.012 * Math.sin(x * 17 + z * 9), z)
  }))
  j.sheet('sod', rows, (k, i) => mix(0x6f6963, 0x231e1c, 0.85 * Math.max(0, 1 - Math.abs(rows[k]![i]!.z) / 0.42) + 0.25 * (j.rng() - 0.3)), true)
  for (const [x, turn, y] of [[-1.35, 0.5, 0.17], [-1.12, -0.62, 0.23], [-0.42, 0.28, 0.17], [-0.2, -0.75, 0.22], [0.85, -0.42, 0.17], [1.1, 0.66, 0.23], [1.32, 0.1, 0.18]] as const) {
    const e = v(Math.cos(turn), 0.05, Math.sin(turn)).multiplyScalar(0.32), at = v(x, y, 0.02)
    j.log(at.clone().sub(e), at.clone().add(e), 0.052 + 0.016 * j.rng(), j.tone(0x2b2320, 0.2), { sides: 8, joints: 4, crook: 0.14, groove: 0.1 })
  }
}

/** Hallvard's seat in the middle of the north bench, between two pillars. */
function highSeat(j: Joinery) {
  const z = hall.d / 2 - hall.wall - 0.6, h = hallBenches[0]!.h, pale = new Color(carved)
  for (const s of [-1, 1]) {
    const x = s * 0.72, front = z - 0.42
    j.piece('wood', v(x, h, front), v(x, h + 1.42, front), v(1, 0, 0), v(0, 0, 1), [0.075, 0.075], j.tone(0x6a452b, 0.04))
    for (const [out, side] of [[v(0, 0, -1), v(1, 0, 0)], [v(-s, 0, 0), v(0, 0, 1)]] as const)
      j.braid([v(x, h + 0.08, front).addScaledVector(out, 0.075), v(x, h + 1.36, front).addScaledVector(out, 0.075)], out, side, 0.045, 0.3, pale, 0.013)
    j.dragon(v(x, h + 1.4, front), up, v(-s, 0, 0).applyAxisAngle(up, s * 0.5), 0.36, j.tone(0x6a452b, 0.04), 0.075)
    // The arm, and a carved side below it.
    j.piece('wood', v(x, h + 0.42, front + 0.06), v(x, h + 0.46, z + 0.42), v(1, 0, 0), up, [0.055, 0.03], j.tone(0x7d5533, 0.05))
    j.piece('wood', v(x, h + 0.2, front + 0.06), v(x, h + 0.2, z + 0.42), v(1, 0, 0), up, [0.018, 0.2], j.tone(0x68472d, 0.05))
  }
  // Boards for the back, their tops cut to a gentle arch.
  const boards = j.plain ? 2 : 6
  for (let i = 0; i < boards; i++) {
    const x = ((i + 0.5) / boards - 0.5) * 1.4, top = h + 1.36 - 0.5 * (x / 1.1) ** 2
    j.piece('wood', v(x, h, z + 0.42), v(x, top, z + 0.47), v(1, 0, 0), v(0, 0, 1), [0.7 / boards - 0.003, 0.022], j.tone(0x7a5334, 0.1))
  }
  for (const [y, half] of [[0.78, 0.6], [1.08, 0.52]] as const) j.braid([v(-half, h + y, z + 0.415), v(half, h + y, z + 0.425)], v(0, 0, -1), up, 0.07, 0.4, y > 1 ? pale : new Color(madder), 0.015)
  hide(j, v(0, h + 0.014, z - 0.02), 0.6, 0.56, 0x5a3d2a)
}

/** Woven friezes under the eaves, shields, and the gable's arms. */
function hangings(j: Joinery) {
  const south = hallDoors.south.x - hall.x
  // The frieze hangs from pegs in lengths, so it sags a little between them.
  for (const s of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const wide = (2 * X - 0.5) / 12, x0 = -X + 0.25 + i * wide
      if (s < 0 && Math.abs(x0 + wide / 2 - south) < 1.25) continue
      weave(j, v(x0 + 0.02, 2.25, s * (Z - 0.05)), v(1, 0, 0), v(0, 0, -s), wide - 0.04, 0.34, i + (s > 0 ? 3 : 0))
    }
  // A great hanging behind the high seat.
  weave(j, v(-1.3, 2.27, Z - 0.075), v(1, 0, 0), v(0, 0, -1), 2.6, 1.25, 1, true)
  const paints = [[madder, 0xc8b78e], [weld, 0x3d3128], [woad, 0xc8b78e], [0x33291f, madder], [0xc8b78e, woad]] as const
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const x = -8 + i * 2
      if ((s > 0 && !x) || (s < 0 && Math.abs(x - south) < 1.6)) continue
      const [a, b] = paints[(i * 2 + (s > 0 ? 1 : 0)) % paints.length]!
      j.shield(v(x, 1.42, s * (Z - 0.03)), v(0, 0, -s), up, 0.36, a, b, i * 0.8 + s)
    }
  // Spears in a rack and two shields on the east gable, flat to the wall.
  const wall = X - 0.03
  for (const y of [0.62, 1.7]) j.piece('wood', v(wall - 0.05, y, -1.5), v(wall - 0.05, y, 1.5), v(1, 0, 0), up, [0.05, 0.045], j.tone(0x553a25, 0.06))
  for (let i = 0; i < 9; i++) {
    const z = -1.3 + i * 0.325, tilt = (j.rng() - 0.5) * 0.08, top = 2.32 + 0.16 * j.rng(), x = wall - 0.13
    if (Math.abs(z) < 0.1) continue
    j.log(v(x, 0.02, z), v(x, top, z + tilt), 0.017, j.tone(0x9b7748, 0.12), { sides: 6, joints: 2, crook: 0.03, groove: 0 })
    if (j.plain) continue
    // A leaf-shaped blade: two faces to a ridge on each side.
    const iron = new Color(0x8d9293), p = (y: number, q: number, d: number) => v(x + d, top + y, z + tilt + q)
    for (const e of [-1, 1]) for (const f of [-1, 1])
      j.face('plain', [p(0, 0, f * 0.012), p(0.09, e * 0.032, 0), p(0.34, 0, 0), p(0.1, 0, f * 0.012)], p(0.1, 0, 0), iron.clone().multiplyScalar(e > 0 ? 1.1 : 0.85))
  }
  for (const s of [-1, 1]) j.shield(v(X - 0.04, 1.5, s * 2.25), v(-1, 0, 0), up, 0.42, s > 0 ? woad : madder, 0xc8b78e, s)
  weave(j, v(X - 0.07, 3.5, -1.25), v(0, 0, 1), v(-1, 0, 0), 2.5, 0.8, 5, true)
}

/** Wool on a rod: borders, and a row of stepped lozenges in the middle. */
function weave(j: Joinery, at: Vector3, run: Vector3, out: Vector3, wide: number, tall: number, seed: number, grand = false) {
  const nx = j.plain ? 2 : Math.round(wide / (grand ? 0.043 : 0.052)), ny = j.plain ? 2 : Math.round(tall / (grand ? 0.045 : 0.035))
  const grounds = [madder, woad, 0x6c5a2f, 0x7a3a25], ground = new Color(grounds[seed % grounds.length]!), other = new Color(grounds[(seed + 1) % grounds.length]!)
  const pale = new Color(wool), gold = new Color(weld)
  const rows = Array.from({ length: ny + 1 }, (_, k) => Array.from({ length: nx + 1 }, (_, i) => {
    const u = i / nx, t = k / ny
    return at.clone().addScaledVector(run, u * wide).addScaledVector(up, -t * tall - 0.02 * Math.sin(u * Math.PI))
      .addScaledVector(out, 0.012 + 0.014 * t * Math.sin(u * wide * 9 + seed) + 0.012 * t)
  }))
  // Which way round the sheet faces follows from the two directions.
  const flip = new Vector3().crossVectors(run, up).dot(out) < 0
  const motif = grand ? 0.62 : 0.42
  j.sheet('cloth', rows, (k, i) => {
    const t = k / ny, x = (i / nx) * wide, edge = Math.min(t, 1 - t) * tall
    let c = ground
    if (!j.plain) {
      if (edge < 0.036) c = gold
      else if (edge < 0.075) c = other
      else {
        // Steps, as the loom makes them.
        const across = Math.abs(((x + seed * 0.1) % motif) / motif - 0.5) * 2, down = Math.abs(((t * tall) / (grand ? 0.52 : tall)) % 1 - 0.5) * 2
        const d = Math.round((across + down) * 5) / 5
        c = d < 0.45 ? gold : d < 0.65 ? other : d < 0.85 ? pale : ground
      }
    }
    const high = at.y - t * tall
    return smoked(c, high - 0.35).multiplyScalar(0.86 + 0.14 * j.rng() + 0.1 * Math.sin(x * 9 + seed) * t)
  }, flip)
  const p = (u: number) => at.clone().addScaledVector(run, u).addScaledVector(out, 0.012).addScaledVector(up, 0.006)
  j.log(p(-0.03), p(wide + 0.03), 0.013, j.tone(0x7d5f3b, 0.1), { sides: 6, joints: 2, groove: 0 })
}

/** The coals: small lumps that glow from below, their colour in the vertices. */
export function hallCoals(j: Joinery) {
  const { w, d } = hallHearth
  for (let i = 0; i < 420; i++) {
    const x = (j.rng() - 0.5) * (w - 0.55), z = (j.rng() + j.rng() - 1) * (d / 2 - 0.2)
    const heat = Math.max(0, 1 - (z / (d / 2 - 0.16)) ** 2) * (0.35 + 0.65 * j.rng())
    j.ball('plain', v(x, 0.105 + 0.025 * j.rng(), z), 0.018 + 0.026 * j.rng(), mix(0x2a0a04, 0xff8a2c, heat ** 1.4), { sides: 5, tall: 0.7, foot: 0.35 })
  }
}
