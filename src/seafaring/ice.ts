// Winter ice in the bight east of the creek mouth. The creek's fresh water lies
// on top of the salt and freezes first, sheltered by the shore; the current
// keeps a lead open west of it, and the ferry's track stays clear. Pure time
// and place, so the motor, the renderer and the boats agree on where it is.
// All days and widths are PROPOSED.
import { dateOf } from '../simulation/calendar.ts'

export type Ice = 'none' | 'skim' | 'firm' | 'breaking'
/** Days of winter: a skim from the third, firm from the fifth, breaking up from the 29th. */
export const iceDays = { skim: 3, firm: 5, breaking: 29 } as const

export function iceOn(seconds: number): Ice {
  const d = dateOf(seconds)
  if (d.season !== 'winter' || d.dayOfSeason < iceDays.skim) return 'none'
  if (d.dayOfSeason < iceDays.firm) return 'skim'
  return d.dayOfSeason < iceDays.breaking ? 'firm' : 'breaking'
}

/** The surface one walks on, in metres above the sea. */
export const iceTop = 0.075
/** The rim that is too thin to walk on, marked off with spruce twigs. */
export const thinRim = 1.5

/** The outer edge toward the fjord, from the lead to the far shore. */
export const iceEdge = [
  [8.9, 1.2], [8.7, -2], [8.9, -5.4], [10.1, -8.8], [12.6, -12.1], [15.8, -14.4], [19.4, -15.4], [23.4, -15.7],
] as const

/** The box everything of the ice lies within. */
export const iceBounds = { west: 7.9, east: 24, north: -16.6, south: 1.6 } as const

const wobble = (x: number, z: number) =>
  0.34 * Math.sin(x * 1.31 + z * 0.83) + 0.2 * Math.sin(x * 2.7 - z * 2.1 + 1.3) + 0.09 * Math.sin(x * 6.1 + z * 5.3)

/**
 * Metres inside the outer edge (negative outside). The shore is not counted:
 * there the ice simply meets the beach.
 */
export function iceInside(x: number, z: number) {
  if (x < iceBounds.west || x > iceBounds.east || z < iceBounds.north || z > iceBounds.south) return -1
  return fromEdge(x, z)
}
/** How far the ice stills the swell: 1 under it, 0 some metres off. */
export function calmed(x: number, z: number) {
  const { west, east, north, south } = iceBounds
  const beyond = Math.max(west - x, x - east - 2, north - z, z - south - 2, 0)
  const t = Math.max(0, Math.min(1, (beyond > 0 ? 0 : fromEdge(x, z) + 3.4) / 3.2))
  return t * t * (3 - 2 * t)
}
function fromEdge(x: number, z: number) {
  let nearest = Infinity
  let side = 1
  for (let i = 1; i < iceEdge.length; i++) {
    const [ax, az] = iceEdge[i - 1]!
    const [bx, bz] = iceEdge[i]!
    const dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const px = x - ax - dx * t, pz = z - az - dz * t
    const d = Math.hypot(px, pz)
    if (d < nearest) {
      nearest = d
      // The edge runs out along the lead and then east: the ice is on its south-east.
      side = dx * pz - dz * px > 0 ? 1 : -1
    }
  }
  return nearest * side + wobble(x, z)
}

/** True where the ice bears a traveller, when it is firm. */
export const bears = (x: number, z: number) => iceInside(x, z) > thinRim

/** The firm ice as boxes to walk on, a row for every step in z. */
export function iceRows(step = 0.4) {
  const rows: { x: number; z: number; w: number; d: number }[] = []
  for (let z = iceBounds.north; z <= iceBounds.south; z += step) {
    let from: number | undefined
    for (let x = iceBounds.west; x <= iceBounds.east; x += 0.1) {
      const firm = bears(x, z)
      if (firm) from ??= x
      if (from !== undefined && (!firm || x + 0.1 > iceBounds.east)) {
        rows.push({ x: (from + x) / 2, z, w: x - from, d: step })
        from = undefined
      }
    }
  }
  return rows
}

type Height = (x: number, z: number) => number
/**
 * The sea bed as a hull meets it: ice counts as ground. A boat the ice has
 * closed round (`free` is false where she lies) may still work her way out.
 */
export const icyBed = (seconds: number, height: Height, free: (bed: Height) => boolean): Height => {
  if (iceOn(seconds) === 'none') return height
  const bed: Height = (x, z) => (iceInside(x, z) > 0 ? 0 : height(x, z))
  return free(bed) ? bed : height
}
