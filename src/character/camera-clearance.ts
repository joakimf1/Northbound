// Residents never move the follow camera: a passer-by crossing the boom
// would yank it in to the traveller's back. Instead a resident the camera is
// inside, or almost inside, is hidden for that frame, as most third-person
// games do.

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

/** Distance from a point to the surface of a vertical capsule. */
export function pillarGap(p: Vec, pillar: Pillar, radius: number) {
  const low = pillar.y + radius
  const high = Math.max(low, pillar.y + pillar.stature - radius)
  const y = Math.min(high, Math.max(low, p.y))
  return Math.hypot(p.x - pillar.x, p.y - y, p.z - pillar.z) - radius
}

/**
 * True when the camera is within `margin` of the capsule. The margin covers
 * cloaks, shields and arms that reach past the 0.28 m capsule.
 */
export function blocksCamera(
  eye: Vec,
  pillar: Pillar,
  radius: number,
  margin = 0.3,
) {
  return pillarGap(eye, pillar, radius) < margin
}

/** Contract immediately to a safe distance. Wait for a stable opening. */
export function cameraReach() {
  let actual = 0
  let hold = 0
  return (requested: number, limit: number, dt: number, reset = false) => {
    if (reset) {
      hold = 0
      return actual = limit
    }
    if (limit < actual) {
      if (requested > limit + .025) hold = .10
      return actual = limit
    }
    hold = Math.max(0, hold - dt)
    if (hold === 0) actual += (limit - actual) * (1 - Math.exp(-dt * 10))
    return actual
  }
}
