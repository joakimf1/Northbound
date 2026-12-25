// A log cottage in the Norse manner, built with joinery.ts: footing, crossed
// logs, boarded gables, a roof of shakes or living turf, a plank door with
// iron straps, and shutters folded back beside the windows.
import { Color, Vector3 } from 'three'
import { palette, type Joinery, type Roof } from './joinery.ts'

export interface Cottage {
  id: string
  x: number
  z: number
  w: number
  d: number
  h: number
  style: 'turf' | 'shingle'
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const iron = 0x2c2a27

/** Door width; the barn's opens for a cart. */
export const doorWidth = (id: string) => (id === 'upper-barn' ? 1.65 : 0.88)

const stains: Record<string, number> = {
  'netmakers-cottage': 0x3d5c58,
  'hearth-house': 0x7e3a27,
  'upper-farmhouse': 0x6b4a2c,
}

/** Builds one house and returns the spots on its roof where grass grows. */
export function cottage(j: Joinery, house: Cottage, floor: number, ground: (x: number, z: number) => number) {
  const { x, z, w, d, h, style } = house
  const front = z - d / 2
  const door = doorWidth(house.id)
  j.footing(x, z, w, d, floor + 0.03, ground)
  j.logWalls(x, z, w, d, floor, h)

  const rise = d * 0.31, eave = 0.44, gable = 0.46
  const roof: Roof = {
    x, z,
    y: floor + h + rise + 0.07,
    length: w + gable * 2,
    depth: d + eave * 2,
    drop: (rise * (d + eave * 2)) / d,
    sag: 0.035 + 0.004 * w,
  }
  for (const side of [-1, 1] as const) j.gable(x + (side * w) / 2, z, d, floor + h, rise + 0.02, side, style === 'turf' ? palette.grey : palette.warm)
  // Ridge, purlins and wall plates carry the roof out over the gables.
  const pitch = Math.atan2(rise, d / 2)
  for (const end of [-1, 1])
    for (const [q, r] of [[0, 0.1], [0.52, 0.085], [1, 0.115]] as const)
      for (const side of q ? [-1, 1] : [1]) {
        const y = floor + h + rise * (1 - q) + 0.02 - (q ? r / Math.cos(pitch) : r * 1.4)
        j.log(v(x + end * (w / 2 - 0.1), y, z + (side * q * d) / 2), v(x + end * (w / 2 + gable - 0.07), y, z + (side * q * d) / 2),
          r, j.tone(palette.dark), { sides: 12, joints: 1 })
      }
  const grass = style === 'turf' ? j.sod(roof) : undefined
  if (!grass) j.shakes(roof)
  j.bargeboards(roof, { cover: grass ? 0.24 : 0.12, wide: grass ? 0.27 : 0.2 })

  // The smoke hole, with a lid on posts, over a house with a hearth.
  if (w > 5.5) {
    const vx = x + w * 0.16, top = roof.y - (roof.sag ?? 0)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) j.board(vx + sx * 0.26, top + 0.18, z + sz * 0.2, 0.06, 0.46, 0.06, palette.dark)
    for (const sz of [-1, 1]) j.board(vx, top + 0.09, z + sz * 0.23, 0.62, 0.2, 0.04, palette.dark)
    for (const sx of [-1, 1]) j.board(vx + sx * 0.3, top + 0.09, z, 0.04, 0.2, 0.46, palette.dark)
    for (const side of [-1, 1] as const)
      for (let i = 0; i < 4; i++) {
        const X = v(1, 0, 0), up = v(0, 0.86, side * 0.5)
        const a = v(vx - 0.34 + i * 0.225, top + 0.53, z), b = v(vx - 0.34 + i * 0.225, top + 0.35, z + side * 0.37)
        j.piece('wood', a, b, X, up, [0.108, 0.016], j.tone(palette.shake), { rough: 0.006 })
      }
  }

