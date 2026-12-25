// Where feet and carts have worn the grass away in Vikstrand and Ironwood,
// the common, the road through it, and a path to every door, and round the
// stops along the roads. The ground's colour and the turf both follow it.
import { n, smooth } from './cove.ts'
import { houses, iron, road, sites, solids, vik, type Site } from './hrafnfjord.ts'

type Path = readonly [x0: number, z0: number, x1: number, z1: number, half: number]
type Yard = readonly [x: number, z: number, radius: number]

function town(centre: typeof vik, yards: readonly Yard[], lanes: readonly Path[]) {
  const homes = houses.filter((h) => Math.abs(h.x - centre.x) < 40).map((h) => {
    const sin = Math.sin(h.yaw), cos = Math.cos(h.yaw), out = h.d / 2 + 0.7
    return { ...h, sin, cos, doorX: h.x - sin * out, doorZ: h.z - cos * out }
  })
  const paths: Path[] = lanes.map(([a, b, c, d, w]) => [centre.x + a, centre.z + b, centre.x + c, centre.z + d, w])
  for (const h of homes) {
    // To the common, stopping where it is bare already.
    const dx = centre.x - h.doorX, dz = centre.z - h.doorZ, far = Math.hypot(dx, dz), t = Math.max(0, 1 - 6 / far)
    paths.push([h.doorX, h.doorZ, h.doorX + dx * t, h.doorZ + dz * t, 0.5])
  }
  return {
    centre, homes, paths,
    yards: yards.map(([x, z, r]) => [centre.x + x, centre.z + z, r] as const),
    solids: solids.filter((s) => Math.abs(s.x - centre.x) < 40),
  }
}
const towns = [
  town(vik, [[0, 0, 7.5], [5, -4, 3], [-4, 4, 3], [-5, -6, 3]], [[0, -18, 0, 0, 1.6]]),
  town(iron, [[0, 0, 7], [-7.5, 1, 4.2], [-4.7, -10, 3], [6, 0, 3]], [[0, 0, 0, 14, 1.3], [0, 14, 0, 29, 2.6], [-3, 9, -3, 11, 1.6]]),
]

/** How far from the middle of a stop people tread the ground, in metres. */
const reach: Record<Site['kind'], number> = { camp: 3.5, kiln: 3.3, logs: 2.6, cart: 2.6, rack: 2.4, stone: 2, cache: 1.9, sign: 1.6 }
const wear = (d: number, x: number, z: number) => 1 - smooth((d + 0.75 * n(x * 0.55, z * 0.55) + 0.2) / 1.5)

/** How worn the ground is, from 0 in the grass to 1 on bare earth. */
export function wornGround(x: number, z: number) {
  const stop = sites.find((s) => Math.abs(x - s.x) < 6 && Math.abs(z - s.z) < 6)
  if (stop) return wear(Math.hypot(x - stop.x, z - stop.z) - reach[stop.kind], x, z)
  const at = towns.find(({ centre }) => Math.hypot(x - centre.x, z - centre.z) < 42)
  if (!at) return 0
  let d = road(x, z).distance - 1.5
  for (const [a, b, r] of at.yards) d = Math.min(d, Math.hypot(x - a, z - b) - r)
  for (const [x0, z0, x1, z1, half] of at.paths) {
    const dx = x1 - x0, dz = z1 - z0
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
    d = Math.min(d, Math.hypot(x - x0 - t * dx, z - z0 - t * dz) - half)
  }
  // People keep close to the walls, too.
  for (const h of at.homes) d = Math.min(d, outside(h, x, z) - 0.05)
  return wear(d, x, z)
}

/** Whether a wall or anything else solid stands here. */
export function builtOver(x: number, z: number) {
  const at = towns.find(({ centre }) => Math.hypot(x - centre.x, z - centre.z) < 42)
  if (!at) return false
  return at.homes.some((h) => outside(h, x, z) < 0.25) ||
    at.solids.some((s) => Math.abs(x - s.x) < s.w / 2 + 0.2 && Math.abs(z - s.z) < s.d / 2 + 0.2)
}

function outside(h: { x: number; z: number; w: number; d: number; sin: number; cos: number }, x: number, z: number) {
  const dx = x - h.x, dz = z - h.z
  return Math.max(Math.abs(dx * h.cos - dz * h.sin) - h.w / 2, Math.abs(dx * h.sin + dz * h.cos) - h.d / 2)
}
