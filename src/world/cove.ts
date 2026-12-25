import { shelf } from '../hollows/layout.ts'
import {
  holdingApproach,
  house as playerHouse,
  shed as playerShed,
} from './homestead-layout.ts'
import {
  forge,
  forgeApproach,
  laneDistance,
  dwellings,
} from './ravnhavn-layout.ts'
import { cleared } from './sites.ts'
import { hall } from './hall-layout.ts'
import { coastPath, mound, moundRise, routeDistance } from './routes.ts'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
const noise = new ImprovedNoise()
export const n = (x: number, z: number) => noise.noise(x, 2.31, z)
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const clamp = (v: number) => Math.max(0, Math.min(1, v))
export function smooth(v: number) {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
export const hut = { x: -7, z: 12, y: 1.71 }
export const start = { x: 0, z: 26 }
export const creek = (z: number) => 7 + 1.55 * Math.sin(z * 0.19) + 0.03 * z
export const trail = (z: number) =>
  smooth((z - 5) / 7) *
  (1.25 * Math.sin((z - 26) * 0.245) - 0.8 * Math.sin((z - 26) * 0.12))
/** The settled trail and lanes, before the newer routes in routes.ts. */
function settledPathDistance(x: number, z: number) {
  const door = Math.hypot(x + 7, z - 16)
  return Math.min(
    Math.hypot(x - trail(z), Math.max(0, 4 - z)),
    door,
    laneDistance(x, z),
    Math.hypot(Math.max(0, x, -7 - x), z - 16.6 - 0.24 * (x + 7)),
  )
}
export function pathDistance(x: number, z: number) {
  return Math.min(settledPathDistance(x, z), routeDistance(x, z))
}
export const hutDistance = (x: number, z: number) =>
  Math.max(Math.abs(x - hut.x) - 3.4, Math.abs(z - hut.z) - 3.7)
export const creekLevel = (z: number) =>
  0.092 * (z - 1) + Math.max(0, z - 33) * 0.107
export function elevation(x: number, z: number, routes = true) {
  const side = Math.abs(x)
  const shore =
    z -
    1 +
    smooth((side - 7) / 40) *
      (36 + 17 * Math.sin(x * 0.105) + 16 * n(x * 0.04, z * 0.03))
  const rough = smooth((Math.hypot(x, z - 13) - 12) / 42)
  let h =
    shore < 0
      ? Math.max(-6, 0.34 * shore)
      : Math.min(shore * 0.27, 0.55 + shore * 0.084)
  h +=
    smooth(shore / 7) *
    (0.24 * n(x * 0.17, z * 0.15) +
      rough *
        (2 * n(x * 0.08, z * 0.06) +
          7 * n(x * 0.025, z * 0.03) +
          Math.max(0, shore - 32) * 0.13))
  h +=
    smooth(shore / 10) *
    rough *
    Math.max(0, side - 36) *
    (0.18 + 0.135 * Math.sin(z * 0.062 + x * 0.018))
  const bank = Math.abs(x - creek(z))
  if (z >= -3)
    h +=
      (creekLevel(z) - 0.34 + 0.77 * smooth((bank - 0.63) / 1.53) - h) *
      (1 - smooth((bank - 2.2) / 4)) *
      smooth((z + 3) / 4)
  h += (hut.y - h) * (1 - smooth(hutDistance(x, z) / 3))
  h +=
    (0.88 + 0.105 * (z - 4) - h) *
    (1 - smooth((Math.abs(x) - 1.25) / 1.7)) *
    smooth((z - 1) / 3) *
    (1 - smooth((z - 5) / 3))
  if (z > 15 && z < 65 && x > -27 && x < 9) {
    for (const house of dwellings) {
      const edge = Math.max(
        Math.abs(x - house.x) - house.w / 2,
        Math.abs(z - house.z) - house.d / 2,
      )
      // Level the footprint and gently blend its edge into the hillside.
      if (edge < 2.6)
        h +=
          (house.grade - h) *
          (1 - smooth(edge / 2.6)) *
          smooth((bank - 1.4) / 0.9)
    }
    const edge = Math.max(
      Math.abs(x - forge.x) - 2.08,
      Math.abs(z - forge.z) - 1.75,
    )
    const apron = 1 - smooth((forgeApproach(x, z) - 0.55) / 2.3)
    h += (2.16 - h) * Math.max(1 - smooth(edge / 1.35), apron)
  }
  // The longhouse pad on the east meadow, eased into the slope on every side
  // so the lane from the footbridge climbs gently to the west door.
  if (x > 9 && x < 39 && z > 6 && z < 24) {
    const edge = Math.max(
      Math.abs(x - hall.x) - hall.w / 2,
      Math.abs(z - hall.z) - hall.d / 2,
    )
    if (edge < 4) h += (hall.floor - 0.04 - h) * (1 - smooth(edge / 4))
  }
  // The burial mound on the eastern bluff.
  if (x > 70 && x < 100 && z > -12 && z < 16) h += moundRise(x, z)
  if (x > -18 && x < 2 && z > 58 && z < 74) {
    for (const plot of [playerHouse, playerShed]) {
      const edge = Math.max(
        Math.abs(x - plot.x) - plot.w / 2,
        Math.abs(z - plot.z) - plot.d / 2,
      )
      h +=
        (plot.grade - h) *
        (1 - smooth(edge / (plot === playerHouse ? 3.65 : 2.15)))
    }
  }
  if (x > -13 && x < 4 && z >= 54 && z <= 65) {
    const approach = holdingApproach(x, z)
    if (approach)
      h +=
        (approach.height - h) * (1 - smooth((approach.lateral - 0.65) / 2.45))
  }
  // Ease the last rise along the farm lane, keeping the barn floor level.
  // The former pad gained over a metre in one triangle below the door.
  if (x > -22 && x < -11 && z > 45 && z < 55) {
    const edge = Math.max(0, -15.7 - 2.3 * smooth((z - 50) / 3) - x, x + 15)
    const weight = (1 - smooth((edge - .7) / 1.4)) * smooth((z - 45) / 3)
    h += (Math.min(8.9, 8.9 + .53 * (z - 54)) - h) * weight
  }
  // The uphill edge of the shed pad crossed the main trail. Spread that rise
  // over the five metres behind the shed, clear of its foundation.
  if (z > 69 && z < 75 && x > -6 && x < 3) {
    const weight = (1 - smooth((Math.abs(x + 1.5) - 1.5) / 2.5)) * (1 - smooth((z - 72) / 3))
    h += (12.18 + .48 * (z - 69) - h) * weight
  }
  h = shelf(x,z,h)
  // The player's house stands level right through its walls. A slope that
  // began inside of one would come up through the floor.
  if (Math.abs(x - playerHouse.x) < playerHouse.w / 2 + 0.12 && Math.abs(z - playerHouse.z) < playerHouse.d / 2 + 0.12)
    h = playerHouse.grade
  return routes ? benchCoastPath(x, z, h) : h
}
// The coast path is cut into the hillside as a bench: level across and
// rising steadily between its waypoints, so walking it never slides sideways.
let pathHeights: number[] | undefined
function benchCoastPath(x: number, z: number, h: number) {
  if (x < 20 || x > 85 || z < -6 || z > 14) return h
  pathHeights ??= coastPath.map(([px, pz]) => elevation(px, pz, false))
  let best = Infinity,
    level = h
  for (let i = 1; i < coastPath.length; i++) {
    const [ax, az] = coastPath[i - 1]!,
      [bx, bz] = coastPath[i]!
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    )
    const d = Math.hypot(x - ax - t * dx, z - az - t * dz)
    if (d < best) {
      best = d
      level = pathHeights[i - 1]! + (pathHeights[i]! - pathHeights[i - 1]!) * t
    }
  }
  return h + (level - h) * (1 - smooth((best - 0.9) / 1.8))
}
// One metre grid split along the same diagonal in rendering, placement and physics.
export const radius = 150
const width = 2 * radius + 1
export function landGrid() {
  const positions = new Float32Array(width * width * 3)
  const indices = new Uint32Array(6 * (width - 1) ** 2)
  let k = 0
  for (let z = -radius; z <= radius; z++)
    for (let x = -radius; x <= radius; x++) {
      const i = (z + radius) * width + x + radius
      positions.set([x, elevation(x, z), z], i * 3)
      if (z < radius && x < radius) {
        indices.set([i, i + width, i + 1, i + 1, i + width, i + width + 1], k)
        k += 6
      }
    }
  function height(x: number, z: number) {
    const ix = Math.max(-radius, Math.min(radius - 1, Math.floor(x))),
      iz = Math.max(-radius, Math.min(radius - 1, Math.floor(z)))
    const u = clamp(x - ix),
      v = clamp(z - iz)
    const a = ((iz + radius) * width + ix + radius) * 3 + 1,
      b = a + width * 3
    return u + v <= 1
      ? positions[a]! * (1 - u - v) + positions[a + 3]! * u + positions[b]! * v
      : positions[b + 3]! * (u + v - 1) +
          positions[b]! * (1 - u) +
          positions[a + 3]! * (1 - v)
  }
  return { positions, indices, height }
}
/** How level the ground is: the y of its normal, 1 where it is flat. */
export function uprightness(height: (x: number, z: number) => number, x: number, z: number) {
  const e = 0.6
  return 1 / Math.hypot(1, (height(x + e, z) - height(x - e, z)) / (2 * e), (height(x, z + e) - height(x, z - e)) / (2 * e))
}
export function createLand() {
  const grid = landGrid(),
    rng = random(7421)
  const trees: { x: number; y: number; z: number; size: number }[] = [],
    rocks = []
  const clear = (x: number, z: number) =>
    settledPathDistance(x, z) < 2.05 ||
    hutDistance(x, z) < 1.25 ||
    Math.abs(x - creek(z)) < 1.95
  for (let i = 0; i < 4200; i++) {
    const x = rng() * 290 - 145,
      z = rng() * 228 - 82,
      y = grid.height(x, z)
    if (y < 0.74 || clear(x, z) || (Math.abs(x) < 4 && z < 5)) continue
    const meadow =
      Math.hypot(x + 1, z - 23) < 14 || Math.hypot(x + 22, z - 39) < 13
    if (
      meadow ||
      n(x * 0.047, z * 0.04) < -0.3 ||
      trees.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < 10)
    )
      continue
    trees.push({ x, y, z, size: 5 + rng() * 9 })
  }
  for (const [x, z, size] of [
    [-12, 17, 13],
    [-11, 6, 10],
    [10, 11, 9],
    [12, 9, 12],
    [5, 24, 10],
    [-5, 26, 11],
  ] as const)
    trees.push({ x, y: grid.height(x, z), z, size })
  for (let i = 0; i < 2400; i++) {
    const x = rng() * 185 - 92,
      z = rng() * 165 - 65,
      y = grid.height(x, z)
    if (
      y < -0.58 ||
      hutDistance(x, z) < 0.9 ||
      settledPathDistance(x, z) < 1.95 ||
      (Math.abs(x) < 3 && z < 6)
    )
      continue
    const bank = Math.abs(x - creek(z))
    if (y > 1 && bank > 2.1 && rng() > 0.21) continue
    const size = (0.13 + rng() ** 2 * 1.35) * (bank < 2.1 ? 0.32 : 1)
    rocks.push({ x, y, z, size })
  }
  return {
    ...grid,
    // Newer routes, the hall and the mound clear what lies on them afterwards,
    // so the forest's random sequence stays as it was.
    trees: trees.filter(
      (t) =>
        !cleared(t.x, t.z, 1.25) &&
        uprightness(grid.height, t.x, t.z) > 0.64 &&
        routeDistance(t.x, t.z) >= 2.05 &&
        Math.hypot(t.x - mound.x, t.z - mound.z) > mound.radius + 2,
    ),
    rocks: rocks.filter(
      (r) =>
        !cleared(r.x, r.z, r.size) &&
        uprightness(grid.height, r.x, r.z) > .68 &&
        routeDistance(r.x, r.z) >= 1.95 &&
        Math.hypot(r.x - mound.x, r.z - mound.z) > mound.radius + 1,
    ),
  }
}
export type Land = ReturnType<typeof createLand>
