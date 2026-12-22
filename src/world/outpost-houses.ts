// The houses of Vikstrand and Ironwood, built with joinery.ts. On the coast
// boarded houses in weathered paint, with a loft hoist and nets; at the mine
// log houses under living turf. The gable with the door faces the common.
//
// hrafnfjord.ts gives each house in its own frame, with the door toward -z.
// The carpenter's ridges run along x, so here -x is the front: `turned`
// takes one frame to the other.
import { Color, Matrix4, Vector3 } from 'three'
import { crafted } from './craft.ts'
import { woodpile } from './cottage.ts'
import type { House } from './hrafnfjord.ts'
import { palette, type Joinery, type Roof } from './joinery.ts'
import { portal } from './longhouse.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const up = v(0, 1, 0)
const iron = 0x2c2a27
/** Height of the sill above the ground. */
const sill = 0.36

/** Red ochre, yellow ochre, bare grey and tar, long since faded. */
const paints = [0x8a3524, 0xa87c3e, 0x8d8676, 0x5a3b28] as const

/** The height of the gable above the wall plate; the smoke leaves from here. */
export const houseRise = (h: Pick<House, 'w' | 'style'>) => h.w * (h.style === 'fish' ? 0.44 : 0.278)

const turned = new Matrix4().makeRotationY(-Math.PI / 2)

export function outpostHouse(house: House, y: number, index: number) {
  const frame = new Matrix4().makeRotationY(house.yaw).setPosition(house.x, y, house.z).multiply(turned)
  return crafted(5200 + index, (j) => plan(j, house, index), { frame, name: 'outpost:house', reach: 26 })
}

/** Lit panes in the house's own frame: [x, y, z, width, height, depth]. */
export function* panes({ w, d, style }: House) {
  const out = style === 'fish' ? 0.085 : 0.15
  for (const s of [-1, 1]) {
    yield [s * w * 0.335, 1.62, -d / 2 - out, 0.52, 0.52, 0.03] as const
    for (const i of [-1, 1]) yield [s * (w / 2 + out), 1.62, i * d * 0.27, 0.03, 0.52, 0.52] as const
  }
}

function plan(j: Joinery, house: House, index: number) {
  const { h, w, d, style } = house
  const coast = style === 'fish', rise = houseRise(house)
  const paint = paints[index % paints.length]!
  // Along the ridge, and across it.
  const L = d, D = w
  j.footing(0, 0, L, D, sill, () => -0.04)
  if (coast) boardedWalls(j, L, D, h, paint)
  else j.logWalls(0, 0, L, D, sill - 0.04, h - sill + 0.04)

  const eave = coast ? 0.4 : 0.5, over = coast ? 0.5 : 0.62
  const roof: Roof = {
    x: 0, z: 0, y: h + rise + 0.07,
    length: L + over * 2,
    depth: D + eave * 2,
    drop: (rise * (D + eave * 2)) / D,
    sag: 0.03 + 0.005 * L,
  }
  for (const side of [-1, 1] as const) j.gable((side * L) / 2, 0, D, h, rise + 0.02, side, coast ? paint : palette.warm)
  const pitch = Math.atan2(rise, D / 2)
  for (const end of [-1, 1])
    for (const [q, r] of [[0, 0.1], [0.52, 0.08], [1, 0.1]] as const)
      for (const side of q ? [-1, 1] : [1]) {
        const top = h + rise * (1 - q) + 0.02 - (q ? r / Math.cos(pitch) : r * 1.4)
        j.log(v(end * (L / 2 - 0.1), top, (side * q * D) / 2), v(end * (L / 2 + over - 0.06), top, (side * q * D) / 2), r, j.tone(palette.dark), { sides: 8, joints: 1 })
      }
  const grass = coast ? undefined : j.sod(roof, { spacing: 0.4 })
  if (coast) j.shakes(roof, { color: index % 2 ? 0x5b5148 : 0x6a5d4f, exposure: 0.33, wide: 0.22, moss: 0.14 })
  j.bargeboards(roof, {
    cover: grass ? 0.24 : 0.12, wide: grass ? 0.27 : 0.21,
    color: coast ? 0x7d6a4d : palette.dark, carved: index % 4 === 0,
  })

  // The hearth's chimney comes out beside the ridge.
  const cz = -1.5, foot = h + rise * (1 - 1.5 / (D / 2)) - 0.25
  j.stack(1, cz, 0.84, 0.78, foot, h + rise + 0.72)
  j.board(1, h + rise + 0.78, cz, 1.02, 0.08, 0.96, 0x4d4a46, 'stone')

  door(j, house, coast ? 0x5d4630 : 0x64503a)
  for (const [x, wy, z, a, , c] of panes(house)) shutters(j, x, wy, z, a > c, coast ? [0x3f5b56, 0x6b3325, 0x4d4a3a, 0x7e6a3c][index % 4]! : palette.dark)

  if (coast) {
    const front = -L / 2
    // Fish and rope go up to the loft by a beam over the door.
    const beam = h + rise * 0.72
    j.piece('wood', v(front + 0.3, beam, 0), v(front - 0.95, beam, 0), v(0, 0, 1), up, [0.06, 0.075], j.tone(palette.dark))
    j.board(front - 0.075, h + rise * 0.36, 0, 0.05, rise * 0.42, 0.7, palette.dark)
    for (const s of [-1, 0, 1]) j.board(front - 0.11, h + rise * 0.36, s * 0.21, 0.03, rise * 0.39, 0.2, 0x5d4630)
    j.log(v(front - 0.82, beam - 0.08, 0), v(front - 0.82, 2.45, 0), 0.014, new Color(0xa58a5c), { sides: 5, joints: 1, crook: 0, groove: 0 })
    j.ring(v(front - 0.82, beam - 0.17, 0), v(0, 0, 1), up, v(1, 0, 0), 0.09, 0.05, new Color(palette.pale))
    j.ring(v(front - 0.82, beam - 0.17, 0), v(0, 0, -1), up, v(1, 0, 0), 0.09, 0.05, new Color(palette.pale))
    // Coils and floats on the long wall, out of the rain.
    for (const [i, x] of [-0.06, 0.06].entries()) coil(j, v(x * L, 1.75 - i * 0.12, (index % 2 ? 1 : -1) * (D / 2 + 0.1)), index % 2 ? 1 : -1)
    for (let i = 0; i < 5; i++) j.ball('wood', v(L * 0.42 - i * 0.15, 1.5 - 0.05 * Math.sin(i * 1.4), (index % 2 ? 1 : -1) * (D / 2 + 0.13)), 0.06, j.tone(i % 2 ? 0xb08a5c : 0x8a3524), { tall: 1.2, sides: 7 })
  } else woodpile(j, 0.2, 0.02, (index % 2 ? -1 : 1) * (D / 2 + 0.2), Math.min(2.6, L * 0.4), 9, index % 2 ? 0 : Math.PI)
  j.barrel(-L / 2 - 0.78, 0, D / 2 - 0.48, 0.86, 0.32)
  return grass
}

