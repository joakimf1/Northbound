import type * as T from 'three'
import { crafted } from '../world/craft.ts'
import { coil, crate, harbourBoard, jetty } from '../world/jetty.ts'
import { eastPier } from './crossing-layout.ts'
import type { Land } from '../world/cove.ts'

// The rendered deck and the extra triangles in the outdoor motor use the
// same dimensions. Outdoor terrain queries still return the original seabed.
export function withEastDeck(land: Land): Land {
  const { x, width, south, north, y } = eastPier
  const base = land.positions.length / 3
  const positions = new Float32Array(land.positions.length + 12)
  positions.set(land.positions)
  positions.set([
    x - width / 2, y, south, x + width / 2, y, south,
    x - width / 2, y, north, x + width / 2, y, north,
  ], land.positions.length)
  const indices = new Uint32Array(land.indices.length + 6)
  indices.set(land.indices)
  indices.set([base, base + 2, base + 1, base + 1, base + 2, base + 3], land.indices.length)
  return { ...land, positions, indices }
}

export function eastLandingView(scene: T.Scene, height: Land['height']) {
  const { x, width, south, north, y } = eastPier
  const pier = crafted(5403, (j) => {
    jetty(j, { x, width, south, north, top: y, piles: [south + 0.25, -21, -17.6, -14.5], spread: width / 2 - 0.12, rise: 0.48, roped: true }, height)
    // The harbour board and freight that waits for the ferry.
    harbourBoard(j, x + 0.98, y, south + 1.8)
    crate(j, x + 0.8, y, south + 2.6, 0.46, 0.38, 0.52)
    crate(j, x + 0.82, y + 0.4, south + 2.62, 0.36, 0.26, 0.4)
    j.barrel(x + 0.84, y, south + 3.35, 0.62, 0.24)
    coil(j, x - 0.8, y, south + 1.3)
  }, { name: 'East Landing' })
  scene.add(pier)
  return pier
}
