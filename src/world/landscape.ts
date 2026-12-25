import { cartTracks } from './cart-tracks.ts'
import { house, shed } from './homestead-layout.ts'
import { dwellings } from './ravnhavn-layout.ts'
export { stream } from './watercourse.ts'
import { coveSurface, trackMask } from './route-surface.ts'
import { soilSet, sortSoil } from './soil.ts'
import { late } from '../core/draw-order.ts'
import { projectGround } from './grain.ts'
import * as T from 'three'
import {
  creek,
  n,
  pathDistance,
  random,
  smooth,
  type Land,
} from './cove.ts'

export function ground(land: Land) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(land.positions, 3))
  geometry.setIndex(new T.BufferAttribute(land.indices, 1))
  geometry.computeVertexNormals()
  cartTracks(geometry)
  const colors = [],
    rng = random(713)
  const p = geometry.attributes.position!,
    normal = geometry.attributes.normal!
  const grass = new T.Color(0x435e41),
    straw = new T.Color(0x99a154),
    soil = new T.Color(0x745a43),
    stone = new T.Color(0x665755),
    yard = new T.Color(0x686047),
    tidal = new T.Color(0x6e6a5b),
    skirting = new T.Color(0x463b2b)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    const c = grass.clone().lerp(straw, smooth(0.36 + n(x * 0.12, z * 0.14)))
    c.lerp(stone, smooth((0.95 - normal.getY(i)) * 4))
    const lane = pathDistance(x, z)
    const width = 0.76 - rng() * 0.43
    c.lerp(soil, 1 - smooth((lane - width) / 0.88))
    if (x > -26 && x < 11 && z > 1 && z < 73) {
      let outside = Infinity
      for (const house of dwellings) {
        const dx = Math.max(0, Math.abs(x - house.x) - house.w / 2)
        const dz = Math.max(0, Math.abs(z - house.z) - house.d / 2)
        outside = Math.min(outside, Math.hypot(dx, dz))
      }
      c.lerp(yard, (1 - smooth(outside / 1.45)) * 0.72)
      c.lerp(tidal, (1 - smooth((y - 0.15) / 1.18)) * 0.62)
    }
    if (x > -15 && x < 1 && z > 61 && z < 73)
      for (const plot of [house, shed]) {
        const edge = Math.max(
          Math.abs(x - plot.x) - plot.w / 2,
          Math.abs(z - plot.z) - plot.d / 2,
        )
        c.lerp(skirting, (1 - smooth(edge / 0.92)) * 0.58)
      }
    c.lerp(stone, 1 - smooth((Math.abs(x - creek(z)) - 1.1) / 1.14))
    c.lerp(new T.Color(0xa0916e), 1 - smooth((y - 0.16) / 0.62))
    c.multiplyScalar(0.7 + 0.24 * rng() + 0.4 * n(x * 0.4, z * 0.4))
    colors.push(...c.toArray())
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  projectGround(geometry)
  const tracks = trackMask()
  const materials = soilSet((kind) => coveSurface(kind, tracks))
  const group = new T.Group()
  const side = Math.sqrt(p.count) - 1
  const span = 75
  // Share all vertex attributes. Only the index buffer and the culling
  // bounds vary between patches, preserving the original terrain seams.
  const point = new T.Vector3()
  for (let z = 0; z < side; z += span)
    for (let x = 0; x < side; x += span) {
      const tile = new T.BufferGeometry()
      for (const [name, attr] of Object.entries(geometry.attributes))
        tile.setAttribute(name, attr)
      const indices: number[] = [],
        box = new T.Box3()
      const end = Math.min(side, x + span)
      for (let row = z; row <= Math.min(side, z + span); row++) {
        for (let column = x; column <= end; column++)
          box.expandByPoint(
            point.fromBufferAttribute(p, row * (side + 1) + column),
          )
        if (row < Math.min(side, z + span))
          indices.push(
            ...land.indices.subarray(
              6 * (row * side + x),
              6 * (row * side + end),
            ),
          )
      }
      const sorted: number[] = []
      sortSoil(tile, indices, sorted, 0, 6)
      tile.setIndex(sorted)
      tile.boundingBox = box
      tile.boundingSphere = box.getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(tile, materials)
      mesh.renderOrder = late.ground
      mesh.receiveShadow = true
      group.add(mesh)
    }
  return group
}
