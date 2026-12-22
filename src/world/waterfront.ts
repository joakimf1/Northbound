import { Color, Group, Mesh, MeshBasicMaterial, PointLight, Vector3 } from 'three'
import type { Land } from './cove.ts'
import { crafted } from './craft.ts'
import { Joinery, palette } from './joinery.ts'
import { dressQuay } from './quayside.ts'
import { sites } from './sites.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1)
const iron = 0x34312f, soot = 0x3d342d

/** The smithy, the market stall and the boat on the stocks. */
export function waterfront(land: Land) {
  const root = new Group()
  sites.forEach((site, i) => {
    const group = new Group()
    group.name = site.id
    group.position.set(site.x, land.height(site.x, site.z), site.z)
    root.add(group)
    if (i === 0) {
      group.add(hearth())
      const glow = new PointLight(0xffa05c, 5.3, 4.5)
      glow.position.set(0.48, 1.36, 0.43)
      group.add(glow)
    }
    group.add(crafted(369 + i, [smithy, stall, stocks][i]!, { reach: 24 }))
  })
  return { root, update: dressQuay(root.children[0]!, root.children[1]!) }
}

/** An open-fronted charcoal forge that faces east (+x). */
function smithy(j: Joinery) {
  j.paving(-2.05, 2.25, -1.8, 1.8, 0.03)
  const c = () => j.tone(palette.warm, 0.2).lerp(new Color(palette.grey), 0.4 * j.rng())
  const rows = 11, step = 2.46 / rows
  for (let k = 0; k < rows; k++) {
    const y = 0.1 + k * step
    for (const side of [-1, 1]) j.log(v(-2.32, y, side * 1.89), v(0.98 + 0.05 * j.rng(), y, side * 1.89), 0.125, c())
    j.log(v(-2.08, y + step / 2, -2.12), v(-2.08, y + step / 2, 2.12), 0.125, c())
  }
  for (const side of [-1, 1]) j.board(-0.55, 1.25, side * 1.87, 2.95, 2.4, 0.04, 0x2f2a1d, 'wood', 0)
  j.board(-2.06, 1.25, 0, 0.04, 2.5, 3.7, 0x2f2a1d, 'wood', 0)
  // Front posts with curved braces, on stones.
  for (const side of [-1, 1]) {
    const z = side * 1.87
    j.rock(2, 0.04, z, 0.42, 0.2, 0.42, palette.stone)
    j.log(v(2, 0.1, z), v(2, 2.6, z), 0.115, j.tone(palette.dark, 0.1), { crook: 0.04, groove: 0 })
    j.log(v(0.98, 0, z), v(0.98, 2.6, z), 0.1, j.tone(palette.dark, 0.1), { crook: 0.04, groove: 0 })
    j.piece('wood', v(2, 1.95, z), v(1.42, 2.5, z), Z, v(0.7, 0.7, 0), [0.045, 0.06], j.tone(palette.dark, 0.1))
    j.piece('wood', v(2, 1.95, z), v(2, 2.5, z - side * 0.58), X, v(0, 0.7, side * 0.7), [0.045, 0.06], j.tone(palette.dark, 0.1))
    j.log(v(-2.5, 2.6, z), v(2.52, 2.6, z), 0.115, j.tone(palette.dark, 0.1), { joints: 4 })
  }
  j.log(v(2, 2.56, -2.2), v(2, 2.56, 2.2), 0.115, j.tone(palette.dark, 0.1), { joints: 4 })
  j.log(v(2, 2.6, 0), v(2, 3.85, 0), 0.08, j.tone(palette.dark, 0.1), { sides: 8, groove: 0 })
  for (const side of [-1, 1]) j.piece('wood', v(2, 2.66, side * 0.95), v(2, 3.4, side * 0.1), X, v(0, 0.75, side * 0.66), [0.04, 0.055], j.tone(palette.dark, 0.1))
  const roof = { x: 0, y: 4, z: 0, length: 5.24, depth: 4.8, drop: 0.6 * 2.4, sag: 0.05 }
  for (const [q, r] of [[0, 0.1], [1.05, 0.085]] as const)
    for (const side of q ? [-1, 1] : [1]) j.log(v(-2.55, 3.93 - q * 0.6 - r * 1.35, side * q), v(2.55, 3.93 - q * 0.6 - r * 1.35, side * q), r, j.tone(palette.dark, 0.1), { sides: 8, joints: 2 })
  j.gable(-2.12, 0, 4, 2.6, 1.22, -1, palette.grey)
  j.shakes(roof, { color: 0x4f463d, exposure: 0.33, moss: 0.08 })
  j.bargeboards(roof, { wide: 0.2, color: 0x5a402a })

  // The hearth: a bench of stone, a tapering hood and a tall stack.
  j.stack(-0.65, 0.48, 1.15, 1.9, 0, 1.1, { taper: 0, color: 0x625b53 })
  j.board(-0.65, 1.08, 0.48, 1.1, 0.06, 1.84, soot, 'stone', 0)
  j.stack(0.05, 0.48, 0.86, 1.52, 0, 0.88, { taper: 0, color: 0x5b544d })
  j.board(0.05, 0.89, 0.48, 0.92, 0.12, 1.58, soot, 'stone', 0.01)
  for (const side of [-1, 1]) j.board(0.06, 1, 0.48 + side * 0.76, 0.9, 0.12, 0.07, 0x4b443d, 'stone', 0.012)
  j.piece('stone', v(-0.42, 1.75, 0.48), v(-0.72, 2.75, 0.48), X, Z, [0.78, 0.92], new Color(0x57504a), { end: [0.42, 0.52], rough: 0.012 })
  for (const side of [-1, 1]) j.board(-0.62, 1.42, 0.48 + side * 0.8, 1, 0.74, 0.2, 0x57504a, 'stone', 0.012)
  j.board(-1.08, 1.42, 0.48, 0.2, 0.74, 1.7, 0x2b2623, 'stone', 0)
  j.board(0.36, 1.79, 0.48, 0.1, 0.13, 1.9, palette.tar)
  j.stack(-0.72, 0.48, 0.92, 1.1, 2.6, 4.95, { taper: 0.16 })
  for (const [x, z, w, d] of [[-0.72, 0.03, 1, 0.24], [-0.72, 0.93, 1, 0.24], [-1.08, 0.48, 0.22, 0.8], [-0.36, 0.48, 0.22, 0.8]] as const) j.rock(x, 5, z, w, 0.14, d, 0x403b37)

  // Bellows beside the fire: two boards, pleated hide and an iron nozzle.
  const hide = new Color(0x5c3a24)
  for (let k = 0; k < 4; k++)
    j.turned('cloth', -0.62, 0.66 + k * 0.07, -0.98, [[0.23, 0], [0.265, 0.035], [0.23, 0.07]], hide, 14)
  for (const y of [0.64, 0.95]) j.turned('wood', -0.62, y, -0.98, [[0, 0], [0.28, 0], [0.28, 0.035], [0, 0.035]], j.tone(palette.warm, 0.05), 14)
  j.log(v(-0.62, 0.72, -0.76), v(-0.62, 0.86, -0.42), 0.035, new Color(iron), { sides: 7, joints: 1 })
  j.log(v(-0.62, 0.98, -1.05), v(0.12, 1.32, -1.2), 0.022, j.tone(palette.warm), { sides: 6, joints: 1 })
  for (const [dx, dz] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]] as const) j.board(-0.62 + dx, 0.32, -0.98 + dz, 0.06, 0.64, 0.06, palette.dark)

  // The anvil on its stump, with a horn toward the light.
  j.log(v(1.92, 0, 0), v(1.92, 0.74, 0), 0.27, j.tone(0x7a5c3c, 0.05), { sides: 12, joints: 2, crook: 0.03, groove: 0 })
  j.turned('plain', 1.92, 0.6, 0, [[0.282, 0], [0.282, 0.05]], new Color(iron), 14)
  const steel = new Color(0x4d4a48), face = new Color(0x8d8a86)
  j.piece('plain', v(1.92, 0.73, 0), v(1.92, 0.84, 0), X, Z, [0.13, 0.19], steel, { end: [0.075, 0.11] })
  j.piece('plain', v(1.92, 0.84, 0), v(1.92, 0.95, 0), X, Z, [0.075, 0.11], steel, { end: [0.1, 0.25] })
  j.piece('plain', v(1.92, 1.01, -0.27), v(1.92, 1.01, 0.23), X, Y, [0.1, 0.06], steel)
  j.piece('plain', v(1.92, 1.02, 0.23), v(1.92, 1.05, 0.5), X, Y, [0.085, 0.045], steel, { end: [0.012, 0.012] })
  j.board(1.92, 1.073, -0.02, 0.19, 0.008, 0.48, 0, 'plain', 0)
  j.face('plain', [v(1.825, 1.079, -0.265), v(2.015, 1.079, -0.265), v(2.015, 1.079, 0.225), v(1.825, 1.079, 0.225)], v(1.92, 0, 0), face)

  // The work bench, and tools and new axes along the walls.
  j.board(-1.76, 0.86, -0.92, 0.46, 0.07, 1.5, palette.warm)
  for (const dz of [-1.55, -0.3]) for (const dx of [-1.92, -1.6]) j.board(dx, 0.42, dz, 0.08, 0.84, 0.08, palette.dark)
  j.board(-0.45, 1.72, -1.73, 1.9, 0.07, 0.05, palette.dark)
  const forged = new Color(0x5b5855)
  for (let i = 0; i < 6; i++) {
    const x = -1.25 + i * 0.31, z = -1.69
    if (i % 3 === 0) {
      // Tongs.
      for (const s of [-1, 1]) j.piece('plain', v(x + s * 0.045, 1.18, z), v(x - s * 0.02, 1.68, z), X, Z, [0.008, 0.008], forged)
      for (const s of [-1, 1]) j.piece('plain', v(x + s * 0.045, 1.18, z), v(x - s * 0.012, 1.09, z), X, Z, [0.011, 0.01], forged)
    } else {
      j.log(v(x, 1.12, z), v(x, 1.7, z), 0.014, j.tone(palette.warm), { sides: 6, joints: 1 })
      if (i % 3 === 1) j.board(x, 1.66, z + 0.01, 0.17, 0.065, 0.06, 0x5b5855, 'plain', 0)
      else j.face('plain', [v(x - 0.02, 1.7, z + 0.02), v(x - 0.02, 1.6, z + 0.02), v(x + 0.15, 1.54, z + 0.02), v(x + 0.15, 1.73, z + 0.02)], v(x, 1.6, -2), forged)
    }
  }
  // Horseshoes nailed up for luck and for sale.
  for (let i = 0; i < 4; i++) j.ring(v(-1.9, 1.75 + (i % 2) * 0.1, -1.4 + i * 0.27), X, Y, Z, 0.07, 0.022, forged, 'plain')
  j.barrel(1, 0.03, -1.22, 0.72, 0.31, { water: true })
  // Charcoal in a heap by the wall.
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.36 * Math.sqrt(i / 26)
    j.rock(-0.3 + Math.cos(a) * r * 1.3, 0.07 + 0.2 * (1 - r / 0.36), 1.52 + Math.sin(a) * r * 0.6, 0.15, 0.1, 0.12, 0x211d1b)
  }
}

