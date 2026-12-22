import type { BufferGeometry, Material } from 'three'
import { creek } from './cove.ts'

// Which ground needs which shader. Bare rock and the washed stones of the
// stream take far more work than grass, and a graphics card may well do that
// work for every pixel, wanted or not. So each triangle is drawn with the
// shader it needs: the shared borders look the same in both.

/** Grass and earth; steep ground, which is rock; and the stream's banks. */
export const soils = ['plain', 'crag', 'stream'] as const
export type Soil = (typeof soils)[number]

/** Ground flatter than this (the way up's y) shows no rock (seasons.ts). */
export const cragFrom = 0.86
/** The washed stones end this far from the middle of the stream. */
export const bankReach = 3.5

/** The one material for each kind of ground, in the order of `soils`. */
export const soilSet = <M extends Material>(make: (kind: Soil) => M) => soils.map(make)

type Position = { getX(i: number): number; getY(i: number): number; getZ(i: number): number }
export function soilOf(p: Position, a: number, b: number, c: number): Soil {
  const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a)
  const ux = p.getX(b) - ax, uy = p.getY(b) - ay, uz = p.getZ(b) - az,
    vx = p.getX(c) - ax, vy = p.getY(c) - ay, vz = p.getZ(c) - az
  const lowest = Math.min(az, az + uz, az + vz), highest = Math.max(az, az + uz, az + vz)
  if (highest > 0 && lowest < 361) {
    // Its nearest corner, less than its own size from its nearest point.
    const side = Math.max(Math.hypot(ux, uz), Math.hypot(vx, vz), Math.hypot(ux - vx, uz - vz))
    const off = Math.min(...[a, b, c].map((i) => Math.abs(p.getX(i) - creek(p.getZ(i)))))
    if (off < bankReach + side * 0.75) return 'stream'
  }
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  return Math.abs(ny) < cragFrom * Math.hypot(nx, ny, nz) ? 'crag' : 'plain'
}

/**
 * Sorts triangles by the shader they need and gives each sort a group.
 * `cell` corners stay together, 6 for a whole square of ground; a square
 * takes the most demanding of the shaders its triangles need.
 */
export function sortSoil(
  geometry: BufferGeometry,
  index: ArrayLike<number>,
  into: { [i: number]: number },
  start = 0,
  cell = 3,
) {
  const p = geometry.getAttribute('position')
  const sorted: number[][] = soils.map(() => [])
  for (let i = 0; i < index.length; i += cell) {
    let kind = 0
    for (let k = i; k < i + cell; k += 3)
      kind = Math.max(kind, soils.indexOf(soilOf(p, index[k]!, index[k + 1]!, index[k + 2]!)))
    for (let k = i; k < i + cell; k++) sorted[kind]!.push(index[k]!)
  }
  let at = start
  sorted.forEach((corners, kind) => {
    if (!corners.length) return
    geometry.addGroup(at, corners.length, kind)
    for (const corner of corners) into[at++] = corner
  })
}
