// Pictures for tools/hair.ts: a piece of a head laid out flat, and what is
// painted there.
import { Vector3 } from 'three'
import type { Cloth } from './garment-fit.ts'
import type { Picture } from './garment-mesh.ts'

/** A square picture of numbers, `deep` to a texel. */
export class Sheet {
  readonly size: number
  readonly deep: number
  readonly data: Float32Array
  constructor(size: number, deep: number) {
    this.size = size
    this.deep = deep
    this.data = new Float32Array(size * size * deep)
  }
  /** Between the four texels round (u, v). */
  read(u: number, v: number, k: number) {
    const n = this.size, x = Math.min(n - 1.001, Math.max(0, u * n - 0.5)), y = Math.min(n - 1.001, Math.max(0, v * n - 0.5)), i = Math.floor(x), j = Math.floor(y)
    const at = (a: number, b: number) => this.data[(b * n + a) * this.deep + k]!, s = x - i, t = y - j
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
  }
}

/** The colour at (u, v) between texels, 0 to 255. */
export function texel({ data, width, height, channels }: Picture, u: number, v: number): [number, number, number] {
  const x = Math.min(width - 1.001, Math.max(0, u * width - 0.5)), y = Math.min(height - 1.001, Math.max(0, v * height - 0.5)), i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j
  const at = (a: number, b: number, k: number) => data[(b * width + a) * channels + k]!
  return [0, 1, 2].map((k) => (at(i, j, k) * (1 - s) + at(i + 1, j, k) * s) * (1 - t) + (at(i, j + 1, k) * (1 - s) + at(i + 1, j + 1, k) * s) * t) as [number, number, number]
}

/**
 * Flat, as seen from inside `centre`: `pole` is in the middle, and `reach`
 * radians from it at the rim. Nothing folds over, and nothing has a seam.
 */
export function disc(centre: Vector3, pole: Vector3, reach: number) {
  const z = pole.clone().normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x)
  return (p: Vector3): [number, number] => {
    const d = p.clone().sub(centre).normalize(), angle = Math.acos(Math.min(1, Math.max(-1, d.dot(z)))), round = Math.atan2(d.dot(y), d.dot(x)), far = (angle / reach) * 0.5
    return [0.5 + far * Math.cos(round), 0.5 - far * Math.sin(round)]
  }
}

/** For every texel a triangle covers: which, and its shares of the corners. */
export function texels({ uv, index }: Pick<Cloth, 'uv' | 'index'>, size: number, each: (texel: number, triangle: number, shares: readonly [number, number, number]) => void, rim = 0.5) {
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => uv[index[t + k]!]!.map((v) => v * size - 0.5)) as [number[], number[], number[]]
    const area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!)
    if (Math.abs(area) < 1e-9) continue
    const low = (k: 0 | 1) => Math.max(0, Math.floor(Math.min(a[k]!, b[k]!, c[k]!) - rim)), high = (k: 0 | 1) => Math.min(size - 1, Math.ceil(Math.max(a[k]!, b[k]!, c[k]!) + rim))
    // Half a texel more on every side, so that no line stays empty between two.
    const wide = [Math.hypot(b[0]! - c[0]!, b[1]! - c[1]!), Math.hypot(c[0]! - a[0]!, c[1]! - a[1]!), Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)].map((side) => (-rim * side) / Math.abs(area))
    for (let y = low(1); y <= high(1); y++) for (let x = low(0); x <= high(0); x++) {
      const p = ((b[0]! - x) * (c[1]! - y) - (b[1]! - y) * (c[0]! - x)) / area, q = ((c[0]! - x) * (a[1]! - y) - (c[1]! - y) * (a[0]! - x)) / area, r = 1 - p - q
      if (p >= wide[0]! && q >= wide[1]! && r >= wide[2]!) each(y * size + x, t, [p, q, r])
    }
  }
}

/** Fills what `known` says nothing of from what is round it, near and far. */
export function spread(sheet: Sheet, known: Float32Array): Sheet {
  const { size, deep } = sheet, out = new Sheet(size, deep)
  if (size === 1) { out.data.set(sheet.data); return out }
  const half = size >> 1, small = new Sheet(half, deep), sure = new Float32Array(half * half)
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    let all = 0
    const sum = new Float32Array(deep)
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const from = (2 * y + j) * size + 2 * x + i, w = known[from]!
      all += w
      for (let k = 0; k < deep; k++) sum[k]! += sheet.data[from * deep + k]! * w
    }
    for (let k = 0; k < deep; k++) small.data[(y * half + x) * deep + k] = all ? sum[k]! / all : 0
    sure[y * half + x] = Math.min(1, all)
  }
  const wide = spread(small, sure)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < deep; k++) {
    const i = y * size + x, w = known[i]!
    out.data[i * deep + k] = sheet.data[i * deep + k]! * w + (w < 1 ? wide.read((x + 0.5) / size, (y + 0.5) / size, k) * (1 - w) : 0)
  }
  return out
}

/** Evened out over `radius` texels, by the texels that count. */
export function blur(sheet: Sheet, counts: Float32Array, radius: number): Sheet {
  const { size, deep } = sheet, wide = deep + 1
  let from = new Float32Array(size * size * wide), to = new Float32Array(from.length)
  for (let i = 0; i < size * size; i++) {
    for (let k = 0; k < deep; k++) from[i * wide + k] = sheet.data[i * deep + k]! * counts[i]!
    from[i * wide + deep] = counts[i]!
  }
  // Three boxes make a bell.
  const r = Math.max(1, Math.round(radius * 0.58))
  for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, size], [size, 1]] as const) {
    for (let n = 0; n < size; n++) for (let k = 0; k < wide; k++) {
      let sum = 0
      const at = (i: number) => (n * line + i * step) * wide + k
      for (let i = 0; i < Math.min(r, size); i++) sum += from[at(i)]!
      for (let i = 0; i < size; i++) {
        if (i + r < size) sum += from[at(i + r)]!
        if (i - r - 1 >= 0) sum -= from[at(i - r - 1)]!
        to[at(i)] = sum
      }
    }
    ;[from, to] = [to, from]
  }
  const out = new Sheet(size, deep)
  for (let i = 0; i < size * size; i++) for (let k = 0; k < deep; k++) out.data[i * deep + k] = from[i * wide + deep]! > 1e-6 ? from[i * wide + k]! / from[i * wide + deep]! : 0
  return out
}

/** The same numbers every time. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Short hairs, each with a share of all there are: a texel shows hair where
 * the growth is above its number. `way` is how they lie, in texels.
 */
export function stubble(size: number, on: Uint8Array, way: (texel: number) => readonly [number, number], long: number): Float32Array {
  const out = new Float32Array(size * size).fill(1), next = dice(7), count = Math.round((size * size * 3.2) / long)
  for (let n = 0; n < count; n++) {
    const x = next() * size, y = next() * size, i = Math.floor(y) * size + Math.floor(x)
    const rank = (n + next()) / count
    if (!on[i]) continue
    const [dx, dy] = way(i), bend = (next() - 0.5) * 0.7, c = Math.cos(bend), s = Math.sin(bend), length = long * (0.6 + 0.8 * next())
    for (let d = 0; d < length; d += 0.5) {
      const u = Math.floor(x + (dx * c - dy * s) * d), v = Math.floor(y + (dx * s + dy * c) * d)
      if (u >= 0 && v >= 0 && u < size && v < size) out[v * size + u] = Math.min(out[v * size + u]!, rank)
    }
  }
  return out
}
