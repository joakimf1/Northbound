import { deck } from '../world/course.ts'

export const eastPier = {
  x: 22, width: 2.4, south: -24.4, north: -12.5, y: 0.69,
}
export const ferryStops = [
  { name: 'Ravnhavn', landing: { x: 0, y: deck, z: -5.75 }, boat: { x: 0, z: -8.12 } },
  { name: 'East Landing', landing: { x: 22, y: eastPier.y, z: -23.8 }, boat: { x: 22, z: -25.92 } },
] as const
export const eastSailingBerth = { x: 19.45, z: -20.35, yaw: 0 }
export const eastSailingLanding = { x: 21.08, y: eastPier.y, z: eastSailingBerth.z }

export type FerryPort = 0 | 1
export type Landing = { x: number; y: number; z: number }
export function beside(at: Landing & { grounded: boolean }, landing: Landing, radius: number) {
  return at.grounded &&
    Math.abs(at.y - landing.y) < 0.1 &&
    Math.hypot(at.x - landing.x, at.z - landing.z) < radius
}

export function hitsEastPier(x: number, z: number) {
  return Math.abs(x - eastPier.x) < eastPier.width / 2 + 0.1 &&
    z > eastPier.south - 0.1 && z < eastPier.north
}
