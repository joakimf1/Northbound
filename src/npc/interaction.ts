// Who the player would talk to if they pressed the interact key: the closest
// resident within reach and roughly in front of the camera. Pure.
import type { Point } from './agent.ts'

export const reach = 2.4
/** Cosine of the widest angle off the view direction that still counts. */
const inView = Math.cos((75 * Math.PI) / 180)

export function talkTarget<T extends Point & { id: string }>(
  player: Point,
  /** Camera yaw; forward is (-sin, -cos) as in src/character/input.ts. */
  lookYaw: number,
  candidates: readonly T[],
): T | undefined {
  const fx = -Math.sin(lookYaw),
    fz = -Math.cos(lookYaw)
  let best: T | undefined
  let bestScore = Infinity
  for (const c of candidates) {
    const dx = c.x - player.x,
      dz = c.z - player.z
    const distance = Math.hypot(dx, dz)
    if (distance > reach) continue
    const facing = distance < 1e-6 ? 1 : (dx * fx + dz * fz) / distance
    // Right beside the player, the view direction matters less.
    if (facing < inView && distance > 1) continue
    // Prefer whoever is both close and centred.
    const score = distance * (1.6 - facing * 0.6)
    if (score < bestScore) {
      bestScore = score
      best = c
    }
  }
  return best
}
