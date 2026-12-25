import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { cameraReach, blocksCamera, coversTraveller, pillarGap } from '../src/character/camera-clearance.ts'

const radius = 0.28
const npc = { x: 0, y: 0, z: 0, stature: 1.8 }

test('gap is measured to the capsule surface, caps included', () => {
  assert.ok(
    Math.abs(pillarGap({ x: 1, y: 1, z: 0 }, npc, radius) - 0.72) < 1e-9,
  )
  // Above the head: from the top cap's centre at 1.52 m.
  assert.ok(
    Math.abs(pillarGap({ x: 0, y: 2.52, z: 0 }, npc, radius) - 0.72) < 1e-9,
  )
  // Inside: negative.
  assert.ok(pillarGap({ x: 0.1, y: 1, z: 0 }, npc, radius) < 0)
})

test('a camera inside or just outside a resident is blocked', () => {
  assert.equal(blocksCamera({ x: 0.1, y: 1.4, z: 0 }, npc, radius), true)
  assert.equal(blocksCamera({ x: 0.5, y: 1.4, z: 0 }, npc, radius), true)
})

test('a camera clear of the resident, or above it, is not blocked', () => {
  assert.equal(blocksCamera({ x: 0.7, y: 1.4, z: 0 }, npc, radius), false)
  assert.equal(blocksCamera({ x: 0, y: 2.4, z: 0 }, npc, radius), false)
  assert.equal(blocksCamera({ x: 0, y: 1.4, z: -3 }, npc, radius), false)
})

test('camera shortens immediately and waits at a doorway before extending', () => {
  const reach = cameraReach()
  assert.equal(reach(4, 4, 1 / 60, true), 4)
  assert.equal(reach(4, 1, 1 / 60), 1)
  assert.equal(reach(4, 4, 1 / 30), 1)
  assert.equal(reach(4, .9, 1 / 60), .9)
  assert.equal(reach(4, 4, 1 / 30), .9)
  const eased = reach(4, 4, .11)
  assert.ok(eased > .9 && eased < 4)
  assert.equal(reach(2, 2, 1 / 60, true), 2)
})

test('someone right before the camera is hidden only while they cover the traveller', () => {
  const eye = { x: 0, y: 1.9, z: 4 }, traveller = { x: 0, y: 0, z: 0 }
  const at = (x: number, z: number) => coversTraveller(eye, traveller, { x, y: 0, z, stature: 1.8 }, 0.28)
  assert.equal(at(0, 2.8), true, 'a foe who came round behind')
  assert.equal(at(0.7, 2.8), false, 'one to the side')
  assert.equal(at(0, 1.2), false, 'one well away from the camera')
  assert.equal(at(0, 4.6), false, 'one behind the camera')
})
