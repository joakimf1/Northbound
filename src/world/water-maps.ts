import * as T from 'three'
import { random } from './cove.ts'

/** Tile size in texels. The map repeats seamlessly. */
export const waterTexels = 256

/**
 * Running-water detail in one tiling texture:
 * r, g  slope of small crossing ripples (0.5 is flat)
 * b     foam lace: bright threads around dark bubbles
 * a     soft streaks and clumps
 */
export function waterPixels(size = waterTexels) {
  const rng = random(4177),
    tau = Math.PI * 2
  const pixels = new Uint8Array(size * size * 4)

  // Ripples: many short waves in all directions, whole periods per tile.
  const sx = new Float32Array(size * size),
    sy = new Float32Array(size * size)
  for (let k = 0; k < 34; k++) {
    const angle = rng() * tau,
      waves = 3 + 17 * rng() ** 1.4
    const a = Math.round(Math.cos(angle) * waves),
      b = Math.round(Math.sin(angle) * waves)
    const frequency = Math.hypot(a, b)
    if (!frequency) continue
    const phase = rng() * tau,
      steep = 1 / Math.sqrt(frequency)
    // Rows and columns are separable: cos(u + v) from two short tables.
    const cu = [], su = [], cv = [], sv = []
    for (let i = 0; i < size; i++) {
      cu.push(Math.cos((tau * a * i) / size + phase))
      su.push(Math.sin((tau * a * i) / size + phase))
      cv.push(Math.cos((tau * b * i) / size))
      sv.push(Math.sin((tau * b * i) / size))
    }
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const wave = (cu[x]! * cv[y]! - su[x]! * sv[y]!) * steep
        // A sharper crest than a plain sine.
        const slope = wave * (1 + 0.6 * wave)
        sx[y * size + x]! += (slope * a) / frequency
        sy[y * size + x]! += (slope * b) / frequency
      }
  }
  // Foam: the threads between cells of two sizes.
  const cells = (count: number) =>
    Array.from({ length: count * count }, () => [rng(), rng()] as const)
  const layers = [cells(9), cells(23)] as const
  const thread = (x: number, y: number, points: (typeof layers)[number]) => {
    const count = Math.sqrt(points.length)
    const u = x * count,
      v = y * count
    let first = 9,
      second = 9
    for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++)
      for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
        const p = points[((j + count) % count) * count + ((i + count) % count)]!
        const d = Math.hypot(i + p[0] - u, j + p[1] - v)
        if (d < first) [first, second] = [d, first]
        else if (d < second) second = d
      }
    return 1 - Math.min(1, (second - first) / 0.42)
  }
  // Streaks: smooth value noise in four octaves.
  const octaves = [4, 8, 16, 32].map((n) => ({
    n,
    v: Float32Array.from({ length: n * n }, () => rng()),
  }))
  const soft = (x: number, y: number) => {
    let sum = 0,
      weight = 0.5
    for (const { n, v } of octaves) {
      const a = Math.floor(x * n),
        b = Math.floor(y * n)
      const f = x * n - a,
        g = y * n - b
      const fx = f * f * (3 - 2 * f),
        fy = g * g * (3 - 2 * g)
      const at = (i: number, j: number) => v[(i % n) + (j % n) * n]!
      sum +=
        weight *
        ((at(a, b) * (1 - fx) + at(a + 1, b) * fx) * (1 - fy) +
          (at(a, b + 1) * (1 - fx) + at(a + 1, b + 1) * fx) * fy)
      weight /= 2
    }
    return sum / 0.9375
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        u = x / size,
        v = y / size
      const clump = soft(u, v)
      const lace =
        0.62 * thread(u, v, layers[0]) + 0.38 * thread(u, v, layers[1])
      pixels.set(
        [
          128 + Math.max(-1, Math.min(1, sx[i]! * 0.3)) * 127,
          128 + Math.max(-1, Math.min(1, sy[i]! * 0.3)) * 127,
          255 * Math.min(1, lace * (0.55 + 0.7 * clump)),
          255 * Math.max(0, Math.min(1, (clump - 0.5) * 1.7 + 0.5)),
        ],
        i * 4,
      )
    }
  return pixels
}

let shared: T.DataTexture | undefined
export function waterMap() {
  if (shared) return shared
  shared = new T.DataTexture(waterPixels(), waterTexels, waterTexels)
  shared.wrapS = shared.wrapT = T.RepeatWrapping
  shared.generateMipmaps = true
  shared.minFilter = T.LinearMipmapLinearFilter
  shared.magFilter = T.LinearFilter
  shared.anisotropy = 4
  shared.needsUpdate = true
  return shared
}

/**
 * Wind chop for the fjord in one tile: slopes in red and green, height in
 * blue, all flat at 0.5. The waves run mostly toward +v, long ones steepest,
 * with sharper crests than troughs.
 */
export function seaPixels(size = waterTexels) {
  const rng = random(9113),
    tau = Math.PI * 2
  const height = new Float32Array(size * size)
  for (let k = 0; k < 70; k++) {
    // Whole periods per tile, spread about the wind.
    const waves = 2 + 34 * rng() ** 1.7,
      angle = (rng() + rng() + rng() - 1.5) * 1.25
    const a = Math.round(Math.sin(angle) * waves),
      b = Math.round(Math.cos(angle) * waves)
    const frequency = Math.hypot(a, b)
    if (!frequency) continue
    const phase = rng() * tau,
      tall = (0.6 + 0.8 * rng()) / frequency ** 1.25
    const cu = [], su = [], cv = [], sv = []
    for (let i = 0; i < size; i++) {
      cu.push(Math.cos((tau * a * i) / size + phase))
      su.push(Math.sin((tau * a * i) / size + phase))
      cv.push(Math.cos((tau * b * i) / size))
      sv.push(Math.sin((tau * b * i) / size))
    }
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const wave = 0.5 + 0.5 * (cu[x]! * cv[y]! - su[x]! * sv[y]!)
        height[y * size + x]! += (wave ** 1.7 - 0.42) * 2 * tall
      }
  }
  const pixels = new Uint8Array(size * size * 4)
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]!
  // Scale both by what the map holds, so that nothing is clipped much.
  let slope = 0,
    rise = 0
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      slope += (at(x + 1, y) - at(x - 1, y)) ** 2 + (at(x, y + 1) - at(x, y - 1)) ** 2
      rise += at(x, y) ** 2
    }
  slope = Math.sqrt(slope / (size * size))
  rise = Math.sqrt(rise / (size * size))
  const byte = (v: number) => 128 + 127 * Math.max(-1, Math.min(1, v))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      pixels.set(
        [
          byte(((at(x - 1, y) - at(x + 1, y)) / slope) * 0.36),
          byte(((at(x, y - 1) - at(x, y + 1)) / slope) * 0.36),
          byte((at(x, y) / rise) * 0.36),
          255,
        ],
        (y * size + x) * 4,
      )
  return pixels
}

let chop: T.DataTexture | undefined
export function seaMap() {
  if (chop) return chop
  chop = new T.DataTexture(seaPixels(), waterTexels, waterTexels)
  chop.wrapS = chop.wrapT = T.RepeatWrapping
  chop.generateMipmaps = true
  chop.minFilter = T.LinearMipmapLinearFilter
  chop.magFilter = T.LinearFilter
  chop.anisotropy = 4
  chop.needsUpdate = true
  return chop
}
