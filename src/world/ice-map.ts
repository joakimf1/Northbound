import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { random } from './cove.ts'

/** Metres covered by one tile of the ice pattern. */
export const iceTile = 6

/**
 * Fjord ice, `size` square and seamless:
 * r  fractures: long bent sheets of white in the clear ice, and hairlines
 * g  bubbles frozen on their way up, in clusters
 * b  snow combed into low drifts by the wind
 * a  the grain of the snow and of the refrozen crust
 */
export function icePixels(size = 512) {
  const rng = random(7121)
  const ramp = (v: number) => Math.min(1, Math.max(0, v))
  const noise = (nx: number, ny: number) => {
    const cells = Float32Array.from({ length: nx * ny }, () => rng() - 0.5)
    return (u: number, w: number) => {
      const x = u * nx, y = w * ny, a = Math.floor(x), b = Math.floor(y)
      let fx = x - a, fy = y - b
      fx *= fx * (3 - 2 * fx)
      fy *= fy * (3 - 2 * fy)
      const i = ((a % nx) + nx) % nx, k = (i + 1) % nx, j = (((b % ny) + ny) % ny) * nx, l = ((((b + 1) % ny) + ny) % ny) * nx
      return (cells[i + j]! * (1 - fx) + cells[k + j]! * fx) * (1 - fy) + (cells[i + l]! * (1 - fx) + cells[k + l]! * fx) * fy
    }
  }
  const broad = noise(3, 3), middle = noise(8, 8), small = noise(23, 23), fine = noise(64, 64), grit = noise(170, 170)
  // The wind combs the snow along one axis of the tile.
  const comb = noise(4, 13), ripples = noise(9, 47), veins = noise(13, 13)
  // Fractures run right across the tile: [climb per tile, from, width, side to side].
  const fractures = [[0, 0.21, 1, 0.09], [1, 0.62, 0.8, 0.07], [-1, 0.37, 0.7, 0.1], [2, 0.12, 0.5, 0.05], [-3, 0.8, 0.45, 0.04], [0, 0.74, 0.6, 0.12]] as const
  const bubbles = Array.from({ length: 520 }, () => {
    const cluster = Math.floor(rng() * 11), a = rng() * Math.PI * 2, d = rng() ** 1.6 * 0.085
    const cx = (cluster * 0.618) % 1, cy = (cluster * 0.367 + 0.13) % 1
    return { x: (cx + Math.cos(a) * d + 1) % 1, y: (cy + Math.sin(a) * d * 1.3 + 1) % 1, r: 0.0012 + 0.0052 * rng() ** 2.4, light: 0.45 + 0.55 * rng() }
  })
  const data = new Uint8Array(size * size * 4), white = new Float32Array(size * size)
  for (const b of bubbles) {
    const reach = Math.ceil(b.r * size) + 1, cx = Math.round(b.x * size), cy = Math.round(b.y * size)
    for (let y = cy - reach; y <= cy + reach; y++)
      for (let x = cx - reach; x <= cx + reach; x++) {
        const d = Math.hypot(x / size - b.x, y / size - b.y) / b.r
        if (d >= 1.15) continue
        // Flattened discs: a bright rim and a paler middle.
        const i = ((x + size) % size) + ((y + size) % size) * size
        white[i] = Math.max(white[i]!, b.light * ramp((1.15 - d) / 0.3) * (0.55 + 0.45 * ramp((d - 0.45) / 0.4)))
      }
  }
  for (let row = 0; row < size; row++)
    for (let column = 0; column < size; column++) {
      const u = column / size, w = row / size, i = row * size + column
      const big = broad(u, w), mid = middle(u, w), low = small(u, w), thin = fine(u, w), sand = grit(u, w)
      let crack = 0
      fractures.forEach(([climb, from, width, bend], k) => {
        const line = w - climb * u - from + bend * (k % 2 ? big : broad(w + 0.3 * k, u)) + 0.045 * mid + 0.014 * low + 0.003 * thin
        const off = (Math.abs(line - Math.round(line)) * iceTile) / Math.hypot(1, climb)
        const open = ramp((middle(u + 0.21 * k, w + 0.13 * k) + 0.42) / 0.5)
        // A sharp face, and a ragged veil of white to one side of it.
        const veil = ramp(1 - off / (0.16 * width * open + 0.01)) ** 2 * (0.5 + 1.1 * (low + 0.3)) * 0.5
        crack = Math.max(crack, width * ramp(1 - off / (0.012 + 0.014 * open)), veil)
      })
      // Hairlines between the larger ones.
      const hair = Math.abs(veins(u + 0.02 * low, w + 0.02 * thin))
      crack = Math.max(crack, 0.42 * ramp(1 - hair / 0.012) * ramp((mid + 0.12) / 0.3))
      const drift = 0.5 + 0.62 * comb(u + 0.09 * big + 0.02 * low, w + 0.12 * mid) + 0.5 * big + 0.3 * ripples(u + 0.06 * mid, w + 0.03 * low) + 0.16 * low + 0.05 * thin
      const grain = 0.5 + 0.34 * thin + 0.42 * sand + 0.3 * ripples(u + 0.06 * mid, w + 0.03 * low)
      data.set([ramp(crack) * 255, ramp(white[i]!) * 255, ramp(drift) * 255, ramp(grain) * 255].map(Math.round), i * 4)
    }
  return data
}

let shared: DataTexture | undefined
export function iceMap() {
  if (shared) return shared
  const size = 512
  shared = new DataTexture(icePixels(size), size, size)
  shared.wrapS = shared.wrapT = RepeatWrapping
  shared.generateMipmaps = true
  shared.minFilter = LinearMipmapLinearFilter
  shared.magFilter = LinearFilter
  shared.anisotropy = 4
  shared.needsUpdate = true
  return shared
}
