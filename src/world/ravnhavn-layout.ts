import { holdingLane } from './homestead-layout.ts'
// Stable building parcels for the first inhabited stretch above the harbour.
export const dwellings = [
  {
    id: 'netmakers-cottage',
    x: 4.4,
    z: 31,
    w: 3.2,
    d: 3.4,
    h: 2.15,
    grade: 3.16,
    style: 'shingle',
  },
  {
    id: 'wood-edge-cottage',
    x: -5.6,
    z: 28,
    w: 3.8,
    d: 3.4,
    h: 2.25,
    grade: 2.89,
    style: 'turf',
  },
  {
    id: 'hearth-house',
    x: -13.2,
    z: 33,
    w: 6.8,
    d: 4.6,
    h: 2.7,
    grade: 3.04,
    style: 'shingle',
  },
  {
    id: 'lower-farmhouse',
    x: -10.4,
    z: 46,
    w: 5.8,
    d: 4.6,
    h: 2.45,
    grade: 4.84,
    style: 'turf',
  },
  {
    id: 'upper-farmhouse',
    x: -18,
    z: 57,
    w: 8,
    d: 5.2,
    h: 2.8,
    grade: 8.9,
    style: 'shingle',
  },
  {
    id: 'upper-barn',
    x: -20,
    z: 49,
    w: 4.8,
    d: 3.6,
    h: 2.6,
    grade: 6.4,
    style: 'turf',
  },
] as const

export const fields = [
  { x: -6.3, z: 48.8, w: 2.6, d: 6.2 },
  { x: -12, z: 56.4, w: 4.8, d: 8.6 },
] as const

export const lanes = [
  holdingLane,
  [
    [0, 13],
    [-2.8, 16.4],
    [-7, 17.1],
    [-10.3, 18.2],
    [-10.3, 20.55],
    [-12.15, 20.55],
  ],
  [
    [0, 23],
    [-1.3, 28],
    [-4.7, 34.5],
    [-7.4, 39.8],
    [-10.2, 42.45],
  ],
  [
    [-7.4, 39.8],
    [-13.9, 42.2],
    [-15.1, 49],
    [-15.6, 52.7],
    [-18, 53.2],
  ],
  [
    [0, 26],
    [4.4, 28.2],
  ],
] as const
export function laneDistance(x: number, z: number) {
  if (x < -22 || x > 8 || z < 9 || z > 69) return Infinity
  let distance = Infinity
  for (const lane of lanes)
    for (let i = 1; i < lane.length; i++) {
      const [ax, az] = lane[i - 1]!
      const [bx, bz] = lane[i]!
      const dx = bx - ax,
        dz = bz - az
      const t = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
      )
      distance = Math.min(
        distance,
        Math.hypot(x - ax - t * dx, z - az - t * dz),
      )
    }
  return distance
}

export const forge = {
  id: 'ravnhavn:site/forge',
  x: -14.2,
  z: 19.5,
  w: 4.5,
  d: 4.3,
  h: 3.3,
}
export const forgeFixtures = [
  { x: -2.08, z: 0, w: 0.2, d: 4.02, h: 3.1 },
  { x: -0.58, z: -1.89, w: 3.07, d: 0.18, h: 2.5 },
  { x: -0.58, z: 1.89, w: 3.07, d: 0.18, h: 2.5 },
  ...[-1.87, 1.87].map((z) => ({ x: 2, z, w: 0.28, d: 0.28, h: 3 })),
  { x: -0.65, z: 0.48, w: 1.15, d: 1.9, h: 4.65 },
  { x: 0.06, z: 0.48, w: 0.92, d: 1.58, h: 1.1 },
  { x: 1.92, z: 0, w: 0.55, d: 0.94, h: 1.08 },
  { x: 1, z: -1.22, w: 0.64, d: 0.64, h: 0.75 },
] as const

export function forgeApproach(x: number, z: number) {
  return Math.hypot(x - (forge.x + 1.6), z - (forge.z + 1.06))
}
