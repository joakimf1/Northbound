// Routes added after the first village: the lane over the footbridge to the
// longhouse, the hillside path along the fjord from the hall to the burial
// mound on the eastern bluff, and the short spur from the inland trail to the
// ledge above the waterfall. Kept apart from the settled paths in cove.ts so
// adding a route never reshuffles the forest's random sequence: trees and
// rocks on these routes are removed after they are placed.
import { road } from './hrafnfjord.ts'
import { hallLaneDistance, hallDoors, hall } from './hall-layout.ts'

type Line = readonly (readonly [number, number])[]

/** The burial mound and its ship setting on the bluff east of the hall. */
export const mound = { x: 86, z: 2, radius: 6.5, height: 2.2 } as const
export const shipSetting = {
  x: 84,
  z: 13,
  length: 15,
  width: 4.6,
  yaw: 0.18,
  stones: 18,
} as const

/** From the hall's side door along the slope above the fjord to the mound. */
export const coastPath: Line = [
  [hallDoors.south.x, hall.z - hall.d / 2 - 1.2],
  [36, 6],
  [48, 2.5],
  [58, 6],
  [66, 2.5],
  [76, 3.5],
  [mound.x - mound.radius - 1.5, mound.z + 1],
]

/** The ledge at the lip of the upland waterfall and the spur to it. */
export const fallsLedge = {
  x: 8.4,
  z: 228.2,
  w: 2.6,
  d: 2.4,
  yaw: 0.1,
} as const
export const fallsSpur: Line = [
  [0.4, 231],
  [4.2, 230.2],
  [fallsLedge.x - 1.2, fallsLedge.z + 0.6],
]

function lineDistance(line: Line, x: number, z: number) {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1]!,
      [bx, bz] = line[i]!
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    )
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return best
}

/**
 * The archery range on the meadow inland of the hall: a shooting mark and a
 * straw target 15 m east, its face toward the mark. A short path leads up
 * from the hall's west door.
 */
export const archeryRange = {
  mark: { x: 18, z: 22 },
  target: { x: 33, z: 22 },
  /** Centre of the painted face above the ground, its radius, straw depth. */
  centre: 1.25,
  radius: 0.6,
  depth: 0.3,
} as const
export const rangePath: Line = [
  [13.6, 16.4],
  [16.2, 20.4],
  [archeryRange.mark.x, archeryRange.mark.z],
  [archeryRange.target.x - 1.2, archeryRange.target.z],
]

/** Distance to the nearest of the newer routes (metres). */
export function routeDistance(x: number, z: number) {
  let best = Math.min(hallLaneDistance(x, z), z>365 || x>175 ? road(x,z).distance : Infinity)
  if (x > 20 && x < 85 && z > -6 && z < 14)
    best = Math.min(best, lineDistance(coastPath, x, z))
  if (x > 11 && x < 36 && z > 14 && z < 25)
    best = Math.min(best, lineDistance(rangePath, x, z))
  if (z > 224 && z < 236 && x > -3 && x < 12)
    best = Math.min(best, lineDistance(fallsSpur, x, z))
  return best
}

export interface Stone {
  x: number
  z: number
  /** Height above the ground, and footprint radius. */
  h: number
  r: number
}

/**
 * Stones of the ship setting: two curved rows meeting at a tall stem and
 * stern stone, the ship's outline laid on the ground.
 */
export function shipStones(): Stone[] {
  const { x, z, length, width, yaw, stones } = shipSetting
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const out: Stone[] = []
  for (let i = 0; i < stones; i++) {
    const t = (i / stones) * Math.PI * 2
    const along = (Math.cos(t) * length) / 2
    // Narrower toward the ends, like a hull seen from above.
    const across = ((Math.sin(t) * width) / 2) * Math.abs(Math.sin(t)) ** 0.35
    const end = Math.abs(Math.cos(t)) ** 6
    out.push({
      x: x + along * c - across * s,
      z: z + along * s + across * c,
      h: 0.7 + 1.5 * end + (0.25 * ((i * 7) % 3)) / 2,
      r: 0.28 + 0.12 * end,
    })
  }
  return out
}

/** A memorial stone by the mound's west foot, and the cairn at the falls. */
export const bautaStone: Stone = {
  x: mound.x - mound.radius - 0.6,
  z: mound.z - 1.6,
  h: 2.6,
  r: 0.38,
}
export const cairn = {
  x: fallsLedge.x + 1.7,
  z: fallsLedge.z + 1.4,
  h: 1.3,
  r: 0.55,
}

/** The old arch above the falls: its middle, half its span, and its piers. */
export const oldArch = { x: -5, z: 242, half: 1.8, spring: 2.5, w: 0.86, d: 0.96 } as const

/** The mound's height above the ground at a point (a smooth dome). */
export function moundRise(x: number, z: number) {
  const d = Math.hypot(x - mound.x, z - mound.z)
  if (d >= mound.radius) return 0
  return mound.height * (0.5 + 0.5 * Math.cos((Math.PI * d) / mound.radius))
}