/** Small embers with dark charcoal between them. */
function hearth() {
  const j = new Joinery(164)
  for (let i = 0; i < 46; i++) {
    const a = j.rng() * Math.PI * 2, r = Math.sqrt(j.rng())
    const color = j.rng() > 0.66 ? new Color(1.6 + j.rng() * 0.7, 0.25 + j.rng() * 0.24, 0.046) : new Color(0.12, 0.04, 0.02)
    j.ball('plain', v(0.09 + 0.33 * r * Math.cos(a), 0.99 + 0.085 * (1 - r), 0.48 + 0.6 * r * Math.sin(a)), 0.05 + 0.04 * j.rng(), color, { tall: 0.6, sides: 6 })
  }
  return new Mesh(j.build().get('plain')!, new MeshBasicMaterial({ vertexColors: true }))
}

/** The market stall: a striped wool canopy over crates of fruit and greens. */
function stall(j: Joinery) {
  for (const s of [-1, 1])
    for (const end of [-1, 1]) {
      j.log(v(end * 1.52, -0.3, s * 0.92), v(end * 1.52, 2.2, s * 0.98), 0.062, j.tone(palette.warm, 0.12), { sides: 8, groove: 0 })
      j.piece('wood', v(end * 1.52, 1.8, s * 0.96), v(end * 1.14, 2.14, s * 0.98), Z, v(0.7 * end, 0.7, 0), [0.022, 0.03], j.tone(palette.warm, 0.12))
    }
  for (const s of [-1, 1]) {
    j.log(v(-1.84, 2.18, s * 0.99), v(1.84, 2.18, s * 0.99), 0.05, j.tone(palette.warm, 0.12), { sides: 8, groove: 0 })
    j.piece('wood', v(s * 1.52, 2.13, -0.98), v(s * 1.52, 2.56, 0), X, v(0, 0.9, -0.44), [0.03, 0.035], j.tone(palette.warm, 0.12))
    j.piece('wood', v(s * 1.52, 2.13, 0.98), v(s * 1.52, 2.56, 0), X, v(0, 0.9, 0.44), [0.03, 0.035], j.tone(palette.warm, 0.12))
  }
  j.log(v(-1.84, 2.67, 0), v(1.84, 2.67, 0), 0.048, j.tone(palette.warm, 0.12), { sides: 8, groove: 0 })
  // Woven lengths, sewn together, that sag between the poles.
  const dyed = new Color(0x8c3425), raw = new Color(0xd6c6a2), stripes = 11, fine = 4
  const cloth = (x: number, t: number): Vector3 => {
    const slack = Math.cos((x / 1.76) * Math.PI * 1.5) * 0.02 + 0.012 * Math.sin(x * 9)
    const q = Math.min(1, t)
    const belly = 0.05 * Math.sin(q * Math.PI)
    const droop = 0.03 * (1 - (x / 1.76) ** 2)
    return v(x, 2.735 - 0.5 * q - belly - slack * q - droop, 1.08 * q)
  }
  for (const s of [-1, 1])
    for (let k = 0; k < stripes; k++) {
      const rows = Array.from({ length: 9 }, (_, r) =>
        Array.from({ length: fine + 1 }, (_, i) => {
          const u = i / fine, x = ((k + u) / stripes - 0.5) * 3.52
          const p = cloth(x, Math.min(1, r / 6))
          // The hem hangs in a scallop below the pole.
          const hem = Math.max(0, r - 6) / 2
          p.y -= hem * (0.13 + 0.1 * Math.sin(u * Math.PI))
          p.z += hem * 0.012 * Math.sin(x * 11)
          p.z *= s
          return p
        }))
      const base = (k % 2 ? dyed : raw).clone().multiplyScalar(0.94 + 0.12 * j.rng())
      j.sheet('cloth', rows, (r, i) => base.clone().multiplyScalar((0.88 + 0.12 * Math.min(1, r / 3)) * (i % fine ? 1 : 0.88) * (r > 6 ? 0.9 : 1)), s > 0)
    }

  // The counter, with a plank front on battens.
  for (let i = 0; i < 13; i++) j.board(-1.44 + i * 0.24, 0.42 + 0.02 * j.rng(), 0.93, 0.228, 1.06, 0.035, 0x7a5334)
  for (const y of [0.2, 0.74]) j.board(0, y, 0.9, 3.1, 0.09, 0.03, palette.dark)
  for (const s of [-1, 1]) for (const z of [0.34, 0.86]) j.board(s * 1.42, 0.3, z, 0.09, 1.32, 0.09, palette.dark)
  for (let i = 0; i < 3; i++) j.board(0, 0.985, 0.4 + i * 0.245, 3.3, 0.05, 0.238, palette.warm)

  const goods = [
    { color: 0x9b2f20, second: 0xb9782d, r: 0.062, tall: 0.92, lumps: 0 },
    { color: 0xc9a24a, second: 0xd8c78a, r: 0.066, tall: 0.9, lumps: 0 },
    { color: 0x7c9a4c, second: 0xa5b96c, r: 0.115, tall: 0.86, lumps: 0.05 },
  ]
  goods.forEach(({ color, second, r, tall, lumps }, k) => {
    const x = (k - 1) * 0.98, y = 1.012
    for (const s of [-1, 1]) {
      for (const h of [0.045, 0.125]) {
        j.board(x, y + h, 0.64 + s * 0.27, 0.92, 0.07, 0.018, palette.pale)
        j.board(x + s * 0.45, y + h, 0.64, 0.018, 0.07, 0.54, palette.pale)
      }
      for (const e of [-1, 1]) j.board(x + e * 0.435, y + 0.09, 0.64 + s * 0.25, 0.03, 0.18, 0.03, palette.dark)
    }
    j.board(x, y + 0.04, 0.64, 0.88, 0.02, 0.52, 0x3a2a1c, 'wood', 0)
    const nx = Math.floor(0.84 / (r * 2)), nz = Math.floor(0.5 / (r * 2))
    for (let layer = 0; layer < 2; layer++)
      for (let a = 0; a < nx - layer; a++)
        for (let b = 0; b < nz - layer; b++) {
          const at = v(x + (a - (nx - layer - 1) / 2) * r * 2.04 + (j.rng() - 0.5) * r * 0.3, y + 0.06 + r * (1 + layer * 1.35) + (j.rng() - 0.5) * 0.012,
            0.64 + (b - (nz - layer - 1) / 2) * r * 2.04 + (j.rng() - 0.5) * r * 0.3)
          const c = new Color(color).lerp(new Color(second), j.rng() ** 2).multiplyScalar(0.85 + 0.25 * j.rng())
          j.ball('plain', at, r * (0.92 + 0.12 * j.rng()), c, { tall, lumps, sides: lumps ? 10 : 8 })
          if (!lumps) j.board(at.x, at.y + r * tall + 0.006, at.z, 0.007, 0.026, 0.007, 0x4a3520, 'plain', 0)
        }
  })
  // Cheeses, a crock of honey and a sack of meal behind the counter.
  for (const [x, z, h] of [[-1.3, 0.42, 0], [-1.28, 0.44, 0.085]] as const) j.turned('plain', x, 1.012 + h, z, [[0.1, 0], [0.115, 0.04], [0.1, 0.08], [0, 0.082]], new Color(0xc99a48), 14)
  j.turned('plain', 1.42, 1.012, 0.44, [[0.06, 0], [0.085, 0.06], [0.08, 0.13], [0.055, 0.17], [0.062, 0.19], [0, 0.19]], new Color(0x7d5a3e), 12)
  j.barrel(-1, 0, -0.28)
  j.barrel(0.96, 0, -0.29, 0.74, 0.29)
  for (const [x, z, r] of [[-0.35, -0.5, 0.24], [0.2, -0.42, 0.22]] as const) {
    j.ball('cloth', v(x, r * 0.95, z), r, new Color(0xb39c74), { tall: 1.15, lumps: 0.03, sides: 10 })
    j.turned('cloth', x, r * 1.98, z, [[0.05, 0], [0.04, 0.05], [0.09, 0.12]], new Color(0xb39c74), 8)
  }
}

