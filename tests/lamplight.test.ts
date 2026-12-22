import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, PointLight, Scene } from 'three'
import { chooseLamps, lamplight, realLamps } from '../src/core/lamplight.ts'

test('a lamp fades out before another takes its place', () => {
  const lamps = [4, 1, 9, 5].map((off) => ({ off }))
  const [a, b, c] = chooseLamps(lamps, 3)
  assert.deepEqual([a!.lamp.off, b!.lamp.off, c!.lamp.off], [1, 4, 5])
  assert.deepEqual([a!.share, b!.share, c!.share], [1, 1, 1])
  const tied = chooseLamps([{ off: 1 }, { off: 2 }, { off: 6 }, { off: 6 }], 3)
  assert.equal(tied[2]!.share, 0)
  assert.equal(chooseLamps([{ off: 40 }], 3)[0]!.share, 1)
})

test('only lamps in view shine, by a fixed number of real lights', () => {
  const scene = new Scene(), porch = new Group()
  const ahead = new PointLight(0xff8800, 5, 4), behind = new PointLight(0xff8800, 5, 4), hidden = new PointLight(0xff8800, 5, 4)
  ahead.position.z = -10
  behind.position.z = 20
  hidden.position.z = -8
  porch.visible = false
  porch.add(hidden)
  scene.add(ahead, behind, porch)
  const lamps = lamplight(scene), camera = new PerspectiveCamera()
  const lit = () => scene.children.filter((o): o is PointLight => o instanceof PointLight && o.layers.test(camera.layers))
  lamps.update(camera)
  assert.equal(lit().length, realLamps)
  assert.deepEqual(lit().filter((l) => l.intensity > 0).map((l) => l.position.z), [-10])
  porch.visible = true
  lamps.update(camera)
  assert.equal(lit().length, realLamps)
  assert.deepEqual(lit().map((l) => l.position.z), [-8, -10, 0])
})
