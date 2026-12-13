import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor, type Command } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { createLand, pathDistance } from '../src/world/cove.ts'
import {
  hall,
  hallBenches,
  hallBridge,
  hallDoors,
  hallHearth,
  hallLane,
  hallPosts,
  hallWalls,
  insideHall,
} from '../src/world/hall-layout.ts'
import { dwellings } from '../src/world/ravnhavn-layout.ts'

await RAPIER.init()
const land = createLand()
const walk = (x: number, z: number): Command => ({
  x,
  z,
  pace: 'walk',
  jump: false,
})

function walkTo(motor: Motor, x: number, z: number) {
  for (let i = 0; i < 600; i++) {
    const dx = x - motor.current.x,
      dz = z - motor.current.z,
      distance = Math.hypot(dx, dz)
    if (distance < 0.15) return true
    motor.step(STEP, walk(dx / distance, dz / distance))
  }
  return Math.hypot(x - motor.current.x, z - motor.current.z) < 0.15
}

test('the hall pad is level and free of trees and rocks', () => {
  for (let x = hall.x - hall.w / 2; x <= hall.x + hall.w / 2; x += 1)
    for (let z = hall.z - hall.d / 2; z <= hall.z + hall.d / 2; z += 1)
      assert.ok(Math.abs(land.height(x, z) - (hall.floor - 0.04)) < 0.03)
  const near = (t: { x: number; z: number }, m: number) =>
    Math.abs(t.x - hall.x) < hall.w / 2 + m &&
    Math.abs(t.z - hall.z) < hall.d / 2 + m
  assert.equal(land.trees.filter((t) => near(t, 1)).length, 0)
  assert.equal(land.rocks.filter((r) => near(r, 0.5 + r.size * 0.5)).length, 0)
})

test('the walls leave both doorways open and close everything else', () => {
  const walls = hallWalls()
  const blocked = (x: number, z: number) =>
    walls.some(
      (w) => Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2,
    )
  assert.equal(blocked(hallDoors.west.x + 0.1, hallDoors.west.z), false)
  assert.equal(blocked(hallDoors.south.x, hallDoors.south.z + 0.1), false)
  assert.equal(blocked(hall.x + hall.w / 2 - 0.1, hall.z), true)
  assert.equal(blocked(hall.x - 5, hall.z + hall.d / 2 - 0.1), true)
  assert.equal(blocked(hall.x - 5, hall.z - hall.d / 2 + 0.1), true)
})

test('benches, posts and hearth leave an aisle on both sides of the fire', () => {
  for (const side of [-1, 1]) {
    const bench = hallBenches.find((b) => Math.sign(b.z - hall.z) === side)!
    const benchEdge = Math.abs(bench.z - hall.z) - bench.d / 2
    const fireEdge = hallHearth.d / 2
    assert.ok(benchEdge - fireEdge > 1.5, 'aisle ' + (benchEdge - fireEdge))
  }
  for (const post of hallPosts) {
    assert.ok(Math.abs(post.z - hall.z) > hallHearth.d / 2 + 1)
    assert.ok(insideHall(post.x, post.z) > 0.99)
  }
})

test('the lane and bridge reach the west door clear of the dwellings', () => {
  const [, , , door] = hallLane
  assert.ok(Math.abs(door![0] - hallDoors.west.x) < 0.5)
  assert.ok(pathDistance(hallBridge.x, hallBridge.z) < 0.2)
  for (const d of dwellings)
    for (const [x, z] of hallLane)
      assert.ok(
        Math.abs(x - d.x) > d.w / 2 + 1 || Math.abs(z - d.z) > d.d / 2 + 1,
      )
})

test('the traveller walks from the market over the bridge into the hall and out', () => {
  const motor = new Motor(land)
  motor.reset({ x: 4.6, z: 13.4 }, land.height(4.6, 13.4))
  const route = [
    ...hallLane.slice(1),
    [hall.x - 4, hall.z - 2.2],
    [hallDoors.south.x, hall.z - 2.2],
    [hallDoors.south.x, hall.z - hall.d / 2 - 1.2],
  ] as const
  for (const [x, z] of route)
    assert.ok(walkTo(motor, x, z), `cannot walk to ${x},${z}`)
  // Standing on the floor inside, not on the terrain beneath it.
  motor.reset({ x: hall.x - 4, z: hall.z - 2.2 }, hall.floor)
  for (let i = 0; i < 30; i++) motor.step(STEP, walk(0, 0))
  assert.ok(
    Math.abs(motor.current.y - hall.floor) < 0.06,
    String(motor.current.y),
  )
  motor.dispose()
})

test('the hearth and benches block the traveller', () => {
  const motor = new Motor(land)
  motor.reset({ x: hall.x, z: hall.z - 2.2 }, hall.floor)
  for (let i = 0; i < 200; i++) motor.step(STEP, walk(0, 1))
  assert.ok(motor.current.z < hallHearth.z - hallHearth.d / 2)
  motor.reset({ x: hall.x, z: hall.z + 1.6 }, hall.floor)
  for (let i = 0; i < 200; i++) motor.step(STEP, walk(0, 1))
  const bench = hallBenches.find((b) => b.z > hall.z)!
  assert.ok(motor.current.z < bench.z - bench.d / 2)
  motor.dispose()
})