/** A clinker boat on the stocks: keel, stems and frames, half planked. */
function stocks(j: Joinery) {
  const half = 2.1
  /** Outline of the finished hull: `t` along it from -1 to 1, `k` from keel to rail. */
  const hull = (t: number, k: number, side: number, proud = 0) => {
    const full = Math.max(0, 1 - Math.abs(t) ** 2.3), wide = 0.8 * full
    const belly = Math.sin(Math.min(1, k * 1.08) * Math.PI * 0.5) ** (0.8 + 0.7 * Math.abs(t))
    const low = 0.55 + 0.2 * Math.abs(t) ** 4, high = 1.14 + 0.42 * Math.abs(t) ** 2.6
    return v(side * (wide * belly + 0.035 + proud), low + (high - low) * k ** (1.35 - 0.35 * Math.abs(t)), t * half)
  }
  for (const z of [-1.25, 1.25]) {
    j.log(v(-0.92, 0.1, z), v(0.92, 0.1, z), 0.1, j.tone(palette.grey, 0.12), { sides: 8 })
    for (const s of [-1, 1]) {
      j.board(s * 0.13, 0.32, z, 0.09, 0.4, 0.16, palette.grey)
      j.log(v(s * 0.8, 0.14, z), v(s * 0.52, 0.86, z), 0.045, j.tone(palette.warm, 0.12), { sides: 7, joints: 1 })
    }
  }
  j.piece('wood', v(0, 0.47, -1.72), v(0, 0.47, 1.72), X, Y, [0.05, 0.1], j.tone(palette.pale, 0.05))
  for (const end of [-1, 1]) {
    const curve = [[1.7, 0.46], [1.98, 0.6], [2.16, 0.9], [2.24, 1.3], [2.36, 1.72]].map(([z, y]) => v(0, y!, end * z!))
    for (let i = 0; i + 1 < curve.length; i++) {
      const a = curve[i]!, b = curve[i + 1]!, run = v(0, 0, 0).subVectors(b, a).normalize()
      j.piece('wood', a, b.clone().addScaledVector(run, 0.02), X, new Vector3().crossVectors(X, run), [0.045 - i * 0.003, 0.095 - i * 0.012], j.tone(palette.pale, 0.03), { end: [0.042 - i * 0.003, 0.083 - i * 0.012] })
    }
  }
  // Overlapping strakes, riveted; the top two are still to come.
  const strakes = 7, done = 5, steps = 16
  for (const side of [-1, 1])
    for (let s = 0; s < done; s++) {
      const fresh = j.tone(s > 3 ? 0xc39a63 : 0xa97c4b, 0.1)
      const line = (k: number, proud: number) => Array.from({ length: steps + 1 }, (_, i) => hull(-0.985 + (1.97 * i) / steps, k, side, proud))
      const low = Math.max(0.01, (s - 0.16) / strakes), high = (s + 1) / strakes
      j.sheet('wood', [line(low, 0.034), line((low + high) / 2, 0.026), line(high, 0.012)], (r) => fresh.clone().multiplyScalar(r ? 1 : 0.86), side < 0)
      j.sheet('wood', [line(low, 0.01), line(high, -0.008)], () => fresh.clone().multiplyScalar(0.62), side > 0)
      j.sheet('wood', [line(low, 0.01), line(low, 0.034)], () => fresh.clone().multiplyScalar(0.5), side < 0)
      j.sheet('wood', [line(high, -0.008), line(high, 0.012)], () => fresh.clone().multiplyScalar(1.1), side > 0)
      for (let i = 1; i < 20; i++) {
        const p = hull(-0.97 + i * 0.097, low + 0.03, side, 0.036)
        j.board(p.x, p.y, p.z, 0.012, 0.016, 0.016, 0x3b3633, 'plain', 0)
      }
    }
  for (let f = -5; f <= 5; f++) {
    const t = f * 0.165, c = j.tone(palette.pale, 0.1)
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const a = hull(t, i / 7, side, -0.045), b = hull(t, (i + 1) / 7, side, -0.045)
        if (!i) a.x = 0
        const run = v(0, 0, 0).subVectors(b, a).normalize()
        j.piece('wood', a, b.addScaledVector(run, 0.012), Z, new Vector3().crossVectors(Z, run), [0.028, 0.034], c, { hidden: i ? '0' : '01' })
      }
    if (f % 2 === 0) {
      const a = hull(t, 0.62, -1, -0.06), b = hull(t, 0.62, 1, -0.06)
      j.piece('wood', a, b, Z, Y, [0.04, 0.018], j.tone(palette.pale, 0.1))
    }
  }
  // Planks, a mallet and shavings under the boat.
  for (let i = 0; i < 4; i++) j.piece('wood', v(0.78 + i * 0.012, 0.04 + i * 0.045, -0.95 + i * 0.05), v(0.8 - i * 0.02, 0.04 + i * 0.045, 1 - i * 0.1), X, Y, [0.09, 0.019], j.tone(0xb88f5b, 0.12), { rough: 0.004 })
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 40), c = j.tone(0xcaa670, 0.12)
    const at = v(Math.cos(a) * r * 0.75, 0.035, Math.sin(a) * r * 1.7), run = v(Math.cos(i * 1.7), 0.12, Math.sin(i * 1.7)).multiplyScalar(0.045)
    j.face('plain', [at.clone().sub(run), at.clone().add(run), at.clone().add(run).add(v(run.z * 0.4, 0.02, -run.x * 0.4)), at.clone().sub(run).add(v(run.z * 0.4, 0.02, -run.x * 0.4))], v(at.x, -1, at.z), c)
  }
}
