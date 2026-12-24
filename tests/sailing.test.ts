import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STEP } from '../src/core/clock.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import {
  sailDrive,
  sailingBerth,
  sailingBoatId,
  sailingLanding,
  sailingTrip,
  sailingWater,
} from '../src/seafaring/sailing-trip.ts'
import { landGrid } from '../src/world/cove.ts'
import { deck } from '../src/world/course.ts'

const { height } = landGrid()
const run = (boat: ReturnType<typeof sailingTrip>, ticks: number, pull = 0, steer = 0) => {
  for (let i = 0; i < ticks; i++) boat.step(STEP, pull, steer, 1.2)
}

test('rows off the pier, sails downwind and can row back to the berth', () => {
  assert.ok(sailingWater(height, sailingBerth))
  assert.equal(sailingWater(height, { ...sailingBerth, x: 0 }), false)
  assert.equal(sailingWater(height, { ...sailingBerth, z: 2 }), false)
  const game = newGame()
  const boat = sailingTrip(game, height)
  boat.interact()
  assert.equal(boat.aboard, true)
  run(boat, 100, 1)
  const underOars = boat.sample(1)
  assert.ok(underOars.z < sailingBerth.z - 1.4)
  boat.toggleSail()
  run(boat, 120)
  assert.ok(boat.sample(1).z < underOars.z - 2.5)
  assert.ok(boat.speed > 1)
  assert.equal(boat.interact(), undefined)
  boat.toggleSail()
  for (let i = 0; i < 600 && boat.sample(1).z < sailingBerth.z - 0.55; i++) run(boat, 1, -1)
  run(boat, 120)
  boat.interact()
  assert.equal(boat.aboard, false)
  assert.deepEqual(boat.sample(1), sailingBerth)
  boat.save()
  assert.equal(game.deltas.get(sailingBoatId), undefined)
})

test('wind angle and weather strength affect drive, with no drive into a headwind', () => {
  assert.ok(sailDrive(0, 1.6) > sailDrive(0, 0.6))
  assert.ok(sailDrive(0, 1.2) > sailDrive(Math.PI / 2, 1.2))
  assert.equal(sailDrive(Math.PI, 2.9), 0)
})

test('the coastal boat resumes in place and rejects invalid occupied saves', () => {
  const game = newGame()
  const boat = sailingTrip(game, height)
  boat.interact()
  boat.toggleSail()
  run(boat, 250)
  boat.save()
  const ashore = {
    position: [sailingLanding.x, deck, sailingLanding.z] as [number, number, number],
    facing: 0,
  }
  const resumed = newGame()
  assert.deepEqual(load(resumed, snapshot(game, ashore, 'manual-1', 'Sailing')), ashore)
  const restored = sailingTrip(resumed, height)
  restored.restore(resumed.deltas.get(sailingBoatId))
  assert.equal(restored.aboard, true)
  assert.equal(restored.sail, true)
  assert.equal(restored.speed, 0)
  assert.deepEqual(restored.sample(1), boat.sample(1))
  for (const bad of [[0, -4, 0, 1], [NaN, -20, 0, 0], [10, -20, 0, 2], [3, -20, 0]]) {
    restored.restore(bad)
    assert.equal(restored.aboard, false)
    assert.deepEqual(restored.sample(1), sailingBerth)
  }
})

test('steering changes heading in open water and the boat stays in the cove', () => {
  const boat = sailingTrip(newGame(), height)
  boat.restore([2.63, -22, 0, 0])
  run(boat, 50, 1, -1)
  assert.ok(boat.sample(1).yaw > 0.45)
  assert.ok(boat.sample(1).x < 2.4)
  run(boat, 6000, 1)
  const edge = boat.sample(1)
  assert.ok(Math.hypot(edge.x - sailingBerth.x, edge.z - sailingBerth.z) <= 100)
  assert.ok(sailingWater(height, edge))
  assert.equal(boat.speed, 0)
})
