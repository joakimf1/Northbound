import { cleared } from './sites.ts'
import { creek, hutDistance, pathDistance, random, type Land } from './cove.ts'
import { spring } from './ecology.ts'
import type { Tile } from './region.ts'

export const localTrees = (land: Land) =>
  land.trees.filter(({ x, z }) => Math.abs(x) < 45 && z > 6 && z < 102)
export const tileSeed = (tile: Tile) =>
  3137 + tile.positions[0]! * 17 + tile.positions[2]! * 53

// Physics and art must agree even when a change in detail hides the ground cover.
export function litter(
  trees: readonly { x: number; z: number }[],
  heightAt: (x: number, z: number) => number,
  seed: number,
) {
  const rng = random(seed)
  const stones = [],
    logs = [],
    stumps = [],
    shrubs = []
  function safe(x: number, z: number, padding: number) {
    return (
      pathDistance(x, z) > 1.35 + padding &&
      !(z > 0 && z < spring && Math.abs(x - creek(z)) < 1.9 + padding) &&
      hutDistance(x, z) > 0.8 + padding &&
      !cleared(x, z, padding) &&
      heightAt(x, z) > 1.1
    )
  }
  for (const tree of trees) {
    if (rng() > 0.67) continue
    const angle = rng() * Math.PI * 2
    const x = tree.x + Math.cos(angle) * (1.3 + rng() * 1.9)
    const z = tree.z + Math.sin(angle) * (1.3 + rng() * 1.9)
    if (!safe(x, z, 0.7)) continue
    const height = heightAt(x, z)
    let largest = stones.length
    for (let i = 0; i < 3; i++) {
      const px = x + (rng() - 0.5) * 1.3,
        pz = z + (rng() - 0.5) * 1.3,
        size = 0.12 + 0.26 * rng()
      stones.push({
        sheltersLeaves: false,
        x: px,
        y: heightAt(px, pz) - size * 0.06,
        z: pz,
        size,
        tilt: 0.23 * rng(),
        yaw: angle + i,
        roll: 0.31 * rng(),
      })
      if (size > stones[largest]!.size) largest = stones.length - 1
    }
    // One planting site for each cluster, without changing the random sequence.
    stones[largest]!.sheltersLeaves = true
    if (rng() > 0.49) {
      shrubs.push({ x, y: height, z, angle })
      continue
    }
    const radius = 0.13 + 0.11 * rng()
    if (rng() < 0.45) {
      const length = 0.24 + 0.26 * rng()
      stumps.push({ x, y: height + length * 0.38, z, angle, radius, length })
    } else {
      const length = 1.45 + 1.25 * rng()
      const dx = Math.cos(angle) * length * 0.5,
        dz = Math.sin(angle) * length * 0.5
      if (!safe(x + dx, z + dz, 0.4) || !safe(x - dx, z - dz, 0.4)) continue
      const low = heightAt(x - dx, z - dz),
        high = heightAt(x + dx, z + dz)
      if (
        Math.abs(high - low) > length * 0.55 ||
        Math.abs(height - (high + low) / 2) > 0.17
      )
        continue
      logs.push({
        x,
        y: (high + low) / 2 + radius * 0.65,
        z,
        dx: 2 * dx,
        dy: high - low,
        dz: 2 * dz,
        radius,
      })
    }
  }
  return { stones, logs, stumps, shrubs }
}
