// Plain stretches of a figure's own picture, to be laid where its model has a
// hole: as near a colour as can be found, even, and flat to the light.
import sharp from 'sharp'
import type { Skin } from './garment-mesh.ts'

const n = 512
export type Swatch = (across: number, down: number) => [number, number]
/** Back and forth between 0 and 1. */
export const mirrored = (v: number) => { const f = ((v % 2) + 2) % 2; return f > 1 ? 2 - f : f }

/** A square of about `metres` like `tone`, and what goes from metres to its place. */
export async function swatch(skin: Skin, tone: readonly number[], metres: number, scale = 1.39): Promise<Swatch & { step: number }> {
  const raw = (image: Uint8Array) => sharp(image).removeAlpha().resize(n, n).raw().toBuffer()
  const base = await raw(skin.textures.base!), bumps = skin.textures.normal && await raw(skin.textures.normal)
  const wide = Math.max(6, Math.round((metres / scale) * n))
  const sums = [0, 1, 2, 3, 4, 5].map(() => new Float64Array((n + 1) * (n + 1)))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 3, [r, g, b] = [base[i]!, base[i + 1]!, base[i + 2]!]
    const far = Math.hypot(r - tone[0]!, g - tone[1]!, b - tone[2]!)
    ;[r, g, b, far * far, bumps ? bumps[i]! - 128 : 0, bumps ? bumps[i + 1]! - 128 : 0].forEach((v, k) => {
      const s = sums[k]!
      s[(y + 1) * (n + 1) + x + 1] = v + s[y * (n + 1) + x + 1]! + s[(y + 1) * (n + 1) + x]! - s[y * (n + 1) + x]!
    })
  }
  const mean = (k: number, x: number, y: number, w: number, h: number) => {
    const s = sums[k]!
    return (s[(y + h) * (n + 1) + x + w]! - s[y * (n + 1) + x + w]! - s[(y + h) * (n + 1) + x]! + s[y * (n + 1) + x]!) / (w * h)
  }
  const rim = Math.max(1, wide >> 3)
  const good: { x: number; y: number; score: number }[] = []
  for (let y = 0; y + wide <= n; y++) for (let x = 0; x + wide <= n; x++) {
    const tilt = Math.max(Math.abs(mean(4, x, y, rim, wide)), Math.abs(mean(4, x + wide - rim, y, rim, wide)), Math.abs(mean(5, x, y, wide, rim)), Math.abs(mean(5, x, y + wide - rim, wide, rim)))
    const score = Math.sqrt(mean(3, x, y, wide, wide)) + tilt * 0.5
    good.push({ x, y, score })
  }
  // Of the best, the one without a spot on it.
  const spot = ({ x, y }: { x: number; y: number }) => {
    let most = 0
    for (let j = y; j < y + wide; j++) for (let i = x; i < x + wide; i++) most = Math.max(most, Math.hypot(...[0, 1, 2].map((k) => base[(j * n + i) * 3 + k]! - tone[k]!)))
    return most
  }
  const [{ x: left, y: top }] = good.sort((a, b) => a.score - b.score).slice(0, 400).map((place) => ({ ...place, score: place.score + spot(place) * 0.4 }))
    .sort((a, b) => a.score - b.score) as { x: number; y: number }[] as [{ x: number; y: number }]
  const step = (wide / n) * scale, inner = (wide - 1) / n
  const place = (across: number, down: number): [number, number] => [(left + 0.5) / n + inner * mirrored(across / step), (top + 0.5) / n + inner * mirrored(down / step)]
  return Object.assign(place, { step })
}
