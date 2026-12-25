import { graded, reserved } from './hrafnfjord.ts'
import { routeDistance } from './routes.ts'
import { sculpt, habitat } from './ecology.ts'
import { elevation, n, smooth, random, radius, creek, trail, uprightness } from './cove.ts'
export const limit = 2000,
  span = 50
export function sample(x: number, z: number) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - radius
  if (d <= 0) return elevation(x, z)
  const coast = z - 1 + 32 * n(x * 0.009, z * 0.008) + 16 * Math.sin(x * 0.019)
  const ridge =
    22 +
    35 * n(x * 0.005, z * 0.005) +
    9 * n(x * 0.019, z * 0.019) +
    2 * n(x * 0.06, z * 0.06)
  const inland = Math.max(2, ridge + Math.abs(x) * 0.036)
  const outer =
    coast < 0 ? Math.max(-8, coast * 0.24) : Math.min(coast * 0.23, inland)
  const blend = smooth(d / 110)
  return graded(x,z,sculpt(
    x,
    z,
    blend === 1 ? outer : elevation(x, z) * (1 - blend) + outer * blend,
  ))
}
export function regionHeight(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j
  const edges = sample(i + 1, j) * u + sample(i, j + 1) * v
  return u + v <= 1
    ? sample(i, j) * (1 - u - v) + edges
    : sample(i + 1, j + 1) * (u + v - 1) +
        sample(i, j + 1) * (1 - u) +
        sample(i + 1, j) * (1 - v)
}
export function keysAt(x: number, z: number, reach: number) {
  const keys: string[] = []
  const cx = Math.floor(x / span),
    cz = Math.floor(z / span)
  for (let r = 0; r <= reach; r++)
    for (let i = cx - r; i <= cx + r; i++)
      for (let j = cz - r; j <= cz + r; j++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r) continue
        if (i < -limit/span || i >= limit/span || j < -limit/span || j >= limit/span) continue
        if (i >= -3 && i < 3 && j >= -3 && j < 3) continue
        keys.push(i + ',' + j)
      }
  return keys
}
// Every tile shares the same grid topology, so one index array serves all.
const tileIndices = (() => {
  const w = span + 1,
    indices = new Uint32Array(span * span * 6)
  let k = 0
  for (let z = 0; z < span; z++)
    for (let x = 0; x < span; x++) {
      const a = z * w + x
      indices.set([a, a + w, a + 1, a + 1, a + w, a + w + 1], k)
      k += 6
    }
  return indices
})()
// Physics (motor.ts) and visuals (region-view.ts) request the same tiles,
// often within moments of each other. Generating one costs a few
// milliseconds, so keep the most recent ones. Tiles are read-only.
const recentTiles = new Map<string, ReturnType<typeof buildTile>>()
const keepTiles = 64
export function regionTile(key: string) {
  let tile = recentTiles.get(key)
  if (tile) recentTiles.delete(key)
  else tile = buildTile(key)
  recentTiles.set(key, tile)
  if (recentTiles.size > keepTiles)
    recentTiles.delete(recentTiles.keys().next().value!)
  return tile
}
function buildTile(key: string) {
  const [i, j] = key.split(',').map(Number) as [number, number]
  const x0 = i * span,
    z0 = j * span,
    w = span + 1
  const positions = new Float32Array(w * w * 3),
    indices = tileIndices
  for (let z = 0; z < w; z++)
    for (let x = 0; x < w; x++)
      positions.set([x + x0, sample(x + x0, z + z0), z + z0], 3 * (z * w + x))
  return { positions, indices, ...tileGrowth(key) }
}
/** The trees and rocks of a tile; the far view uses them without its ground. */
export function tileGrowth(key: string) {
  const [i, j] = key.split(',').map(Number) as [number, number]
  const x0 = i * span,
    z0 = j * span
  const rng = random(7927 * i + 419 * j + 91)
  const trees: { x: number; y: number; z: number; size: number }[] = [],
    rocks: typeof trees = []
  for (let a = 0; a < 110; a++) {
    const x = x0 + 1 + rng() * 48,
      z = z0 + 1 + rng() * 48,
      y = regionHeight(x, z)
    if (reserved(x,z) || y < 0.6 || Math.abs(x - creek(z)) < 3 || Math.abs(x) < 2) continue
    if (a < 24) rocks.push({ x, y, z, size: 0.22 + rng() * 0.78 })
    else if (
      y < 103 &&
      n(x * 0.041, z * 0.041) > -0.28 &&
      !trees.some((p) => Math.hypot(x - p.x, z - p.z) < 3.5)
    )
      trees.push({
        x,
        y,
        z,
        size: (5 + rng() * 8) * (habitat(x, z, y) === 'marsh' ? 0.75 : 1),
      })
  }
  // Newer routes (routes.ts) clear what lies on them without changing the
  // tile's random sequence. Nothing grows or comes to rest on a rock wall.
  return {
    trees: trees.filter((t) =>
      Math.abs(t.x - trail(t.z)) >= 2 && routeDistance(t.x, t.z) >= 2 && uprightness(regionHeight, t.x, t.z) > 0.64,
    ),
    rocks: rocks.filter((r) =>
      Math.abs(r.x - trail(r.z)) >= 1.65 && routeDistance(r.x, r.z) >= 1.65 && uprightness(regionHeight, r.x, r.z) > 0.68,
    ),
  }
}
export type Tile = ReturnType<typeof buildTile>
