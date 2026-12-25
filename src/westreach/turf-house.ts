// The houses of Westreach, built with joinery.ts: thick walls of turf on a
// footing of field stones, a timber front between them, and a roof of living
// turf that comes down to the walls. There is little timber here, and what
// there is drifts ashore, so it is spent on the gable with the door.
//
// In the carpenter's frame the ridge runs along x and the door is at −x.
import { Color, Matrix4, Vector3 } from 'three'
import { n } from '../world/cove.ts'
import { crafted } from '../world/craft.ts'
import { palette, type Joinery, type Roof } from '../world/joinery.ts'
import { portal } from '../world/longhouse.ts'
import { pitch, ridge, type houses } from './fossavik.ts'

type House = (typeof houses)[number]
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0)
const turned = new Matrix4().makeRotationY(-Math.PI / 2)
/** Thickness of the walls at the foot, and how much they lean in. */
const thick = { hall: 1.3, home: 1.15, forge: 1.1, boats: 0.95, cell: 0.95 }
const lean = 0.13
const driftwood = 0x8b8070, tarred = 0x4a3728

/** Where light shows, in the house's own frame, for village.ts: x, y, z, width, height. */
export function panes({ w, d, h, kind }: Pick<House, 'w' | 'd' | 'h' | 'kind'>) {
  if (kind === 'boats' || kind === 'cell') return []
  const front = -d / 2 + 0.24
  return kind === 'hall'
    ? ([[-1.05, h + 0.72, front, 0.34, 0.4], [1.05, h + 0.72, front, 0.34, 0.4]] as const)
    : ([[0, h + 0.62, front, 0.36, 0.34]] as const)
}
/** Where the smoke leaves the roof, in the house's own frame. */
export const smokeHole = (h: House) => ({ x: 0, y: ridge(h) + 0.62, z: h.kind === 'hall' ? 1.5 : 0.8 })

export function turfHouse(house: House, index: number) {
  const frame = new Matrix4().makeRotationY(house.yaw).setPosition(house.x, house.y, house.z).multiply(turned)
  return crafted(8100 + index, (j) => plan(j, house, index), { frame, name: 'westreach:' + house.id, reach: 26 })
}

function plan(j: Joinery, house: House, index: number) {
  const { w: D, d: L, h, kind } = house, t = thick[kind], inner = D / 2 - t, top = ridge(house)
  const roofAt = (z: number) => top - Math.abs(z) * pitch
  walls(j, L, D, h, t, index, roofAt)

  const roof: Roof = { x: 0.12, y: top + 0.02, z: 0, length: L + 0.42, depth: D + 0.12, drop: (D / 2 + 0.06) * pitch, sag: 0.02 + 0.006 * L }
  const grass = j.sod(roof, { spacing: 0.4, thick: 0.2 })

  if (kind === 'boats') open(j, L, inner, roofAt)
  else front(j, house, inner, roofAt)
  j.bargeboards({ ...roof, x: -0.1, length: L + 0.02 }, { cover: 0.22, wide: kind === 'hall' ? 0.3 : 0.22, cross: kind === 'hall' ? 0.7 : 0.3, color: kind === 'hall' ? tarred : driftwood, carved: kind === 'hall' })
  // A hole for the smoke, with a lid on edge that is turned to the wind.
  if (kind !== 'boats') {
    const x = smokeHole(house).z
    for (const s of [-1, 1]) {
      j.board(x, top + 0.24, s * 0.3, 0.72, 0.36, 0.05, driftwood)
      j.board(x + s * 0.34, top + 0.24, 0, 0.05, 0.36, 0.6, driftwood)
    }
    j.piece('wood', v(x - 0.4, top + 0.66, -0.16), v(x + 0.4, top + 0.66, -0.16), v(0, 0.35, 0.94).normalize(), v(0, 0.94, -0.35).normalize(), [0.36, 0.022], j.tone(driftwood))
    j.log(v(x, top + 0.4, 0.3), v(x, top + 0.86, 0.12), 0.02, j.tone(palette.dark), { sides: 5, joints: 1, groove: 0 })
  }
  return grass
}