/** Upright boards with a batten over every joint; paint wears off from below. */
function boardedWalls(j: Joinery, L: number, D: number, h: number, paint: number) {
  const bare = new Color(palette.grey)
  for (const [from, run, out, length] of [
    [v(-L / 2, 0, -D / 2), v(1, 0, 0), v(0, 0, -1), L],
    [v(-L / 2, 0, D / 2), v(1, 0, 0), v(0, 0, 1), L],
    [v(-L / 2, 0, -D / 2), v(0, 0, 1), v(-1, 0, 0), D],
    [v(L / 2, 0, -D / 2), v(0, 0, 1), v(1, 0, 0), D],
  ] as const) {
    const p = (u: number, y: number, q: number) => from.clone().addScaledVector(run, u).addScaledVector(up, y).addScaledVector(out, q)
    const count = Math.round(length / (j.plain ? 0.9 : 0.24)), wide = length / count
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) * wide, c = j.tone(paint, 0.17).lerp(bare, 0.12 + 0.24 * j.rng())
      const low = sill - 0.05 - 0.04 * j.rng(), middle = sill + 0.45 + 0.5 * j.rng()
      const worn = c.clone().lerp(bare, 0.62).multiplyScalar(0.82), eaves = c.clone().multiplyScalar(0.74)
      const inside = p(u, 1, -1), a = u - wide / 2, b = u + wide / 2
      j.face('wood', [p(a, low, 0.03), p(a, middle, 0.03), p(b, middle, 0.03), p(b, low, 0.03)], inside, [worn, c, c, worn], i * 0.7)
      j.face('wood', [p(a, middle, 0.03), p(a, h, 0.03), p(b, h, 0.03), p(b, middle, 0.03)], inside, [c, eaves, eaves, c], i * 0.7)
      if (!j.plain && i)
        j.piece('wood', p(a, low + 0.03, 0.045), p(a, h - 0.03, 0.045), run, out, [0.028, 0.016], c.clone().multiplyScalar(0.86), { hidden: 'b01' })
    }
    // Sill, wall plate and corner posts in tar.
    j.piece('wood', p(-0.04, sill + 0.03, 0.03), p(length + 0.04, sill + 0.03, 0.03), out, up, [0.055, 0.08], j.tone(palette.tar, 0.1))
    j.piece('wood', p(-0.1, h - 0.06, 0.04), p(length + 0.1, h - 0.06, 0.04), out, up, [0.05, 0.08], j.tone(palette.dark, 0.1))
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1]) j.board((x * L) / 2, (h + sill) / 2, (z * D) / 2, 0.2, h - sill + 0.1, 0.2, palette.dark)
}

