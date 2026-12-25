import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three'
import { creek, hut, pathDistance } from '../src/world/cove.ts'
import { fellCover } from '../src/world/ecology.ts'
import { sites } from '../src/world/hrafnfjord.ts'
import { nearby } from '../src/world/nearby.ts'
import { wornGround } from '../src/world/outpost-ground.ts'
import { sample } from '../src/world/region.ts'
import { routeDistance } from '../src/world/routes.ts'
import { bareTops } from '../src/world/soil.ts'
import { patch, tuftAt, turfPatch } from '../src/world/turf.ts'
import { waterPixels } from '../src/world/water-maps.ts'

test('scattered details draw only around the viewer and keep their colours', () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 100)
  for (let i = 0; i < 100; i++) {
    mesh.setMatrixAt(i, new Matrix4().setPosition(i, 0, 0))
    mesh.setColorAt(i, new Color(i / 100, 0, 0))
  }
  const field = nearby(mesh, 10)
  field.update(50, 0)
  assert.equal(mesh.count, 19)
  const at = new Matrix4(),
    colour = new Color()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, at)
    mesh.getColorAt(i, colour)
    assert.ok(Math.abs(at.elements[12]! - 50) < 10)
    assert.ok(Math.abs(colour.r - at.elements[12]! / 100) < 1e-6)
  }
  field.update(500, 0)
  assert.equal(mesh.visible, false)
  field.update(0, 0)
  assert.equal(mesh.count, 10)
})

test('a stone is always drawn in exactly one level of detail', () => {
  const edges = [[0, 4.5], [4.5, 12], [12, 58]] as const
  const meshes = edges.map(() => new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 81))
  for (const mesh of meshes)
    for (let i = 0; i < 81; i++) mesh.setMatrixAt(i, new Matrix4().setPosition(i / 2 - 20, 0, 0))
  const fields = meshes.map((mesh, i) => nearby(mesh, edges[i]![1], edges[i]![0]))
  for (let x = -20; x <= 20; x += 0.23) {
    for (const field of fields) field.update(x, 0)
    assert.equal(meshes.reduce((sum, mesh) => sum + mesh.count, 0), 81, `at ${x.toFixed(2)}`)
  }
})

test('grass keeps to open ground: not in water, on paths or under roofs', () => {
  assert.equal(tuftAt(40, 60, 0.2, 1, 0.5), undefined, 'tide line')
  assert.equal(tuftAt(creek(50), 50, 5, 1, 0.5), undefined, 'stream')
  assert.equal(tuftAt(hut.x, hut.z, 2, 1, 0.5), undefined, 'house')
  assert.equal(tuftAt(60, 60, 9, 0.5, 0.5), undefined, 'cliff')
  let grown = 0
  for (let i = 0; i < 400; i++) {
    const x = -20 + (i % 20) * 2,
      z = 10 + Math.floor(i / 20) * 2
    if (tuftAt(x, z, sample(x, z), 1, (i * 0.37) % 1)) {
      grown++
      assert.ok(pathDistance(x, z) >= 0.72)
    }
  }
  assert.ok(grown > 120, String(grown))
})

test('a stop is trodden bare in the middle and grown over at its edge', () => {
  for (const { x, z, kind } of sites) {
    assert.equal(wornGround(x, z), 1, kind)
    for (let r = 0.05; r < 1; r += 0.1) assert.equal(tuftAt(x, z, 60, 1, r), undefined, kind)
    for (let a = 0; a < 6.28; a += 0.2) assert.equal(wornGround(x + 5.99 * Math.cos(a), z + 5.99 * Math.sin(a)), 0, `${kind}: no seam at the edge`)
  }
})

test('heath and gravel share the fell, and nothing grows on the bare tops', () => {
  const grown = { bare: 0, heath: 0 }, spots = { bare: 0, heath: 0 }
  for (let x = 440; x < 560; x++) for (let z = 800; z < 960; z++) {
    const y = sample(x, z), cover = fellCover(x, z)
    assert.ok(cover >= 0 && cover <= 1)
    if (y < 94 || y > 118 || routeDistance(x, z) < 3 || (cover > 0.05 && cover < 0.95)) continue
    const where = cover > 0.5 ? 'heath' : 'bare'
    spots[where]++
    if (tuftAt(x, z, y, 1, (x * 0.37 + z * 0.61) % 1)) grown[where]++
  }
  assert.ok(spots.bare > 100 && spots.heath > 100, JSON.stringify(spots))
  assert.ok(grown.heath / spots.heath > 0.7, JSON.stringify({ grown, spots }))
  assert.ok(grown.bare / spots.bare < 0.2, JSON.stringify({ grown, spots }))
  for (let r = 0.02; r < 1; r += 0.05) assert.equal(tuftAt(500, 900, bareTops.to + 3, 1, r), undefined)
})

test('a patch of grass stands on the ground it grows from', () => {
  const { matrix, tone } = turfPatch(-3, 9)
  assert.deepEqual(turfPatch(-3, 9).matrix, matrix)
  let tufts = 0
  for (let i = 0; i < matrix.length; i += 16) {
    if (!matrix[i + 15]) continue
    tufts++
    const [x, y, z] = [matrix[i + 12]!, matrix[i + 13]!, matrix[i + 14]!]
    assert.ok(x >= -3 * patch && x <= -2 * patch && z >= 9 * patch && z <= 10 * patch)
    assert.ok(Math.abs(y - sample(x, z)) < 0.6)
    assert.ok(tone[(i / 16) * 3 + 1]! > 0)
  }
  assert.ok(tufts > 60, String(tufts))
})

test('the running-water texture tiles without a seam', () => {
  const size = 64
  const p = waterPixels(size)
  const at = (x: number, y: number, c: number) => p[(((y + size) % size) * size + ((x + size) % size)) * 4 + c]!
  for (let c = 0; c < 4; c++) {
    let across = 0,
      inside = 0
    for (let y = 0; y < size; y++) {
      across += Math.abs(at(0, y, c) - at(-1, y, c))
      inside += Math.abs(at(32, y, c) - at(31, y, c))
    }
    assert.ok(across < inside * 2.2 + 200, `channel ${c}: ${across} / ${inside}`)
  }
})