/** The two long walls and the back, one round shape without corners. */
function walls(j: Joinery, L: number, D: number, h: number, t: number, index: number, roofAt: (z: number) => number) {
  const round = 0.75, step = j.plain ? 0.9 : 0.3
  // Round the outside: from the front along one side, the back, and home.
  const path: { x: number; z: number; nx: number; nz: number }[] = []
  const straight = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0), count = Math.max(1, Math.round(long / step))
    for (let i = 0; i < count; i++) path.push({ x: x0 + ((x1 - x0) * i) / count, z: z0 + ((z1 - z0) * i) / count, nx, nz })
  }
  const corner = (cx: number, cz: number, from: number) => {
    const count = j.plain ? 2 : 5
    for (let i = 0; i < count; i++) {
      const a = from + ((i / count) * Math.PI) / 2
      path.push({ x: cx + round * Math.cos(a), z: cz + round * Math.sin(a), nx: Math.cos(a), nz: Math.sin(a) })
    }
  }
  const X = L / 2, Z = D / 2, soft = 0.3
  path.push({ x: -X, z: -Z + soft, nx: -0.8, nz: -0.6 })
  straight(-X + soft, -Z, X - round, -Z, 0, -1)
  corner(X - round, -Z + round, -Math.PI / 2)
  straight(X, -Z + round, X, Z - round, 1, 0)
  corner(X - round, Z - round, 0)
  straight(X - round, Z, -X + soft, Z, 0, 1)
  path.push({ x: -X + soft, z: Z, nx: 0, nz: 1 }, { x: -X, z: Z - soft, nx: -0.8, nz: 0.6 })

  const soil = new Color(0x5b4a33), green = new Color(0x666c3b), pale = new Color(0x85794f)
  const seed = index * 7.3, courses = Math.round((h + 0.5) / (j.plain ? 0.5 : 0.24)), rows: Vector3[][] = [], tones: number[] = []
  const at = (p: (typeof path)[number], y: number, out: number, i: number) => {
    const bulge = 0.09 * n(i * 0.23 + seed, y * 1.1) + 0.05 * n(i * 0.71, y * 3.1 + seed)
    const q = out + bulge - lean * Math.max(0, y)
    return v(p.x + p.nx * q, y, p.z + p.nz * q)
  }
  // Strips of turf laid grass side down, each a little proud of the next.
  for (let k = 0; k <= courses; k++) {
    const y = -0.4 + ((h + 0.5) * k) / courses
    rows.push(path.map((p, i) => at(p, y + 0.07 * n(i * 0.26, k * 1.7 + seed) + 0.03 * n(i * 0.9, k + seed), 0.04, i)))
    tones.push(1)
    if (k < courses) {
      rows.push(path.map((p, i) => at(p, y + 0.2 + 0.07 * n(i * 0.26, (k + 1) * 1.7 + seed) + 0.03 * n(i * 0.9, k + 1 + seed), 0.0, i)))
      tones.push(0.7)
    }
  }
  j.sheet('sod', rows, (row, i) => {
    const p = rows[row]![i]!, wet = 0.5 + 0.5 * n(i * 0.17 + seed, p.y * 1.7), block = n(Math.floor(i / 2.3 + (row >> 1) * 0.5) * 3.7 + seed, (row >> 1) * 5.1)
    // Moss and grass take the walls from above; the soil shows lower down.
    const mossy = 0.3 + 0.4 * wet + 0.35 * (p.y / h) + 0.3 * block
    return soil.clone().lerp(green, Math.max(0, Math.min(1, mossy))).lerp(pale, 0.35 * Math.max(0, -block)).multiplyScalar(tones[row]! * (0.9 + 0.2 * block) * (p.y < 0.1 ? 0.8 : 1))
  }, true)

  // The gable at the back is turf as well, up to the ridge.
  const steps = j.plain ? 3 : 11
  const back = Array.from({ length: steps + 1 }, (_, k) => {
    const u = k / steps, y = h * 0.82 + (roofAt(0) - h * 0.82) * u, half = Math.max(0.02, Math.min(Z - 0.12, (roofAt(0) - y) / pitch))
    return Array.from({ length: j.plain ? 5 : 15 }, (_, i) => {
      const q = (i / (j.plain ? 4 : 14)) * 2 - 1
      return v(X - lean * y - 0.02 + 0.05 * n(q * 3 + seed, y * 2.1), y, q * half)
    })
  })
  j.sheet('sod', back, (row, i) => soil.clone().lerp(green, 0.35 + 0.4 * (0.5 + 0.5 * n(i * 0.5 + seed, row * 0.6))).multiplyScalar(row % 2 ? 0.62 : 0.95), true)

  // The cut ends of the long walls beside the front.
  for (const s of [-1, 1] as const) {
    const cols = j.plain ? 2 : 6, high = j.plain ? 3 : 18
    const end = Array.from({ length: high + 1 }, (_, k) => Array.from({ length: cols + 1 }, (_, i) => {
      const u = i / cols, y0 = -0.4 + (h + 0.4) * (k / high)
      const z = s * (Z - soft * 0.4 - lean * Math.max(0, y0) - u * (t - soft * 0.4))
      const y = -0.4 + (roofAt(z) + 0.4) * (k / high)
      return v(-X - 0.03 + 0.09 * u * u + 0.05 * n(i * 0.6 + seed, y * 2.3) + (k % 2 ? 0.03 : 0), y, z)
    }))
    j.sheet('sod', end, (row, i) => soil.clone().lerp(green, 0.2 + 0.5 * (0.5 + 0.5 * n(i * 0.7 + seed, row * 0.4))).multiplyScalar(row % 2 ? 0.6 : 0.95), s > 0)
  }

  // Field stones under it all, two courses and here and there a third.
  if (!j.plain) for (let k = 0; k < 3; k++)
    for (let i = k % 2; i < path.length; i += 1) {
      const p = path[i]!, lot = n(i * 0.41 + seed, k * 3)
      if (k === 2 && lot < 0.12) continue
      const y = 0.06 + k * 0.2, along = 0.34 + 0.07 * lot
      j.rock(p.x + p.nx * (0.0 - lean * y), y, p.z + p.nz * (0.0 - lean * y), Math.abs(p.nz) > 0.5 ? along : 0.3, 0.23, Math.abs(p.nz) > 0.5 ? 0.3 : along,
        lot > 0.25 ? 0x676b4c : lot < -0.3 ? 0x55534f : 0x716f69, 0, v(-p.nx, -0.2, -p.nz).normalize())
    }
}

