import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Vector3 } from 'three'
import { createLand } from '../src/world/cove.ts'
import { ground } from '../src/world/landscape.ts'

test('terrain patches preserve every collision triangle and enclose their vertices', () => {
  const land = createLand(),
    terrain = ground(land)
  const point = new Vector3(),
    seen = new Set<number>()
  for (const tile of terrain.children) {
    assert.ok(tile instanceof Mesh)
    const g = tile.geometry,
      index = g.index.array
    assert.equal(g.attributes.position.array, land.positions)
    for (let i = 0; i < index.length; i += 6) {
      const corner = index[i]
      assert.ok(!seen.has(corner))
      seen.add(corner)
      const base =
        6 * (corner - Math.floor(corner / Math.sqrt(land.positions.length / 3)))
      for (let k = 0; k < 6; k++) {
        assert.equal(index[i + k], land.indices[base + k])
        point.fromBufferAttribute(g.attributes.position, index[i + k])
        assert.ok(g.boundingSphere.distanceToPoint(point) < 1e-6)
      }
    }
  }
  assert.equal(seen.size * 6, land.indices.length)
})
