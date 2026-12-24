// The ground of Westreach, measured once on a square grid when the ship
// makes land. The picture, the physics and everything that stands on it read
// this same grid, so feet meet exactly what is seen.
import { bounds, height } from './land.ts'

/** Metres between the points, and how far the land is measured beyond the
 * part one can walk. */
export const cell = 1.5
export const area = { x0: bounds.x0 - 77, z0: bounds.z0 - 84, cols: 673, rows: 577 }

export interface Ground {
  y: Float32Array
  /** The height of the drawn and solid surface at any spot. */
  at(x: number, z: number): number
  /** How level it is there: 1 flat, 0 upright. */
  up(x: number, z: number): number
}

/** Measures it, a few rows at a time. */
export function* measure(): Generator<void, Ground> {
  const { cols, rows, x0, z0 } = area, y = new Float32Array(cols * rows)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) y[j * cols + i] = height(x0 + i * cell, z0 + j * cell)
    if (j % 6 === 5) yield
  }
  return ground(y)
}

export function ground(y: Float32Array): Ground {
  const { cols, rows, x0, z0 } = area
  const at = (x: number, z: number) => {
    const u = Math.max(0, Math.min(cols - 1.001, (x - x0) / cell)), v = Math.max(0, Math.min(rows - 1.001, (z - z0) / cell))
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * cols + i
    // Each square is two triangles, split from its south-west to its north-east corner.
    return s + t <= 1
      ? y[k]! * (1 - s - t) + y[k + 1]! * s + y[k + cols]! * t
      : y[k + cols + 1]! * (s + t - 1) + y[k + cols]! * (1 - s) + y[k + 1]! * (1 - t)
  }
  return {
    y,
    at,
    up: (x, z) => 1 / Math.hypot(1, (at(x + cell, z) - at(x - cell, z)) / (2 * cell), (at(x, z + cell) - at(x, z - cell)) / (2 * cell)),
  }
}
