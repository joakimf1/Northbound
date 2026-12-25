import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { creek } from '../src/world/cove.ts'
import { regionTile } from '../src/world/region.ts'
import { bankReach, bareTops, barer, cragFrom, soilOf, soils, sortSoil } from '../src/world/soil.ts'

/** The kind of one triangle whose corners all share its own slope. */
const kindOf = (points: [number, number, number][]) => {
  const [a, b, c] = points.map((p) => new T.Vector3(...p)) as [T.Vector3, T.Vector3, T.Vector3]
  const up = T.Triangle.getNormal(a, b, c, new T.Vector3())
  if (up.y < 0) up.negate()
  const normals = points.flatMap(() => up.toArray())
  return soilOf(new T.Float32BufferAttribute(points.flat(), 3), new T.Float32BufferAttribute(normals, 3), 0, 1, 2)
}

test('steep triangles are rock, flat ones grass, and the stream has its stones', () => {
  assert.equal(kindOf([[60, 5, 60], [60, 5, 61], [61, 5, 60]]), 'plain')
  assert.equal(kindOf([[60, 5, 60], [60, 5, 61], [61, 6, 60]]), 'crag')
  assert.equal(kindOf([[60, 5, 60], [61, 6, 60], [60, 5, 61]]), 'crag', 'either way round')
  const top = bareTops.to
  assert.equal(kindOf([[60, top, 60], [60, top, 61], [61, top, 60]]), 'crag', 'all of a mountain top')
  const x = creek(80) + bankReach + 0.2
  assert.equal(kindOf([[x, 9, 80], [x, 9, 81], [x + 1, 9, 80]]), 'stream')
})

test('sorting keeps every triangle of a tile, each with the shader it needs', () => {
  const kinds = new Set<string>()
  for (const key of ['0,2', '2,2', '3,5', '-3,4', '10,18', '9,17']) {
    const tile = regionTile(key), g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(tile.positions, 3))
    g.setIndex(new T.BufferAttribute(tile.indices, 1))
    g.computeVertexNormals()
    const into = new Uint16Array(tile.indices.length)
    sortSoil(g, tile.indices, into)
    const triangles = (index: ArrayLike<number>) =>
      Array.from({ length: index.length / 3 }, (_, i) => [index[i * 3], index[i * 3 + 1], index[i * 3 + 2]].join()).sort()
    assert.deepEqual(triangles(into), triangles(tile.indices))
    assert.equal(g.groups.reduce((sum, { count }) => sum + count, 0), into.length)
    const p = g.getAttribute('position'), normal = g.getAttribute('normal'), v = new T.Vector3()
    for (const { start, count, materialIndex } of g.groups) {
      const kind = soils[materialIndex!]!
      kinds.add(kind)
      if (kind !== 'plain') continue
      // No pixel of these can be steep enough to be rock (seasons.ts).
      for (let i = start; i < start + count; i++) {
        v.fromBufferAttribute(p, into[i]!)
        assert.ok(normal.getY(into[i]!) >= cragFrom + barer(v.y))
        assert.ok(v.z < 0 || v.z > 360 || Math.abs(v.x - creek(v.z)) >= bankReach)
      }
    }
  }
  assert.ok(kinds.has('plain') && kinds.has('crag'))
})
