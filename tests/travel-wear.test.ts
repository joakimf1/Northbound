import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector4 } from 'three'
import { exposure } from '../src/character/travel-wear.ts'
import { clothMotion } from '../src/character/cloth-motion.ts'

test('walking leaves soil, immersion washes it away and the hem dries slowly', () => {
  const state = new Vector4(0, 0, 0, 0)
  exposure(state, 10, 0, 0, true, 0, false)
  assert.equal(state.z, 0)
  exposure(state, 10, 0.9, 0, true, 4, false)
  assert.ok(state.z > 0.6 && state.x > 0.8 && state.w > 0.5)
  exposure(state, 4, 0, 0.4, false, 1, false)
  assert.ok(state.z < 0.05 && state.y === 0.4)
  exposure(state, 6, 0, 0, false, 0, false)
  assert.ok(state.y > 0.3 && state.y < 0.4 && state.w < 0.1)
  exposure(state, 240, 0, 0, false, 0, false)
  assert.ok(state.x < 0.01 && state.y < 0.01)
})

test('a soaked cloak reacts less to gusts and stays pinned at the shoulders', () => {
  const pose = { yaw: 0.8, forward: 0, side: 0, turn: 0, vy: 0 }
  const hem = [0, 1].map((wet) => {
    const cloth = clothMotion(12)
    for (let i = 0; i < 180; i++) cloth.advance(1 / 60, pose, 2, 0, wet)
    assert.equal(cloth.pitch[0], 0)
    return cloth.pitch[12]!
  })
  assert.ok(hem[1]! > 0 && hem[1]! < hem[0]! * 0.75)
})
