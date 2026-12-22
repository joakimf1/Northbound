import * as T from 'three'
import { regionHeight } from './region.ts'
import { air } from './air.ts'

export function morningMist(fraction: number, elevation: number) {
  return (
    Math.max(0, Math.sin(fraction * Math.PI * 2)) *
    T.MathUtils.smoothstep(elevation, -6, 2) *
    (1 - T.MathUtils.smoothstep(elevation, 7, 22))
  )
}

// Low mist over the ground, part of the air itself (air.ts). It lies on the
// lowest ground around the viewer, so it fills the cove and the hollows and
// thins out up the slopes.
export function mistLayer() {
  const bank = air.airBank.value
  let at: { x: number; z: number } | undefined,
    floor = 0
  return (x: number, z: number, density: number, drift: number, dt: number) => {
    bank[2] = density > 0.005 ? density * 0.045 : 0
    bank[3] = drift
    if (!bank[2]) return void (at = undefined)
    const jump = !at || Math.hypot(x - at.x, z - at.z) > 40
    if (jump || Math.hypot(x - at!.x, z - at!.z) > 0.7) {
      at = { x, z }
      // Half way up to where they stand, so a slope is not left bare.
      const low = lowGround(x, z)
      floor = low + (Math.max(0, regionHeight(x, z)) - low) * 0.5
    }
    bank[0] = jump ? floor : bank[0]! + (floor - bank[0]!) * (1 - Math.exp(-dt * 0.7))
  }
}

/** The lowest ground within a stone's throw, or the sea. */
export function lowGround(x: number, z: number) {
  let low = regionHeight(x, z)
  for (let i = 0; i < 8; i++) low = Math.min(low, regionHeight(x + 28 * Math.cos((i * Math.PI) / 4), z + 28 * Math.sin((i * Math.PI) / 4)))
  return Math.max(0, low)
}
