import { sites } from '../world/hrafnfjord.ts'
import { hallBenches, hallHearth, hall } from '../world/hall-layout.ts'
import { furniture } from '../world/roster.ts'
import type { Point } from './traversal.ts'

export type Rest = Point & {
  kind: 'bench' | 'rock' | 'log' | 'ground' | 'fire'
  yaw: number
}
type At = Point & { yaw: number }
const fires = sites
  .filter((s) => s.kind === 'camp')
  .map((s) => ({ x: s.x, z: s.z - 2.1 }))
const benches = furniture.filter((f) => f.kind === 'bench')
const clamp = (n: number, r: number) => Math.max(-r, Math.min(r, n))
export function nearbyFire(p: Point) {
  const fire = fires.find((f) => Math.hypot(f.x - p.x, f.z - p.z) < 2.25)
  if (fire) return fire
  const x = hall.x + clamp(p.x - hall.x, hallHearth.w / 2)
  if (
    Math.abs(p.y - hall.floor) < 0.3 &&
    Math.hypot(x - p.x, hall.z - p.z) < 1.94
  )
    return { x, z: hall.z }
}

// Only the visual pelvis moves onto the support. The motor stays on the safe
// patch where the feet will return, including when loading a save.
export function restAt(
  p: At,
  support: (p: At) => Rest | undefined,
  occupied: (x: number, z: number) => boolean,
): Rest {
  const fire = nearbyFire(p)
  for (const b of benches) {
    const dx = p.x - b.x,
      dz = p.z - b.z,
      c = Math.cos(b.yaw),
      s = Math.sin(b.yaw)
    const along = clamp(dx * c - dz * s, 0.68)
    const x = b.x + c * along,
      z = b.z - s * along
    if (Math.hypot(x - p.x, z - p.z) < 0.87 && !occupied(x, z))
      return {
        kind: 'bench',
        x,
        z,
        y: p.y + 0.405,
        yaw: Math.atan2(x - p.x, z - p.z),
      }
  }
  for (const b of hallBenches) {
    const sign = Math.sign(b.z - hall.z)
    const x = b.x + clamp(p.x - b.x, b.w / 2 - 0.21),
      z = b.z - sign * (b.d / 2 - 0.21)
    if (
      Math.abs(p.y - hall.floor) < 0.18 &&
      Math.hypot(x - p.x, z - p.z) < 0.89 &&
      !occupied(x, z)
    )
      return {
        kind: 'bench',
        x,
        z,
        y: hall.floor + b.h,
        yaw: sign > 0 ? 0 : Math.PI,
      }
  }
  if (fire)
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      kind: 'fire',
      yaw: Math.atan2(p.x - fire.x, p.z - fire.z),
    }
  const seat = support(p)
  if (seat && !occupied(seat.x, seat.z)) return seat
  return { kind: 'ground', x: p.x, y: p.y, z: p.z, yaw: p.yaw }
}
