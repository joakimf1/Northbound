// Directions for the compass and the map. Pure, so they can be tested.
// East is +x and north is -z, out over the fjord, as for the sun in
// simulation/calendar.ts: it rises beyond East Landing and stands over the
// inland hills at noon. The maps are drawn with inland, south, at the top.
// Layout code names the ends of a wall or a pier the other way: its `north` is
// the +z end and its `south` the -z end.

export interface Spot {
  x: number
  z: number
}

const turn = Math.PI * 2

/** An angle in [0, 2π). */
export const wrap = (a: number) => ((a % turn) + turn) % turn

/** An angle in (−π, π]: how far to turn, to the right if positive. */
export const wrapPi = (a: number) => {
  const w = wrap(a)
  return w > Math.PI ? w - turn : w
}

/**
 * The compass heading (radians clockwise from north) of a camera yaw, where
 * yaw 0 looks along −z (north) and the camera looks along (−sin, −cos).
 */
export const headingOf = (yaw: number) => wrap(-yaw)

/** The compass bearing from one spot to another. */
export const bearingTo = (from: Spot, to: Spot) =>
  wrap(Math.atan2(to.x - from.x, from.z - to.z))

const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export const cardinal = (bearing: number) =>
  names[Math.round(wrap(bearing) / (turn / 8)) % 8]!

/** "7 m", "85 m" (to 5 m), "1.2 km". */
export function distanceLabel(metres: number) {
  if (metres < 10) return Math.round(metres) + ' m'
  if (metres < 100) return Math.round(metres) + ' m'
  if (metres < 1000) return Math.round(metres / 5) * 5 + ' m'
  return (metres / 1000).toFixed(1) + ' km'
}

export const markerLimit = 5

/**
 * Adds a marker at `at`, or removes the one within `reach` metres of it. A
 * sixth marker replaces the oldest.
 */
export function toggleMarker(list: readonly Spot[], at: Spot, reach: number) {
  const near = list.findIndex((m) => Math.hypot(m.x - at.x, m.z - at.z) <= reach)
  if (near >= 0)
    return { list: list.filter((_, i) => i !== near), change: 'removed' as const }
  const next = [...list, { x: at.x, z: at.z }]
  return { list: next.slice(-markerLimit), change: 'added' as const }
}

/** Markers from a saved value; anything that is not a spot is dropped. */
export function readMarkers(value: unknown): Spot[] {
  if (!Array.isArray(value)) return []
  const spots: Spot[] = []
  for (const item of value) {
    if (!Array.isArray(item) || item.length !== 2) continue
    const [x, z] = item
    if (typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z))
      spots.push({ x, z })
  }
  return spots.slice(-markerLimit)
}

export const writeMarkers = (list: readonly Spot[]) =>
  list.map((m) => [Math.round(m.x * 10) / 10, Math.round(m.z * 10) / 10])

/** Where a bearing falls on a compass strip: −1 (left edge) to 1 (right), or undefined outside it. */
export function stripPosition(bearing: number, heading: number, halfView: number) {
  const off = wrapPi(bearing - heading)
  return Math.abs(off) <= halfView ? off / halfView : undefined
}