/** A front of upright driftwood boards, with the door in it. */
function front(j: Joinery, house: House, inner: number, roofAt: (z: number) => number) {
  const { d: L, h, kind } = house, x = -L / 2 + 0.3, base = roofAt(inner) - 0.1, stain = kind === 'hall' ? 0x6a4a33 : driftwood
  const wide = kind === 'hall' ? 1.15 : kind === 'cell' ? 0.8 : 0.94, high = Math.min(1.86, h - 0.02)
  const count = Math.round((inner * 2 + 0.1) / (j.plain ? 0.5 : 0.21)), step = (inner * 2 + 0.1) / count
  for (let i = 0; i < count; i++) {
    const z = -inner - 0.05 + (i + 0.5) * step
    if (Math.abs(z) < wide / 2) continue
    j.board(x + (i % 2 && !j.plain ? -0.012 : 0.012), base / 2, z, 0.05, base + 0.16, step - 0.006, j.rng() < 0.2 ? 0x9b8f7c : stain)
  }
  j.gable(x + 0.01, 0, inner * 2 + 0.12, base, (inner + 0.06) * pitch, -1, stain)
  j.piece('wood', v(x - 0.07, base - 0.02, -inner - 0.1), v(x - 0.07, base - 0.02, inner + 0.1), v(1, 0, 0), up, [0.05, 0.09], j.tone(tarred, 0.1))
  // Posts hold the turf back from the boards.
  for (const s of [-1, 1]) j.log(v(x - 0.12, 0, s * (inner + 0.02)), v(x - 0.12, base + 0.1, s * (inner + 0.02)), 0.1, j.tone(tarred, 0.1), { sides: 9, joints: 3, groove: 0.2 })
  // Over the door the boards stop at the lintel.
  j.board(x, (base + high + 0.1) / 2, 0, 0.05, Math.max(0.05, base - high - 0.1), wide + 0.05, stain)
  j.board(x + 0.09, 0.08 + high / 2, 0, 0.05, high, wide + 0.04, 0x241a14)
  for (let i = 0; i < 5; i++) j.board(x + 0.04, 0.08 + high / 2, (i - 2) * (wide / 5), 0.04, high, wide / 5 - 0.008, kind === 'hall' ? 0x7a5236 : 0x6f5f4b)
  if (!j.plain) {
    for (const y of [0.42, 1.36]) j.board(x + 0.012, 0.08 + y, 0.06, 0.016, 0.055, wide * 0.8, 0x2c2a27, 'plain', 0)
    j.ring(v(x - 0.0, 1.02, -wide * 0.33), v(-1, 0, 0), up, v(0, 0, 1), 0.07, 0.02, new Color(0x5e5444), 'plain')
  }
  portal(j, v(x - 0.03, 0.04, 0), v(-1, 0, 0), wide, high, 0.1, kind === 'hall', false)
  j.rock(x - 0.55, 0.0, 0, 0.75, 0.2, wide + 0.7, 0x7d7a72)
  j.paving(x - 2.5, x - 0.3, -wide * 0.8, wide * 0.8, 0.02, 0.5, 0x6d6a63)
  for (const [z, y, , w, tall] of panes(house).map((p) => [p[0], p[1], p[2], p[3], p[4]] as const)) {
    for (const s of [-1, 1]) {
      j.board(x - 0.07, y, z + s * (w / 2 + 0.03), 0.08, tall + 0.12, 0.06, tarred)
      j.board(x - 0.08, y + s * (tall / 2 + 0.03), z, 0.09, 0.06, w + 0.14, tarred)
    }
  }
  if (kind === 'home' || kind === 'forge') j.barrel(-L / 2 - 0.62, 0, inner + 0.5, 0.82, 0.3)
  if (kind === 'forge') {
    // Bog iron, charcoal in a bin, and a stump for the small anvil.
    for (let k = 0; k < 9; k++) j.rock(-L / 2 - 0.9 + 0.5 * j.rng(), 0.1 + 0.12 * Math.floor(k / 6), -inner - 0.7 + 0.8 * j.rng(), 0.26, 0.18, 0.24, 0x6b4432)
  }
}

