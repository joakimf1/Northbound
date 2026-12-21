import type { Spot } from './sparring.ts'

// Keep the moving attacker outside the other body even when a long tick,
// a flanking path or a spawn starts inside it. Probe both sides near walls.
const turns = [0, 0.28, -0.28, 0.58, -0.58, 1, -1, 1.55, -1.55, 2.1, -2.1, 2.65, -2.65, Math.PI]
export function separate(
  at: Spot,
  from: Spot,
  gap: number,
  legal?: (x: number, z: number) => boolean,
  fallback = 0,
) {
  const x = at.x - from.x,
    z = at.z - from.z
  if (x * x + z * z >= gap * gap) return
  const angle = x || z ? Math.atan2(z, x) : fallback
  for (const turn of turns) {
    const px = from.x + gap * Math.cos(angle + turn),
      pz = from.z + gap * Math.sin(angle + turn)
    if (legal && !legal(px, pz)) continue
    at.x = px
    at.z = pz
    return
  }
}
