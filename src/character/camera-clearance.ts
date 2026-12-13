// Keeps the follow camera out of residents. Residents are not in the physics
// groups the camera casts against (they must not drag the boom around), so the
// boom is trimmed here instead: it stops where a ball of the camera's size
// would first touch a resident it had been clear of.

export interface Pillar {
  x: number
  /** Ground height under the resident. */
  y: number
  z: number
  stature: number
}
interface Vec {
  x: number
  y: number
  z: number
}

/** Distance from a point to a vertical capsule's axis (caps included). */
function gap(p: Vec, pillar: Pillar, radius: number) {
  const low = pillar.y + radius
  const high = Math.max(low, pillar.y + pillar.stature - radius)
  const y = Math.min(high, Math.max(low, p.y))
  return Math.hypot(p.x - pillar.x, p.y - y, p.z - pillar.z) - radius
}

/**
 * How far along `direction` a ball of `margin` radius can go from `origin`
 * (up to `length`) before it touches a resident. A resident that already
 * touches the ball at the origin is ignored: the camera cannot get out of it by
 * stopping, and the traveller may be standing right beside it.
 */
export function clearDistance(
  origin: Vec,
  direction: Vec,
  length: number,
  pillars: Iterable<Pillar>,
  radius: number,
  margin = 0.4,
  step = 0.04,
) {
  let limit = length
  const p = { x: 0, y: 0, z: 0 }
  for (const pillar of pillars) {
    if (gap(origin, pillar, radius) < margin) continue
    let last = 0
    for (let d = step; d < limit + step; d += step) {
      const at = Math.min(d, limit)
      p.x = origin.x + direction.x * at
      p.y = origin.y + direction.y * at
      p.z = origin.z + direction.z * at
      if (gap(p, pillar, radius) < margin) {
        limit = last
        break
      }
      last = at
      if (at >= limit) break
    }
  }
  return limit
}
