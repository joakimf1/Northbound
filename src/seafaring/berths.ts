// The two landings share Ravnhavn's pier.
export const mooring = { x: -2.19, z: -3.65, yaw: 0 }
export const landing = { x: -0.62, z: mooring.z }
export const sailingBerth = { x: 2.63, z: -3.73, yaw: 0 }
export const sailingLanding = { x: 0.89, z: sailingBerth.z }
/** Where the Fulmar rides at anchor when she is home (src/westreach/), and
 * her boat, drawn up on the beach west of the pier. */
export const anchorage = { x: -27, z: -37, yaw: 0.5 }
export const shipsBoat = { x: -7.7, z: 1.5, yaw: 0.22, long: 3.5, wide: 1.4 }
/** Whether a point is inside the room she swings in at her anchor. */
export function hitsFulmar(px: number, pz: number) {
  const c = Math.cos(anchorage.yaw), s = Math.sin(anchorage.yaw), dx = px - anchorage.x, dz = pz - anchorage.z
  return ((dx * c - dz * s) / 3.1) ** 2 + ((dx * s + dz * c) / 8.6) ** 2 < 1
}
