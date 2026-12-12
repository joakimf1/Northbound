import {
  house,
  shed,
  timberPile,
  bench,
  barleyPlot,
} from './homestead-layout.ts'
import { dwellings, fields, forge } from './ravnhavn-layout.ts'
// Static footprints shared by vegetation and Rapier. Positions are in metres.
export const sites = [
  forge,
  { id: 'ravnhavn:site/market', x: 3.9, z: 12.35, w: 3.3, d: 1.9, h: 2.7 },
  { id: 'ravnhavn:site/boatyard', x: 4.85, z: 5.5, w: 1.75, d: 4.5, h: 1.15 },
] as const
const parcels = [
  ...sites,
  ...dwellings,
  ...fields,
  house,
  shed,
  timberPile,
  bench,
  barleyPlot,
]
export function cleared(x: number, z: number, pad = 0.35) {
  return parcels.some(
    (s) =>
      Math.abs(x - s.x) < s.w / 2 + pad && Math.abs(z - s.z) < s.d / 2 + pad,
  )
}
