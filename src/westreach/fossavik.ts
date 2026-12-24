// Where everything stands in Fossavik: houses, jetty, bridge, racks, the
// fold. Pure, so that the ground, the physics, the map, the people and the
// view all go by the same numbers. Reading it levels the ground under the
// houses (land.ts), so read it before the ground is measured.
import { height, level, places, river, riverLevel } from './land.ts'

export interface TurfHouse {
  id: string
  name: string
  x: number
  z: number
  /** The door faces −z when this is 0, the sea (+z) when it is π. */
  yaw: number
  /** Across the ridge and along it, over the turf. */
  w: number
  d: number
  /** Up to the eaves. */
  h: number
  kind: 'hall' | 'home' | 'forge' | 'boats' | 'cell'
}
const south = Math.PI, west = Math.PI / 2, east = -Math.PI / 2
const plans: readonly TurfHouse[] = [
  { id: 'hall', name: 'Thorhalla’s hall', x: -44, z: 22, yaw: east, w: 7.4, d: 16.5, h: 1.95, kind: 'hall' },
  { id: 'loom-house', name: 'Loom house', x: -10, z: 21, yaw: west, w: 5.6, d: 7.6, h: 1.7, kind: 'home' },
  { id: 'fell-house', name: 'Finn’s house', x: -40, z: -6, yaw: south, w: 5.4, d: 7, h: 1.65, kind: 'home' },
  { id: 'forge', name: 'Forge', x: -7, z: 4, yaw: west, w: 5, d: 6, h: 1.6, kind: 'forge' },
  { id: 'boat-house', name: 'Boat house', x: 6.5, z: 45.6, yaw: south, w: 5.2, d: 9.6, h: 1.65, kind: 'boats' },
  { id: 'cell', name: 'Hermit’s cell', x: places.hermit.x, z: places.hermit.z - 3, yaw: south, w: 4, d: 4.6, h: 1.45, kind: 'cell' },
]
/** The slope of every turf roof, metres up for each metre in. */
export const pitch = 0.74
export const ridge = (h: Pick<TurfHouse, 'w' | 'h'>) => h.h + (h.w / 2) * pitch
export const houses = plans.map((h) => ({ ...h, y: level(h.x, h.z, Math.hypot(h.w, h.d) / 2 + 0.7, h.kind === 'boats' ? 7 : 5) }))
/** The yard before the hall, where people meet. */
export const common = { x: -28, z: 21 }
level(common.x, common.z, 5, 9)

/** The jetty; its deck runs from the beach out over the bay. */
export const jetty = { x: places.jetty.x, width: 2.8, north: 53.5, south: 79, top: 1.02 }
/** The sloping boards from the sand up to it: their low end. */
export const ramp = { north: jetty.north - 3.3, y: height(jetty.x, jetty.north - 3.3) + 0.06 }
/** Where the ship lies, alongside to the east, her stem toward the land. */
export const berth = { x: jetty.x + jetty.width / 2 + 2.62, z: 70.5, yaw: 0 }
/** Where travellers step ashore. */
export const landing = { x: jetty.x, y: jetty.top, z: 66, yaw: 0 }

/** The bridge on the way to the gully, square across the river. */
export const bridge = (() => {
  const z = -34, x = river(z), lean = (river(z + 1) - river(z - 1)) / 2, k = Math.hypot(1, lean)
  const run = { x: 1 / k, z: -lean / k }, long = 13.4
  const end = (s: number) => [x + run.x * s * long * 0.5, z + run.z * s * long * 0.5] as const
  const y = Math.max(riverLevel(z) + 1.6, (height(...end(-1)) + height(...end(1))) / 2)
  // The banks are dug out to meet the deck, with a ramp up from it.
  for (const s of [-1, 1]) level(...end(s * 2), 1.2, 5.5, y + 1.2)
  for (const s of [-1, 1]) level(...end(s * 1.12), 1.4, 3.4, y - 0.02)
  return { x, z, yaw: Math.atan2(-run.x, -run.z), long, wide: 1.9, y, run }
})()

const upon = (x: number, z: number) => {
  const dx = x - bridge.x, dz = z - bridge.z
  return Math.abs(dx * bridge.run.x + dz * bridge.run.z) < bridge.long / 2 + 0.2 && Math.abs(dz * bridge.run.x - dx * bridge.run.z) < bridge.wide / 2
}
/** The boards of the jetty and the bridge, where there are any. */
export function boards(x: number, z: number): number | undefined {
  if (Math.abs(x - jetty.x) < jetty.width / 2 && z > ramp.north && z < jetty.south)
    return jetty.top - (jetty.top - ramp.y) * Math.max(0, (jetty.north - z) / (jetty.north - ramp.north))
  return upon(x, z) ? bridge.y + 0.09 : undefined
}

/** Racks of fish between the path and the beach: middle and turn. */
export const racks = [
  { x: -35, z: 47.4, yaw: 0.06 }, { x: -42.5, z: 48.4, yaw: -0.08 }, { x: -50, z: 47.6, yaw: 0.1 }, { x: -57.4, z: 49, yaw: -0.03 }, { x: 18.5, z: 41, yaw: 0.5 },
] as const
/** Boats drawn up on the sand. */
export const boats = [{ x: -3.4, z: 50.6, yaw: 0.16 }, { x: 16.5, z: 51, yaw: -0.3 }] as const
export const fold = { x: -66, z: -16, r: 7.6, gate: 0.62 }
/** Ricks of hay, each with its height. */
export const hay = [{ x: -56, z: 6.5, h: 2.7 }, { x: -53, z: -1.8, h: 2.2 }, { x: -60.4, z: 1.6, h: 2.4 }] as const
export const beacon = { x: places.beacon.x, z: places.beacon.z }

/** Whether something is built there, so that nothing grows in it. */
export function built(x: number, z: number) {
  for (const h of houses) {
    const dx = x - h.x, dz = z - h.z, c = Math.cos(h.yaw), s = Math.sin(h.yaw)
    if (Math.abs(dx * c - dz * s) < h.w / 2 + 0.15 && Math.abs(dx * s + dz * c) < h.d / 2 + 0.3) return true
  }
  if (Math.hypot(x - common.x, z - common.z) < 3.6) return true
  if (hay.some((r) => Math.hypot(x - r.x, z - r.z) < r.h * 0.5)) return true
  if (Math.hypot(x - beacon.x, z - beacon.z) < 2.4) return true
  return Math.abs(Math.hypot(x - fold.x, z - fold.z) - fold.r) < 0.5
}