/** The boat house has no front: three posts, and the dark inside. */
function open(j: Joinery, L: number, inner: number, roofAt: (z: number) => number) {
  const x = -L / 2 + 0.35
  for (const s of [-1, 1]) {
    j.log(v(x, -0.1, s * inner), v(x, roofAt(inner) - 0.08, s * inner), 0.12, j.tone(driftwood, 0.12), { crook: 0.05 })
    // The inside of the long walls.
    j.sheet('sod', [-0.2, 0.9, 1.9].map((y) => [x, L / 2 - 1.1].map((q) => v(q, Math.min(y, roofAt(inner) - 0.05), s * inner))), () => new Color(0x2f261b), s > 0)
  }
  j.log(v(x, roofAt(inner) - 0.02, -inner - 0.15), v(x, roofAt(inner) - 0.02, inner + 0.15), 0.12, j.tone(driftwood, 0.12), { joints: 3 })
  j.log(v(x, roofAt(inner), 0), v(x, roofAt(0) - 0.12, 0), 0.08, j.tone(driftwood, 0.12))
  j.sheet('sod', [-0.2, 1.2, roofAt(0) - 0.2].map((y, k) => [-1, 1].map((s) => v(L / 2 - 1.1, y, s * (k === 2 ? 0.1 : inner)))), () => new Color(0x241d15), true)
}
