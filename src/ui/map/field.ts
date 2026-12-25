// Heights under a map sheet and the lines drawn from them: contours, the
// shoreline, the distance to shore and the summits. The samples lie on whole
// multiples of the cell, so they stay put in the world while the sheet moves
// and a neighbouring sheet can take over the ones it shares. Nothing here
// draws, so it can be tested without a page.

export type Height = (x: number, z: number) => number

export interface Grid {
  /** Metres between samples. Sample (i, j) is at ((i0 + i) · cell, (j0 + j) · cell). */
  cell: number
  i0: number
  j0: number
  cols: number
  rows: number
  y: Float32Array
}

export interface Area {
  x0: number
  z0: number
  x1: number
  z1: number
}

/** The grid that covers an area, with one sample to spare on every side. */
export function plan(area: Area, cell: number): Grid {
  const i0 = Math.floor(area.x0 / cell) - 1, j0 = Math.floor(area.z0 / cell) - 1
  const cols = Math.ceil(area.x1 / cell) + 2 - i0, rows = Math.ceil(area.z1 / cell) + 2 - j0
  return { cell, i0, j0, cols, rows, y: new Float32Array(cols * rows) }
}

/** Fills a grid row by row, so the caller can stop between rows. Samples that
 * `known` has at the same spots are copied. */
export function* survey(height: Height, grid: Grid, known?: Grid): Generator<void, Grid> {
  const { cell, i0, j0, cols, rows, y } = grid
  const same = known?.cell === cell ? known : undefined
  for (let j = 0; j < rows; j++) {
    const row = j * cols, z = (j0 + j) * cell
    const kj = same ? j0 + j - same.j0 : -1
    const shared = same && kj >= 0 && kj < same.rows
    let fresh = 0
    for (let i = 0; i < cols; i++) {
      const ki = shared ? i0 + i - same.i0 : -1
      if (shared && ki >= 0 && ki < same.cols) y[row + i] = same.y[kj * same.cols + ki]!
      else {
        y[row + i] = height((i0 + i) * cell, z)
        fresh++
      }
    }
    if (fresh) yield
  }
  return grid
}

/** Runs a generator to its end at once. */
export function finish<T>(work: Generator<void, T>): T {
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
  }
}

/** The value of a grid between its samples; the edge is held beyond it. */
export function between({ cell, i0, j0, cols, rows, y }: Grid, x: number, z: number) {
  const u = Math.max(0, Math.min(cols - 1.001, x / cell - i0)), v = Math.max(0, Math.min(rows - 1.001, z / cell - j0))
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * cols + i
  return (y[k]! * (1 - a) + y[k + 1]! * a) * (1 - b) + (y[k + cols]! * (1 - a) + y[k + cols + 1]! * a) * b
}

export interface Line {
  /** x, z, x, z … in metres. */
  points: Float32Array
  closed: boolean
}

/**
 * The lines where the grid passes `level`, joined end to end, with the higher
 * ground on the right of the way they run (seen with −z up).
 */
export function trace({ cell, i0, j0, cols, rows, y }: Grid, level: number): Line[] {
  // Every crossed edge starts one step and ends one: `next` leads from edge
  // to edge. Edges are numbered 2k along x and 2k + 1 along z from sample k.
  const next = new Map<number, number>()
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0, k = j * cols; i + 1 < cols; i++, k++) {
      const a = y[k]! >= level, b = y[k + 1]! >= level, c = y[k + cols + 1]! >= level, d = y[k + cols]! >= level
      if (a === b && b === c && c === d) continue
      const north = 2 * k, west = north + 1, east = west + 2, south = 2 * (k + cols)
      const corners = +a | (+b << 1) | (+c << 2) | (+d << 3)
      switch (corners) {
        case 1: next.set(north, west); break
        case 2: next.set(east, north); break
        case 3: next.set(east, west); break
        case 4: next.set(south, east); break
        case 6: next.set(south, north); break
        case 7: next.set(south, west); break
        case 8: next.set(west, south); break
        case 9: next.set(north, south); break
        case 11: next.set(east, south); break
        case 12: next.set(west, east); break
        case 13: next.set(north, east); break
        case 14: next.set(west, north); break
        default: {
          // A saddle: the middle tells which corners belong together.
          const high = (y[k]! + y[k + 1]! + y[k + cols]! + y[k + cols + 1]!) / 4 >= level
          if (corners === 5) {
            next.set(north, high ? east : west)
            next.set(south, high ? west : east)
          } else {
            next.set(east, high ? south : north)
            next.set(west, high ? north : south)
          }
        }
      }
    }
  const at = (edge: number, out: number[]) => {
    const k = edge >> 1, i = k % cols, j = (k - i) / cols, down = edge & 1
    const p = y[k]!, q = y[k + (down ? cols : 1)]!
    const t = Math.max(0.001, Math.min(0.999, (level - p) / (q - p)))
    out.push((i0 + i + (down ? 0 : t)) * cell, (j0 + j + (down ? t : 0)) * cell)
  }
  const lines: Line[] = []
  const walk = (from: number, closed: boolean) => {
    const points: number[] = []
    let edge: number | undefined = from
    while (edge !== undefined) {
      at(edge, points)
      const to = next.get(edge)
      next.delete(edge)
      edge = to
      if (edge === from) break
    }
    if (points.length > 4) lines.push({ points: new Float32Array(points), closed })
  }
  const ends = new Set(next.values())
  for (const edge of [...next.keys()]) if (!ends.has(edge)) walk(edge, false)
  for (const edge of [...next.keys()]) if (next.has(edge)) walk(edge, true)
  return lines
}

