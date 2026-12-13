import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface } from '../world/grain.ts'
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
  const geometry: T.BufferGeometry[] = []
  const length = north - south
  const boards = Math.ceil(length / 0.31)
  const step = length / boards
  for (let i = 0; i < boards; i++) {
    geometry.push(new T.BoxGeometry(width, 0.13, step - 0.008)
      .translate(x, y - 0.065, south + step * (i + 0.5)))
  }
  for (const z of [south + 0.25, -21, -17.6, -14.5]) {
    for (const side of [-1, 1]) {
      const px = x + side * (width / 2 - 0.12)
      const foot = height(px, z) - 0.2
      const top = y + 0.48
      geometry.push(new T.CylinderGeometry(0.105, 0.15, top - foot, 9)
        .translate(px, (top + foot) / 2, z))
    }
  }
  // A striped harbour board and stacked freight boxes mark the handover.
  geometry.push(
    new T.BoxGeometry(0.08, 1.45, 0.08).translate(x + 0.93, y + 0.65, south + 1.8),
    new T.BoxGeometry(0.15, 0.3, 0.8).translate(x + 0.93, y + 1.27, south + 1.8),
    new T.BoxGeometry(0.46, 0.38, 0.52).translate(x + 0.8, y + 0.19, south + 2.6),
  )
  const material = new T.MeshStandardMaterial({ ...surface('wood'), color: 0x937457 })
  const pier = new T.Mesh(mergeGeometries(geometry)!, material)
  pier.name = 'East Landing'
  pier.receiveShadow = pier.castShadow = true
  scene.add(pier)
  for (const part of geometry) part.dispose()
  return pier
}
