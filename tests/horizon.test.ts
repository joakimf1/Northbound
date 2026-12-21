import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Group, Object3D } from 'three'
import { air, airAmount, setAir } from '../src/world/air.ts'
import { farTile } from '../src/world/horizon.ts'
import { cardStride } from '../src/world/tree-cards.ts'
import { followSkyline } from '../src/world/mountains.ts'
import { regionTile, sample, span } from '../src/world/region.ts'

const clear = {
  daylight: 1, warmth: 0, direct: 1, moonlight: 0, cloud: 0, mist: 0, dawn: 0,
}
const up = new Object3D().up.clone()

test('air hides more with distance, less over the hills, and most in mist', () => {
  setAir(clear, up)
  const at = (z: number, y = 0, eye = 2) => airAmount({ x: 0, y, z }, eye)
  assert.equal(at(0), 0)
  assert.ok(at(40) < 0.1, 'the village is clear')
  assert.ok(at(165) > 0.2 && at(165) < 0.45, 'the streamed edge is still seen')
  assert.ok(at(620) > 0.7, 'the far edge is mostly haze')
  assert.ok(at(620, 300) < at(620), 'peaks stand out above the haze')
  assert.ok(at(620, 0, 90) < at(620), 'a viewpoint sees further')
  const open = at(60)
  setAir({ ...clear, mist: 1 }, up)
  assert.ok(at(60) > open * 3)
})

test('the haze is dark at night and warm toward a low sun', () => {
  const noon = setAir(clear, up).clone()
  const night = setAir({ ...clear, daylight: 0, direct: 0 }, up).clone()
  assert.ok(night.g < noon.g * 0.2)
  setAir({ ...clear, warmth: 1 }, up)
  const [r, , b] = air.airGlow.value as unknown as [number, number, number]
  assert.ok(r > b * 2)
})

test('far tiles follow the real ground and grow the same trees', () => {
  const white = (_x: number, _z: number, _y: number, _up: number, c: Color) => c.setRGB(1, 1, 1)
  const far = farTile('0,4', white)!
  const near = regionTile('0,4')
  for (let i = 0; i < 36; i++) {
    const [x, y, z] = far.position.slice(i * 3, i * 3 + 3) as unknown as [number, number, number]
    assert.ok(Math.abs(y - sample(x, z)) < 1e-3)
  }
  // The skirt hangs below the rim it closes.
  assert.ok(far.position[36 * 3 + 1]! < far.position[1]! - 1)
  assert.equal(far.cards.length, near.trees.length * cardStride)
  near.trees.forEach((t, i) => {
    assert.ok(Math.abs(far.cards[i * cardStride]! - t.x) < 1e-3)
    assert.ok(Math.abs(far.cards[i * cardStride + 2]! - t.z) < 1e-3)
  })
  assert.ok(near.trees.every((t) => t.x >= 0 && t.x <= span))
  assert.equal(farTile('0,-20', white), undefined, 'open sea has no ground')
})

test('the far shore stays behind the fjord when walking inland', () => {
  const backdrop = new Group(),
    shore = new Group()
  shore.name = 'skyline:opposite'
  backdrop.scale.setScalar(3)
  backdrop.add(shore)
  const z = () => (backdrop.updateMatrixWorld(true), shore.matrixWorld.elements[14]!)
  followSkyline(backdrop, { x: 12, z: -80 })
  assert.equal(z(), -80)
  followSkyline(backdrop, { x: 12, z: 500 })
  assert.ok(Math.abs(z()) < 1e-6)
  assert.equal(backdrop.position.z, 500)
})
