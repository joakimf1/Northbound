import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { random } from './cove.ts'

// Bare rock as it breaks: flat faces at odd angles that meet in sharp edges,
// chipped along them, the thin beds the rock is made of, and a few long
// cracks. Worked out once and tiled, so that a cliff costs a few texture
// reads instead of a stack of noise for every pixel (seasons.ts).

/** Metres covered by one tile. */
export const cragTile = 7
/** The steepest slope stored; steeper steps are cut off here. */
export const cragSteep = 1.6

/**
 * RGBA, `size` square and seamless: how light the rock is with the shade in
 * its cracks; its slope along and up the wall; and how much moss a spot holds.
 */
export function cragPixels(size = 512) {
  const rng = random(2207), metre = cragTile / size
  const ramp = (v: number) => Math.min(1, Math.max(0, v))
  /** Smooth noise with `nx` by `ny` waves in the tile, from -.5 to .5. */
  const noise = (nx: number, ny: number) => {
    const cells = Float32Array.from({ length: nx * ny }, () => rng() - 0.5)
    return (u: number, w: number) => {
      const x = u * nx, y = w * ny, a = Math.floor(x), b = Math.floor(y)
      let fx = x - a, fy = y - b
      fx *= fx * (3 - 2 * fx)
      fy *= fy * (3 - 2 * fy)
      const i = ((a % nx) + nx) % nx, k = (i + 1) % nx, j = (((b % ny) + ny) % ny) * nx, l = (((b + 1) % ny + ny) % ny) * nx
      return (cells[i + j]! * (1 - fx) + cells[k + j]! * fx) * (1 - fy) + (cells[i + l]! * (1 - fx) + cells[k + l]! * fx) * fy
    }
  }
  /**
   * Broken faces: tilted knobs, `nx` by `ny` of them, where the one that
   * stands out furthest shows. They meet in sharp edges with no gap between.
   */
  const broken = (nx: number, ny: number, depth: number) => {
    const wide = cragTile / nx, high = cragTile / ny
    const knobs = Array.from({ length: nx * ny }, () => {
      const turn = 0.5 * (rng() - 0.5)
      return {
        x: 0.5 + 0.8 * (rng() - 0.5), y: 0.5 + 0.8 * (rng() - 0.5), out: depth * 0.55 * rng(), tone: rng() - 0.5,
        along: (depth / wide) * 1.1 * (rng() - 0.5), up: (depth / high) * 1.1 * (rng() - 0.62), c: Math.cos(turn) / wide, s: Math.sin(turn) / high,
      }
    })
    const found = { rise: 0, tone: 0 }
    return (u: number, w: number) => {
      const x = u * nx, y = w * ny, a = Math.floor(x), b = Math.floor(y)
      found.rise = -Infinity
      for (let j = b - 1; j <= b + 1; j++)
        for (let i = a - 1; i <= a + 1; i++) {
          const k = knobs[(((i % nx) + nx) % nx) + (((j % ny) + ny) % ny) * nx]!
          const dx = (x - i - k.x) * wide, dy = (y - j - k.y) * high
          const e = Math.abs(dx * k.c + dy * k.s), f = Math.abs(dy / high - dx * k.s * 0.5)
          // Nearly flat in the middle, and falling away toward the edges.
          const v = k.out + k.along * dx + k.up * dy - depth * (Math.max(0, e - 0.3) + 1.5 * Math.max(0, f - 0.26) + 0.35 * Math.max(e, f))
          if (v > found.rise) {
            found.rise = v
            found.tone = k.tone
          }
        }
      return found
    }
  }
  const vast = noise(3, 3), wide = noise(5, 6), mid = noise(12, 14), rough = noise(40, 44), grit = noise(96, 96), dust = noise(230, 230)
  // The rock is laid down in thin beds, which show as fine lines.
  const beds = noise(5, 46), leaves = noise(11, 128)
  const cliffs = broken(4, 6, 0.5), faces = broken(11, 19, 0.16), chips = broken(34, 47, 0.045)
  // Long cracks: how far they climb for each tile, where, and how wide.
  const cracks = [[0, 0.13, 1], [0, 0.46, 0.6], [0, 0.79, 0.85], [1, 0.3, 0.8], [-2, 0.62, 0.65], [3, 0.9, 0.5]] as const
  const rise = new Float32Array(size * size), shade = new Float32Array(size * size)
  for (let row = 0; row < size; row++)
    for (let column = 0; column < size; column++) {
      const u = column / size, w = row / size, i = row * size + column
      const big = vast(u, w), bent = wide(u, w), small = mid(u, w), fine = rough(u, w), sand = grit(u, w) + 0.8 * dust(u, w)
      const x = u + 0.05 * bent + 0.014 * small + 0.003 * fine, y = w + 0.05 * big + 0.016 * small + 0.004 * fine
      const cliff = cliffs(x, y), cliffRise = cliff.rise, cliffTone = cliff.tone
      const face = faces(x, y), faceRise = face.rise, faceTone = face.tone
      const chip = chips(x + 0.004 * sand, y)
      const bed = beds(u + 0.1 * bent, y), leaf = leaves(u, y + 0.012 * small)
      let dark = 0
      cracks.forEach(([climb, from, width], k) => {
        const line = w - climb * u - from + 0.09 * big + 0.05 * bent + 0.022 * small + 0.005 * fine
        const off = (Math.abs(line - Math.round(line)) * cragTile) / Math.hypot(1, climb)
        // A crack opens and closes along its length.
        const open = ramp((wide(u + 0.17 * k, w + 0.31 * k) + 0.6 * small + 0.16) / 0.3)
        dark = Math.max(dark, width * open * ramp(1 - off / (0.028 + 0.03 * width * open)))
      })
      rise[i] = cliffRise + faceRise + (0.35 + ramp(0.5 + 2 * small)) * chip.rise + 0.042 * bed + 0.011 * leaf + 0.02 * fine + 0.007 * sand - 0.09 * dark
      shade[i] = (0.6 + 0.12 * cliffTone + 0.2 * faceTone + 0.12 * chip.tone + 0.26 * small + 0.14 * bed + 0.16 * leaf + 0.24 * sand) * (1 - 0.75 * dark ** 1.5)
    }
  const at = (field: Float32Array, x: number, y: number) => field[((x + size) % size) + ((y + size) % size) * size]!
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = x + y * size, along = (at(rise, x + 1, y) - at(rise, x - 1, y)) / (2 * metre), up = (at(rise, x, y + 1) - at(rise, x, y - 1)) / (2 * metre)
      // Hollows see less of the sky; shoulders are worn pale.
      let round = 0
      for (const [a, b] of [[7, 0], [-7, 0], [0, 7], [0, -7], [15, 9], [-15, -9], [-9, 15], [9, -15]] as const) round += at(rise, x + a, y + b)
      const sky = Math.min(0.28, Math.max(-0.42, (rise[i]! - round / 8) * 4.5))
      // Moss and grit lie where a block's top leans out from the wall.
      const shelf = Math.min(1, Math.max(0, -up - 0.12) / 0.7) * Math.min(1, Math.max(0, wide(x / size, y / size) + 0.42 + 0.5 * mid(x / size, y / size)))
      const store = (v: number) => Math.round(127.5 + 127.5 * Math.min(1, Math.max(-1, v / cragSteep)))
      data.set([Math.round(255 * Math.min(1, Math.max(0, shade[i]! + sky))), store(along), store(up), Math.round(255 * shelf)], i * 4)
    }
  return data
}

let shared: DataTexture | undefined
export function cragMap() {
  if (shared) return shared
  const size = 512
  shared = new DataTexture(cragPixels(size), size, size)
  shared.wrapS = shared.wrapT = RepeatWrapping
  shared.generateMipmaps = true
  shared.minFilter = LinearMipmapLinearFilter
  shared.magFilter = LinearFilter
  shared.anisotropy = 4
  shared.needsUpdate = true
  return shared
}
