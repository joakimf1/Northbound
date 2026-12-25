import {coffers,pillars} from './trials.ts'
// Measured in the same coordinates as the outdoor world. A metre of rock
// above the highest vault is enough to keep the two walkable layers apart.
export type Place = { x: number; z: number }
export type Point = Place & { y: number }
export type Ground = (x: number, z: number) => number
export const yards = [
  { name: 'Ash Fold', x: 78, z: 31, grade: 22.23, w: 8, d: 5 },
  { name: 'Riven Farm', x: 105, z: 22, grade: 16.85, w: 7, d: 4.5 },
]
export const doors = [
  { id: 'fox', name: 'Fox Howe', x: 70, z: 21, grade: 20, mouth: { x: 70, z: 16.9 }, foot: { x: 81, z: 31.6 } },
  {
    id: 'whale',
    name: 'Whale Howe',
    x: 112,
    z: 41,
    grade: 15.65,
    mouth: { x: 112, z: 36.9 },
    foot: { x: 111, z: 31.6 },
  },
]
export const shrines = [
  { x: 87, z: 23, grade: 22.58, name: 'The split stone' },
  { x: 99, z: 43, grade: 16.9, name: 'The antler stone' },
]
export const den = { x: 99, z: 51 }
export const grove = { x: 92, z: 24, grade: 21.63 }
const pads = [...shrines, grove]
export const guard = { x: 81, z: 43 }
export const hoard = { x: 111, z: 56 }
export const distance = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z)
export const clearings = [
  ...yards.map((y) => ({ ...y, w: y.w + 3, d: y.d + 9 })),
  ...doors.map((d) => ({ ...d, w: 12, d: 14 })),
  ...shrines.map((s) => ({ ...s, z: s.z - 1, w: 6, d: 9 })),
  { ...grove, z: 21, w: 7, d: 11 },
]
const ease = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}
export function shelf(x: number, z: number, h: number) {
  if (x < 59 || x > 123 || z < 10 || z > 52) return h
  // Give the offerings and the witness a level patch on the steep bank.
  for (const pad of pads) {
    const r = Math.hypot(x - pad.x, z - pad.z)
    if (r < 3.5) h += (pad.grade - h) * (1 - ease((r - 1.1) / 2.4))
  }
  for (const yard of yards) {
    const edge = Math.max(Math.abs(x - yard.x) - yard.w / 2, Math.abs(z - yard.z) - yard.d / 2)
    h += (yard.grade - h) * (1 - ease(edge / 3.5))
  }
  for (const door of doors) {
    const r = Math.hypot(x - door.x, z - door.z)
    if (r < 10) h += (door.grade + 3.05 * (1 - ease(r / 5.8)) - h) * (1 - ease((r - 4.8) / 5.2))
  }
  return h
}

// Each space is one six-metre bay. Air shares edges, with two ways round
// the lake, a flooded arm to the south and dry shelves at both ladders.
const plan = ['.  ...', '......', '. ....', '.. ...', '......']
export const span = 6
export const floor = 4
export const waterline = floor - 0.09
export const bays: Place[] = []
export const walls: (Place & { nx: number; nz: number })[] = []
for (const [j, row] of plan.entries())
  for (let i = 0; i < row.length; i++) {
    if (row[i] !== '.') continue
    const x = 81 + i * span,
      z = 33 + j * span
    bays.push({ x, z })
    for (const [nx, nz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      if (plan[j + nz]?.[i + nx] !== '.') walls.push({ x: x + nx * 3, z: z + nz * 3, nx, nz })
  }
export const below = (p: Point) => p.x >= 77 && p.x <= 115 && p.z >= 29 && p.z <= 61 && p.y < 11
export function bed(x: number, z: number) {
  const basin = Math.hypot((x - 95) / 8, (z - 40) / 6)
  const arm = Math.hypot((x - 104) / 4.3, (z - 51) / 6.2)
  return floor - 0.73 * (1 - ease(Math.min(basin, arm))) + 0.035 * Math.sin(x * 1.7) * Math.sin(z * 0.9)
}

// Identical triangle mesh for the visible riverbed and the feet.
export function riverbed() {
  const vertices: number[] = [],
    indices: number[] = []
  // Adjacent bays need shared indices for Rapier to remove internal edges.
  const corners = new Map<number, number>()
  function corner(x: number, z: number) {
    const key = x * 1000 + z * 2
    let index = corners.get(key)
    if (index === undefined) {
      index = vertices.length / 3
      vertices.push(x, bed(x, z), z)
      corners.set(key, index)
    }
    return index
  }
  for (const bay of bays) {
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 12; i++) {
        const x = bay.x - 3 + i * 0.5,
          z = bay.z - 3 + j * 0.5
        const a = corner(x, z),
          b = corner(x + 0.5, z),
          c = corner(x, z + 0.5),
          d = corner(x + 0.5, z + 0.5)
        indices.push(a, c, b, b, c, d)
      }
  }
  return { points: new Float32Array(vertices), triangles: new Uint32Array(indices) }
}

export function boundaries(height: Ground) {
  const boxes: (Point & { w: number; d: number; h: number })[] = []
  function box(x: number, y: number, z: number, w: number, h: number, d: number) {
    boxes.push({ x, y, z, w, h, d })
  }
  for (const { x, z, nx, nz } of walls) box(x - nx * 0.32, 6.5, z - nz * 0.32, nx ? 0.8 : 6.15, 8, nz ? 0.8 : 6.15)
  for(const {x,z} of pillars)box(x,bed(x,z)+.63,z,.82,1.42,.6)
  for(const {x,z} of coffers)box(x,bed(x,z)+.37,z,1.45,.85,.84)
  box(96, 10, 45, 37, 1, 31)
  for (const { x, z, w, d, grade } of yards) {
    box(x, grade + 0.51, z + d / 2, w + 0.2, 1.4, 0.31)
    for (const side of [-1, 1]) {
      box(x + (side * w) / 2, grade + 0.56, z, 0.34, 1.5, d)
      box(x + side * (w / 4 + 0.48), grade + 0.52, z - d / 2, w / 2 - 0.96, 1.4, 0.32)
    }
    box(x + w * 0.29, grade + 0.84, z + 0.8, 1.1, 1.85, 1)
  }
  for (const { x, z } of shrines) {
    box(x, height(x, z) + 1.12, z, 1.24, 2.7, 0.77)
    box(x, height(x, z - 0.88) + 0.23, z - 0.88, 1.5, 0.72, 1)
  }
  for (const {
    mouth: { x, z },
  } of doors)
    box(x, height(x, z) + 0.62, z, 1.9, 1.85, 0.77)
  return boxes
}
