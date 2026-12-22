import test from 'node:test'
import assert from 'node:assert/strict'
import { shadowRate } from '../src/core/shadow-rate.ts'

test('shadows are redrawn every frame unless the computer is slow', () => {
  const due = shadowRate(), here = { x: 0, z: 0 }
  assert.deepEqual([1, 2, 3].map(() => due(1 / 60, here, true)), [true, true, true])
  const slow = shadowRate()
  assert.deepEqual([1, 2, 3, 4].map(() => slow(0.1, here, true)), [true, false, true, false])
})

test('a new map or a journey is never left without shadows', () => {
  const due = shadowRate()
  assert.ok(due(0.1, { x: 0, z: 0 }, false))
  assert.ok(due(0.1, { x: 0, z: 0 }, false), 'the map was thrown away')
  assert.ok(due(0.1, { x: 40, z: 0 }, true))
  assert.ok(!due(0.1, { x: 40.2, z: 0 }, true))
})
