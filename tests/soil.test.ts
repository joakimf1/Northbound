import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { creek } from '../src/world/cove.ts'
import { regionTile } from '../src/world/region.ts'
import { bankReach, cragFrom, soilOf, soils, sortSoil } from '../src/world/soil.ts'

const flat = (points: [number, number, number][]) => new T.Float32BufferAttribute(points.flat(), 3)

test('steep triangles are rock, flat ones grass, and the stream has its stones', () => {
  assert.equal(soilOf(flat([[60, 5, 60], [60, 5, 61], [61, 5, 60]]), 0, 1, 2), 'plain')
  assert.equal(soilOf(flat([[60, 5, 60], [60, 5, 61], [61, 6, 60]]), 0, 1, 2), 'crag')
  assert.equal(soilOf(flat([[60, 5, 60], [61, 6, 60], [60, 5, 61]]), 0, 1, 2), 'crag', 'either way round')
  const x = creek(80) + bankReach + 0.2
  assert.equal(soilOf(flat([[x, 9, 80], [x, 9, 81], [x + 1, 9, 80]]), 0, 1, 2), 'stream')
})

test('sorting keeps every triangle of a tile, each with the shader it needs', () => {
  const kinds = new Set<string>()
  for (const key of ['0,2', '2,2', '3,5', '-3,4']) {
    const tile = regionTile(key), g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(tile.positions, 3))
    const into = new Uint16Array(tile.indices.length)
    sortSoil(g, tile.indices, into)
    const triangles = (index: ArrayLike<number>) =>
      Array.from({ length: index.length / 3 }, (_, i) => [index[i * 3], index[i * 3 + 1], index[i * 3 + 2]].join()).sort()
    assert.deepEqual(triangles(into), triangles(tile.indices))
    assert.equal(g.groups.reduce((sum, { count }) => sum + count, 0), into.length)
    const p = g.getAttribute('position'), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), up = new T.Vector3()
    for (const { start, count, materialIndex } of g.groups) {
      const kind = soils[materialIndex!]!
      kinds.add(kind)
      if (kind !== 'plain') continue
      for (let i = start; i < start + count; i += 3) {
        T.Triangle.getNormal(a.fromBufferAttribute(p, into[i]!), b.fromBufferAttribute(p, into[i + 1]!), c.fromBufferAttribute(p, into[i + 2]!), up)
        assert.ok(Math.abs(up.y) >= cragFrom - 1e-6)
        for (const v of [a, b, c]) assert.ok(v.z < 0 || v.z > 360 || Math.abs(v.x - creek(v.z)) >= bankReach)
      }
    }
  }
  assert.ok(kinds.has('plain') && kinds.has('crag'))
})
