import { creek, creekLevel, n, smooth } from './cove.ts'

export const spring = 354
export function river(z: number) {
  const t = Math.max(0, z - 150)
  return (
    creekLevel(Math.min(z, 150)) +
    0.068 * t +
    4.8 * smooth((z - 224) / 3) +
    1.4 * smooth((z - 294) / 5)
  )
}
export function sculpt(x: number, z: number, y: number) {
  // A wind-scoured saddle between two ridges, with a protected walking line.
  const east = Math.abs(x)
  const ridge = smooth((east - 35) / 120) * smooth((z - 190) / 100)
  const fold = 1 - Math.abs(n(x * 0.008, z * 0.009))
  const relief =
    115 * fold ** 2 + 9 * n(x * 0.034, z * 0.04) + 3 * n(x * 0.09, z * 0.082)
  y +=
    ridge * relief * smooth(Math.abs(z - 525 + 28 * Math.sin(x * 0.022)) / 82)
  if (z <= 150 || z > spring + 72) return y
  const d = Math.hypot(x - creek(z), Math.max(0, z - spring))
  const channel =
    river(Math.min(z, spring)) -
    0.49 +
    1.18 * smooth((d - 0.84) / 1.56) +
    0.15 * Math.max(0, d - 2)
  return (
    y +
    (channel - y) *
      smooth((z - 150) / 7) *
      (1 - smooth((z - spring) / 66)) *
      (1 - smooth((d - 3) / (x < creek(z) ? 62 : 46)))
  )
}
export function habitat(x: number, z: number, y: number) {
  if (y < 2) return 'shore'
  if (y > 93) return 'alpine'
  if (
    (z > 0 && z < spring && Math.abs(x - creek(z)) < 5) ||
    (y < 8 && n(x * 0.024, z * 0.024) > 0.12)
  )
    return 'marsh'
  return n(x * 0.015, z * 0.018) > 0.065 ? 'grove' : 'pine'
}
/** How much grows on the fell: 0 where the wind has left bare gravel, 1 under
 * heath. The ground's colour, the turf and the loose stones all follow it. */
export const fellCover = (x: number, z: number) =>
  smooth(0.8 + 1.3 * n(x * 0.052 + 3, z * 0.057) + 0.75 * n(x * 0.21, z * 0.19 + 8))
/** Birch grows here; elsewhere the trees are spruce. */
export function broadleaf(x: number, z: number, y: number) {
  const kind = habitat(x, z, y)
  return kind === 'grove' || kind === 'marsh'
}