function door(j: Joinery, { d }: House, stain: number) {
  const front = -d / 2, wide = 0.98, high = 1.98, floor = 0.14
  // Its own dark opening down through the footing, and two steps up to it.
  j.board(front - 0.07, floor + high / 2, 0, 0.12, high + 0.04, wide + 0.06, 0x2d1f19)
  for (let i = 0; i < 6; i++)
    j.board(front - 0.145, floor + high / 2, (i - 2.5) * (wide / 6), 0.04, high, wide / 6 - 0.008, stain)
  for (const y of [0.36, 1.62]) {
    j.board(front - 0.172, floor + y, 0.1, 0.018, 0.06, wide * 0.72, iron, 'plain', 0)
    for (const t of [-0.2, 0, 0.2, 0.38]) j.board(front - 0.186, floor + y, t, 0.014, 0.024, 0.024, 0x8f7a54, 'plain', 0)
  }
  j.ring(v(front - 0.19, floor + 1, -0.34), v(-1, 0, 0), up, v(0, 0, 1), 0.07, 0.02, new Color(0x5e5444), 'plain')
  portal(j, v(front - 0.06, floor, 0), v(-1, 0, 0), wide, high, 0.12, false)
  j.rock(front - 0.42, 0.02, 0, 0.6, 0.22, 1.5, 0x85827a)
}

/** A frame round a pane, with boarded shutters folded back on either side. */
function shutters(j: Joinery, x: number, y: number, z: number, gable: boolean, stain: number) {
  // From the house's frame to the carpenter's.
  const at = v(z, y, -x), out = gable ? v(-1, 0, 0) : v(0, 0, -Math.sign(x)), run = gable ? v(0, 0, 1) : v(1, 0, 0)
  const p = (u: number, h: number, q: number) => at.clone().addScaledVector(run, u).addScaledVector(up, h).addScaledVector(out, q)
  const bar = (u: number, h: number, w: number, t: number, q: number, deep: number, c: number) => {
    if (j.plain && Math.max(w, t) < 0.3) return
    const tone = j.tone(c, 0.1)
    if (w > t) j.piece('wood', p(u - w / 2, h, q), p(u + w / 2, h, q), out, up, [deep / 2, t / 2], tone, { rough: 0.003 })
    else j.piece('wood', p(u, h - t / 2, q), p(u, h + t / 2, q), run, out, [w / 2, deep / 2], tone, { rough: 0.003 })
  }
  for (const s of [-1, 1]) {
    bar(s * 0.29, 0, 0.07, 0.68, 0.02, 0.09, palette.pale)
    bar(0, s * 0.29, 0.7, 0.07, 0.03, s < 0 ? 0.17 : 0.11, palette.pale)
    for (const k of [0, 1]) bar(s * (0.4 + k * 0.115), 0, 0.108, 0.6, 0.015, 0.035, stain)
    for (const h of [-0.19, 0.19]) bar(s * 0.455, h, 0.23, 0.04, 0.042, 0.014, iron)
  }
  bar(0, 0, 0.034, 0.52, 0.025, 0.04, palette.dark)
  bar(0, 0, 0.52, 0.034, 0.027, 0.04, palette.dark)
}

/** Rope hung on a peg. */
function coil(j: Joinery, at: Vector3, side: number) {
  if (j.plain) return
  for (let k = 0; k < 4; k++) {
    const r = 0.2 - k * 0.022, q = 0.015 + k * 0.012, sides = 14
    for (let i = 0; i < sides; i++) {
      const p = (n: number) => {
        const a = (n / sides) * Math.PI * 2
        return v(at.x + Math.cos(a) * r * 0.78, at.y - 0.18 + Math.sin(a) * r, at.z + side * q)
      }
      j.log(p(i), p(i + 1), 0.014, j.tone(0xa58a5c, 0.1), { sides: 5, joints: 1, crook: 0, caps: false, groove: 0 })
    }
  }
  j.piece('wood', v(at.x, at.y, at.z - side * 0.05), v(at.x, at.y + 0.02, at.z + side * 0.12), v(1, 0, 0), up, [0.016, 0.016], j.tone(palette.dark))
}