/** Metres to the nearest sample at or above `level`; 0 on that ground. */
export function distanceFrom(grid: Grid, level: number): Grid {
  const { cell, cols, rows, y } = grid, far = 1e12
  const out = new Float32Array(cols * rows)
  for (let k = 0; k < out.length; k++) out[k] = y[k]! >= level ? 0 : far
  // The exact transform of Felzenszwalb and Huttenlocher, along x and then z.
  const most = Math.max(cols, rows)
  const f = new Float64Array(most), hull = new Int32Array(most), from = new Float64Array(most + 1)
  const pass = (start: number, step: number, count: number) => {
    let any = false
    for (let q = 0; q < count; q++) if ((f[q] = out[start + q * step]!) < far) any = true
    if (!any) return
    let k = 0
    hull[0] = 0
    from[0] = -Infinity
    from[1] = Infinity
    for (let q = 1; q < count; q++) {
      let s: number
      do {
        const v = hull[k]!
        s = (f[q]! + q * q - f[v]! - v * v) / (2 * (q - v))
      } while (s <= from[k]! && --k > -1)
      hull[++k] = q
      from[k] = s
      from[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < count; q++) {
      while (from[k + 1]! < q) k++
      const v = hull[k]!
      out[start + q * step] = (q - v) ** 2 + f[v]!
    }
  }
  for (let j = 0; j < rows; j++) pass(j * cols, 1, cols)
  for (let i = 0; i < cols; i++) pass(i, cols, rows)
  for (let k = 0; k < out.length; k++) out[k] = Math.sqrt(out[k]!) * cell
  return { ...grid, y: out }
}

/** A grid with its small bumps evened out, `times` over. */
export function soften(grid: Grid, times = 1): Grid {
  const { cols, rows } = grid
  let y = grid.y
  for (let n = 0; n < times; n++) {
    const wide = new Float32Array(y.length), out = new Float32Array(y.length)
    for (let j = 0; j < rows; j++)
      for (let i = 0, k = j * cols; i < cols; i++, k++)
        wide[k] = (y[i ? k - 1 : k]! + 2 * y[k]! + y[i + 1 < cols ? k + 1 : k]!) / 4
    for (let j = 0; j < rows; j++)
      for (let i = 0, k = j * cols; i < cols; i++, k++)
        out[k] = (wide[j ? k - cols : k]! + 2 * wide[k]! + wide[j + 1 < rows ? k + cols : k]!) / 4
    y = out
  }
  return { ...grid, y }
}

export interface Summit {
  x: number
  z: number
  y: number
}

/** Tops with nothing higher within `reach` metres, the highest first. */
export function summits({ cell, i0, j0, cols, rows, y }: Grid, reach: number, least = 0): Summit[] {
  const r = Math.max(1, Math.round(reach / cell)), found: Summit[] = []
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1, k = j * cols + 1; i < cols - 1; i++, k++) {
      const h = y[k]!
      if (h < least || h <= y[k - 1]! || h < y[k + 1]! || h <= y[k - cols]! || h < y[k + cols]!) continue
      found.push({ x: (i0 + i) * cell, z: (j0 + j) * cell, y: h })
    }
  found.sort((a, b) => b.y - a.y)
  const kept: Summit[] = []
  for (const top of found) if (!kept.some((other) => Math.hypot(top.x - other.x, top.z - other.z) < r * cell)) kept.push(top)
  return kept
}

const steps = [0.5, 1, 2, 5, 10, 20, 50, 100] as const
/** Metres between contours that stay apart on the paper: the first step that
 * leaves about `gap` pixels between them on a slope of `steep`. */
export const contourStep = (pixelsPerMetre: number, steep = 0.6, gap = 7) =>
  steps.find((step) => (step / steep) * pixelsPerMetre >= gap) ?? 100

/** Every fifth contour is heavier and carries its height. */
export const heavy = (level: number, step: number) => Math.round(level / step) % 5 === 0
