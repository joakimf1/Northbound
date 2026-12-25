import { PNG } from 'pngjs'
const { sin, cos } = Math
const tau = 2 * Math.PI

// These patterns are tiled in the direction of the fibres, independent
// of the size of each lock, thread or panel. Pigment comes from the mesh.
export function grain(name, rand) {
  if (!['Flax', 'Face', 'Linen', 'Bark'].includes(name)) return
  const size = 256
  const png = new PNG({ width: size, height: size })
  const streaks = Array.from({ length: size }, () => rand())
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau,
        v = (y / size) * tau
      let f = 245 - 11 * rand()
      if (name === 'Flax' || name === 'Bark') {
        const warp = u + (name === 'Bark' ? 0.086 : 0.015) * sin(v * 2 + 3 * sin(u * 2) + 0.58 * sin(v * 5))
        const line = streaks[(Math.round((size * warp) / tau) + size) % size]
        f =
          name === 'Flax'
            ? 165 + 79 * line + 13 * sin(warp * 46 + sin(v)) + 14 * cos(warp * 18) + 15 * rand()
            : 188 + 30 * line + 19 * sin(warp * 11) + 13 * cos(warp * 21) + 15 * rand()
      }
      if (name === 'Linen')
        f = 211 + 14 * cos(64 * u) + 14 * cos(64 * v) + 11 * sin(32 * v) * sin(32 * u) + 23 * rand()
      const k = (x + size * y) * 4
      for (let c = 0; c < 3; c++) png.data[k + c] = Math.min(255, f)
      png.data[k + 3] = 255
    }
  if (name === 'Face') {
    for (let i = 0; i < 237; i++) {
      const x = Math.round(128 + (rand() > 0.5 ? 1 : -1) * rand() * 90)
      const y = Math.round(108 - 13 * ((x - 128) / 90) ** 2 - rand() * rand() * 36 + rand() * 12 - 7)
      const r = rand() * 1.04 + 0.28,
        alpha = rand() * 0.42
      for (let h = -2; h <= 2; h++)
        for (let w = -2; w <= 2; w++) {
          const k = 4 * (x + w + size * (y + h)),
            amount = alpha * Math.exp(-(h * h + w * w) / r ** 2)
          for (let c = 0; c < 3; c++) png.data[k + c] *= 1 - amount * (0.32 + c * 0.16)
        }
    }
  }
  return PNG.sync.write(png)
}
