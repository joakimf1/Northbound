// Residents never move the follow camera: a passer-by crossing the boom
// would yank it in to the traveller's back. Instead a resident the camera is
// inside, or almost inside, or who stands right before it and covers the
// traveller, is hidden for that frame, as most third-person games do.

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

/**
 * True when someone stands close before the camera and covers the traveller,
 * as a foe who has come round behind them does: he fills half the view. They
 * are hidden too, but only when in the line of sight, so somebody to the side
 * stays.
 */
export function coversTraveller(eye: Vec, traveller: Vec, pillar: Pillar, radius: number, near = 1.1) {
  if (pillarGap(eye, pillar, radius) > near) return false
  const dx = traveller.x - eye.x, dz = traveller.z - eye.z
  const along = ((pillar.x - eye.x) * dx + (pillar.z - eye.z) * dz) / Math.max(1e-6, dx * dx + dz * dz)
  if (along <= 0 || along > 0.75) return false
  return Math.hypot(eye.x + dx * along - pillar.x, eye.z + dz * along - pillar.z) < radius + 0.12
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