  // The door: a dark opening, stained planks, straps, nails and a ring.
  const stain = stains[house.id] ?? (style === 'turf' ? 0x64503a : 0x5c4433)
  j.board(x, floor + 0.88, front - 0.1, door, 1.76, 0.09, 0x35241e)
  const boards = Math.ceil(door / 0.17)
  for (let i = 0; i < boards; i++)
    j.board(x - door / 2 + ((i + 0.5) * door) / boards, floor + 0.88, front - 0.155, door / boards - 0.007, 1.74, 0.038, stain)
  for (const y of [0.31, 1.43]) {
    j.board(x - door * 0.13, floor + y, front - 0.182, door * 0.72, 0.058, 0.02, iron, 'plain', 0)
    // The strap ends in a curl on either side.
    for (const s of [-1, 1])
      j.ring(v(x + door * 0.24, floor + y + s * 0.045, front - 0.194), v(0, 0, -1), v(0, 1, 0), v(1, 0, 0), 0.05, 0.018, new Color(iron), 'plain')
    for (const t of [-0.43, -0.25, -0.07, 0.11]) j.board(x + door * t, floor + y, front - 0.197, 0.022, 0.022, 0.014, 0x8f7a54, 'plain', 0)
  }
  j.ring(v(x + door * 0.36, floor + 0.88, front - 0.2), v(0, 0, -1), v(0, 1, 0), v(1, 0, 0), 0.066, 0.02, new Color(0x5e5444), 'plain')
  j.board(x + door * 0.36, floor + 0.95, front - 0.19, 0.045, 0.045, 0.05, iron, 'plain', 0)
  for (const side of [-1, 1]) {
    j.board(x + side * (door / 2 + 0.07), floor + 0.92, front - 0.15, 0.17, 1.95, 0.17, palette.pale)
    j.braid([v(x + side * (door / 2 + 0.07), floor + 0.12, front - 0.235), v(x + side * (door / 2 + 0.07), floor + 1.75, front - 0.235)],
      v(0, 0, -1), v(1, 0, 0), 0.042, 0.34, new Color(0xa88356), 0.009)
  }
  j.board(x, floor + 1.92, front - 0.16, door + 0.52, 0.2, 0.2, palette.pale)
  // A flat stone to step up on.
  const step = ground(x, front - 0.42)
  j.rock(x, (floor + step) / 2 - 0.05, front - 0.36, door + 0.4, Math.max(0.2, floor - step + 0.12), 0.56, 0x85827a)

  if (w > 3.5)
    for (const side of [-1, 1]) {
      const wx = x + side * w * 0.315, wy = floor + 1.34, face = front - 0.125
      j.board(wx, wy, face - 0.005, 0.44, 0.44, 0.03, 0x241a14, 'plain', 0)
      for (const s of [-1, 1]) {
        j.board(wx + s * 0.245, wy, face - 0.035, 0.06, 0.6, 0.09, palette.pale)
        j.board(wx, wy + s * 0.25, face - 0.04, 0.6, 0.065, s < 0 ? 0.17 : 0.1, palette.pale)
        // Shutters of two boards on straps, folded back.
        for (const k of [0, 1]) j.board(wx + s * (0.335 + k * 0.095), wy, face - 0.022, 0.09, 0.47, 0.03, stain)
        for (const y of [-0.15, 0.15]) j.board(wx + s * 0.38, wy + y, face - 0.044, 0.2, 0.034, 0.014, iron, 'plain', 0)
      }
      j.board(wx, wy, face - 0.03, 0.026, 0.44, 0.03, palette.dark)
      j.board(wx, wy, face - 0.032, 0.44, 0.026, 0.03, palette.dark)
    }
  return grass ?? []
}

/** Split firewood stacked against a wall, ends outward; `yaw` 0 faces -z. */
export function woodpile(j: Joinery, x: number, y: number, z: number, length: number, rows: number, yaw: number) {
  const out = v(-Math.sin(yaw), 0, -Math.cos(yaw)), side = v(Math.cos(yaw), 0, -Math.sin(yaw))
  const at = (u: number, h: number, q: number) => v(x, y + h, z).addScaledVector(side, u).addScaledVector(out, q)
  for (const s of [-1, 1]) j.log(at((s * length) / 2, -0.1, 0.16), at((s * length) / 2, rows * 0.115 + 0.12, 0.16), 0.045, j.tone(palette.dark), { sides: 6, joints: 1 })
  for (let k = 0; k < rows; k++) {
    let u = -length / 2 + 0.11 + (k % 2) * 0.05
    while (u < length / 2 - 0.08) {
      const r = 0.045 + 0.022 * j.rng(), deep = 0.3 + 0.07 * j.rng()
      j.log(at(u, 0.05 + k * 0.108, 0), at(u, 0.05 + k * 0.108, deep), r, j.tone(j.rng() < 0.3 ? 0x8d6d49 : 0x6a5340), { sides: j.rng() < 0.5 ? 4 : 6, joints: 1, groove: 0.2 })
      u += r * 2.05
    }
  }
}
