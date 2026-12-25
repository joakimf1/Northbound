import { lots } from './farm-layout.ts'
import {
  house,
  shed,
  timberPile,
  bench,
  barleyPlot,
} from './homestead-layout.ts'
import { dwellings, fields, forge } from './ravnhavn-layout.ts'
import { hall, hallBridge } from './hall-layout.ts'
import { camp } from './hunt-camp.ts'
import { clearings } from '../hollows/layout.ts'
// Static footprints shared by vegetation and Rapier. Positions are in metres.
export const sites = [
  forge,
  { id: 'ravnhavn:site/market', x: 3.9, z: 12.35, w: 3.3, d: 1.9, h: 2.7 },
  { id: 'ravnhavn:site/boatyard', x: 4.85, z: 5.5, w: 1.75, d: 4.5, h: 1.15 },
] as const
const parcels = [
  ...lots,
  ...sites,
  // The hall plus a margin for its roof overhang and eaves drip.
  { x: hall.x, z: hall.z, w: hall.w + 1.6, d: hall.d + 1.6 },
  hallBridge,
  ...dwellings,
  ...fields,
  ...clearings,
  house,
  shed,
  timberPile,
  bench,
  barleyPlot,
  // The hunting camp: room to work round the rack and the frame, and a gap
  // in the undergrowth for the snare.
  { ...camp.smoke, w: 3.4, d: 3.4 },
  { ...camp.tan, w: 3.4, d: 3.4 },
  { ...camp.snare, w: 1.3, d: 1.3 },
]
export function cleared(x: number, z: number, pad = 0.35) {
  return parcels.some(
    (s) =>
      Math.abs(x - s.x) < s.w / 2 + pad && Math.abs(z - s.z) < s.d / 2 + pad,
  )
}
