// The adit into the fell behind Ironwood, built with joinery.ts: walls of
// broken rock held by round timber sets, rails on sleepers, and red ore at
// the working face. In metres from the middle of Ironwood; inland is +z.
import { Color, Vector3 } from 'three'
import { n } from './cove.ts'
import { palette, type Joinery } from './joinery.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const mouth = 17.2, face = 28.1
/** Half the width of the walk, as the colliders leave it. */
const half = 1.62
const height = 2.95
export const lanterns = [0, 1, 2, 3].map((k) => ({ x: (k % 2 ? -1 : 1) * 1.18, y: 2.2, z: mouth + 1.35 + k * 2.6 }))

export function adit(j: Joinery) {
  const dark = new Color(0x33302f), warm = new Color(0x6d5a4d), rust = new Color(0x7a4430)
  // One arch after another, from the left foot over the roof to the right.
  const around = j.plain ? 9 : 26, along = j.plain ? 7 : 34
  const rows = Array.from({ length: along + 1 }, (_, k) => {
    const z = mouth - 0.1 + ((face - mouth + 0.1) * k) / along
    return Array.from({ length: around + 1 }, (_, i) => {
      const t = i / around, wall = height + 0.12, roof = half * 2, total = wall * 2 + roof, s = t * total
      const [x, y, nx, ny] = s < wall ? [-half, s - 0.12, -1, 0] : s < wall + roof ? [s - wall - half, height, 0, 1] : [half, total - s - 0.12, 1, 0]
      // Rock breaks outward only, so nobody walks through it.
      const deep = 0.04 + 0.34 * Math.abs(n(z * 1.1 + 7, s * 1.3)) + 0.16 * Math.abs(n(z * 3.7, s * 3.3 + 9))
      return v(x + nx * deep, y + ny * deep, z + 0.12 * n(s * 2, z * 2))
    })
  })
  const colour = (k: number, i: number) => {
    const p = rows[k]![i]!, vein = Math.max(0, n(p.z * 0.9 + p.y * 1.6, p.x * 0.7 + p.y * 0.8) - 0.12) * 2.4
    return dark.clone().lerp(warm, 0.45 + 0.5 * n(p.z * 2.3, p.y * 2.9 + p.x)).lerp(rust, Math.min(0.8, vein)).multiplyScalar(0.85 + 0.3 * j.rng())
  }
  // The grain of the rock runs round the walls and the roof without a stretch.
  j.sheet('stone', rows, colour, false, (p) => [p.z * 0.9, (p.x + p.y) * 0.9])
  // The working face, and what has come down from it.
  const steps = j.plain ? 4 : 12
  const front = Array.from({ length: steps + 1 }, (_, k) => Array.from({ length: steps + 1 }, (_, i) => {
    const x = (i / steps - 0.5) * (half * 2 + 0.8), y = (k / steps) * (height + 0.5) - 0.15
    return v(x, y, face - 0.35 + 0.5 * Math.abs(n(x * 1.7, y * 1.9 + 4)) + 0.2 * n(x * 4, y * 4))
  }))
  j.sheet('stone', front, (k, i) => {
    const p = front[k]![i]!
    return dark.clone().lerp(rust, Math.min(1, Math.max(0, 0.5 + 1.6 * n(p.x * 1.3 + 2, p.y * 1.5))))
  }, true, (p) => [p.x * 0.9, p.y * 0.9])
  for (let i = 0; i < 46; i++) {
    const a = j.rng(), size = 0.12 + 0.24 * j.rng() ** 2, far = j.rng()
    j.rock((a - 0.5) * 3, 0.03 + (1 - far) * 0.55 * j.rng(), face - 0.35 - far * 1.1, size * 1.2, size, size, i % 3 ? 0x8b4a31 : 0x5d5651, a * 6)
  }
  // Round timber sets with a cap and knees.
  for (let k = 0; k < 5; k++) {
    const z = mouth + 0.12 + k * 2.5, thick = k ? 0.13 : 0.17
    for (const s of [-1, 1]) {
      j.log(v(s * 1.52, -0.05, z), v(s * 1.44, 2.72, z), thick, j.tone(0x7a5a3c, 0.14), { sides: 10, joints: 4, groove: 0.1 })
      j.log(v(s * 1.42, 2.06, z), v(s * 0.86, 2.68, z), 0.075, j.tone(0x8b6a47, 0.12), { sides: 7, joints: 2 })
      j.rock(s * 1.52, 0, z, 0.5, 0.2, 0.46, 0x5b5652)
    }
    j.log(v(-1.92, 2.82, z), v(1.92, 2.82, z), thick + 0.015, j.tone(0x7a5a3c, 0.14), { sides: 10, joints: 4, groove: 0.1 })
    // Lagging keeps loose rock off the walk.
    if (k < 4)
      for (let i = 0; i < 6; i++) {
        const x = -1.15 + i * 0.46 + 0.06 * j.rng()
        j.piece('wood', v(x, 2.98, z - 0.1), v(x + 0.05 * j.rng(), 2.98, z + 2.6), v(1, 0, 0), v(0, 1, 0), [0.1, 0.018], j.tone(palette.grey, 0.2), { rough: 0.01 })
      }
  }
  // Plates of iron on wooden rails, and sleepers worn by hooves.
  for (let i = 0; i < 22; i++) {
    const z = 13.6 + i * 0.66
    j.piece('wood', v(-0.86, 0.015, z + 0.03 * j.rng()), v(0.86, 0.015, z), v(0, 0, 1), v(0, 1, 0), [0.09, 0.035], j.tone(0x6b5138, 0.18), { rough: 0.01 })
  }
  for (const s of [-1, 1]) {
    j.piece('wood', v(s * 0.58, 0.085, 13.3), v(s * 0.58, 0.085, 28), v(1, 0, 0), v(0, 1, 0), [0.04, 0.04], j.tone(palette.dark, 0.1))
    j.piece('plain', v(s * 0.58, 0.13, 13.3), v(s * 0.58, 0.13, 28), v(1, 0, 0), v(0, 1, 0), [0.032, 0.006], new Color(0x6f655c))
  }
  // Lantern cages; the light in them belongs to the settlement.
  for (const { x, y, z } of lanterns) {
    j.log(v(x, y + 0.5, z), v(x, y + 0.2, z), 0.012, new Color(0x2b2723), { sides: 5, joints: 1 })
    j.turned('plain', x, y + 0.16, z, [[0.12, 0], [0.09, 0.05], [0, 0.09]], new Color(0x3a3129), 8)
    j.turned('plain', x, y - 0.2, z, [[0, 0], [0.12, 0], [0.12, 0.035], [0, 0.035]], new Color(0x3a3129), 8)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a) * 0.105, s = Math.sin(a) * 0.105
      j.log(v(x + c, y - 0.18, z + s), v(x + c, y + 0.17, z + s), 0.01, new Color(0x2b2723), { sides: 4, joints: 1, caps: false })
    }
  }
}
