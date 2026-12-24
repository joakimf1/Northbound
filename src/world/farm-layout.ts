import type { Site } from '../economy/farm.ts'

export type Lot = { id: Site; x: number; z: number; w: number; d: number; y: number }
// Fixed sites keep the animal runs, hunting camp, paths and fjord crossing open.
// y is the top of the sill or pier, in metres.
export const lots: Lot[] = [
  { id: 'stable', x: -27.8, z: 76.1, w: 5.4, d: 3.5, y: 14.08 },
  { id: 'smithy', x: -20.4, z: 76.5, w: 4.4, d: 3.6, y: 14.82 },
  { id: 'storehouse', x: -13.4, z: 75.1, w: 3.6, d: 3, y: 15.77 },
  { id: 'pier', x: -13, z: -1.45, w: 2.1, d: 7.6, y: .86 },
  { id: 'hamlet', x: -29, z: 84, w: 5.3, d: 3.7, y: 15.14 },
  { id: 'hamlet', x: -21.2, z: 84.4, w: 5.8, d: 4.2, y: 16 },
]
export type Solid = { x: number; y: number; z: number; w: number; h: number; d: number }
export function farmSolids(lot: Lot, phase: number): Solid[] {
  if (!phase) return []
  const { x, y, z, w, d } = lot
  if (lot.id === 'pier') {
    const posts = [-1, 1].flatMap(s => [-3.6, -1.2, 1.2, 3.6].map(offset =>
      ({ x: x + s, y: y - 1.6, z: z + offset, w: .19, h: 4, d: .19 })))
    if (phase === 3) posts.push({ x, y: y - .08, z, w, h: .16, d })
    return posts
  }
  const h = phase === 3 ? 2.35 : .12
  const floor = { x, y: y + (h - 1.6) / 2, z, w, h: h + 1.6, d }
  if (phase === 3) return [floor]
  return [floor, ...[-1, 1].flatMap(s => [-1, 1].map(t =>
    ({ x: x + s * w / 2, y: y + 1, z: z + t * d / 2, w: .2, h: 2, d: .2 })))]
}
