import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor, type Command } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { createLand, pathDistance } from '../src/world/cove.ts'
import { regionHeight } from '../src/world/region.ts'
import {
  coastPath,
  fallsLedge,
  fallsSpur,
  mound,
  moundRise,
  routeDistance,
  shipStones,
} from '../src/world/routes.ts'

await RAPIER.init()
const land = createLand()
const walk = (x: number, z: number): Command => ({
  x,
  z,
  pace: 'walk',
  jump: false,
})

function walkTo(motor: Motor, x: number, z: number, steps = 1500) {
  for (let i = 0; i < steps; i++) {
    const dx = x - motor.current.x,
      dz = z - motor.current.z,
      d = Math.hypot(dx, dz)
    if (d < 0.2) return true
    motor.step(STEP, walk(dx / d, dz / d))
  }
  return Math.hypot(x - motor.current.x, z - motor.current.z) < 0.2
}

test('the newer routes are part of pathDistance and keep trees and rocks off', () => {
  for (const [x, z] of [...coastPath, ...fallsSpur])
    assert.ok(pathDistance(x, z) < 0.01 || routeDistance(x, z) < 0.01)
  for (const t of land.trees) assert.ok(routeDistance(t.x, t.z) >= 2.05)
  for (const r of land.rocks) assert.ok(routeDistance(r.x, r.z) >= 1.95)
})

test('the mound rises as a dome and the ship setting closes into a ring', () => {
  assert.ok(Math.abs(moundRise(mound.x, mound.z) - mound.height) < 1e-9)
  assert.equal(moundRise(mound.x + mound.radius, mound.z), 0)
  const stones = shipStones()
  let longest = 0
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i]!,
      b = stones[(i + 1) % stones.length]!
    longest = Math.max(longest, Math.hypot(a.x - b.x, a.z - b.z))
  }
  assert.ok(longest < 3.2, 'gap ' + longest)
  const tallest = Math.max(...stones.map((s) => s.h))
  assert.ok(tallest > 2 && stones.every((s) => s.h >= 0.7))
})

test('the traveller walks the coast path from the hall to the mound', () => {
  const motor = new Motor(land)
  const [sx, sz] = coastPath[0]!
  motor.reset({ x: sx, z: sz }, land.height(sx, sz))
  for (const [x, z] of coastPath.slice(1))
    assert.ok(walkTo(motor, x, z), `cannot walk to ${x},${z}`)
  assert.ok(motor.current.y > 18, 'up on the bluff: ' + motor.current.y)
  motor.dispose()
})

test('the falls ledge is a slab to stand on above the drop', () => {
  const motor = new Motor(land)
  motor.reset(
    { x: fallsLedge.x, z: fallsLedge.z },
    regionHeight(fallsLedge.x, fallsLedge.z) + 0.3,
  )
  for (let i = 0; i < 90; i++) motor.step(STEP, walk(0, 0))
  const top = regionHeight(fallsLedge.x, fallsLedge.z) + 0.12
  assert.ok(
    Math.abs(motor.current.y - top) < 0.08,
    `${motor.current.y} vs ${top}`,
  )
  assert.ok(regionHeight(fallsLedge.x, fallsLedge.z - 3) < top - 2.5)
  motor.dispose()
})
