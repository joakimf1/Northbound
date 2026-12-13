import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { clearDistance } from '../src/character/camera-clearance.ts'

const radius = 0.28
const npc = { x: 0, y: 0, z: -3, stature: 1.8 }
// A boom from the traveller's shoulder, pointing straight back (+Z) at 1.4 m.
const back = { x: 0, y: 0, z: 1 }

test('an open boom keeps its full length', () => {
  assert.equal(
    clearDistance({ x: 0, y: 1.4, z: 0 }, back, 3.8, [], radius),
    3.8,
  )
  assert.equal(
    clearDistance({ x: 5, y: 1.4, z: 0 }, back, 3.8, [npc], radius),
    3.8,
  )
})

test('the boom stops in front of a resident standing behind the traveller', () => {
  // The resident is behind the camera line: traveller at z -1.5 facing away,
  // boom running toward +Z would clear; the boom toward -Z meets the resident.
  const toward = { x: 0, y: 0, z: -1 }
  const d = clearDistance({ x: 0, y: 1.4, z: 0 }, toward, 3.8, [npc], radius)
  // Contact at 3 - radius - margin = 2.32 m, give or take the step.
  assert.ok(d > 2.2 && d < 2.35, 'stopped at ' + d)
  // The ball at the stopped distance is clear of the capsule.
  const gapNow = Math.hypot(0, 1.4 - 1.4, -3 - -d) - radius
  assert.ok(gapNow >= 0.4 - 0.05)
})

test('a boom that passes over a resident head is not blocked', () => {
  const over = { x: 0, y: 1, z: 0 }
  void over
  const high = { x: 0, y: 3.2, z: 0 }
  const toward = { x: 0, y: 0, z: -1 }
  assert.equal(clearDistance(high, toward, 3.8, [npc], radius), 3.8)
})

test('a resident beside the boom beyond the margin is ignored', () => {
  const beside = { ...npc, x: 0.9 }
  assert.equal(
    clearDistance(
      { x: 0, y: 1.4, z: 0 },
      { x: 0, y: 0, z: -1 },
      3.8,
      [beside],
      radius,
    ),
    3.8,
  )
})

test('a resident already touching the origin is ignored', () => {
  const close = { x: 0.4, y: 0, z: 0, stature: 1.8 }
  assert.equal(
    clearDistance({ x: 0, y: 1.4, z: 0 }, back, 3.8, [close], radius),
    3.8,
  )
})

test('the nearest of several residents limits the boom', () => {
  const far = { ...npc, z: -3.2 }
  const near = { ...npc, z: -1.5 }
  const toward = { x: 0, y: 0, z: -1 }
  const d = clearDistance(
    { x: 0, y: 1.4, z: 0 },
    toward,
    3.8,
    [far, near],
    radius,
  )
  assert.ok(d < 1.1, 'stopped at ' + d)
})
