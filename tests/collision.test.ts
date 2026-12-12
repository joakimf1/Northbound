import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import {
  Motor,
  residentRadius,
  type Command,
  type ResidentBody,
} from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { deck, spawn } from '../src/world/course.ts'
import { createLand } from '../src/world/cove.ts'
import { residents } from '../src/world/roster.ts'

await RAPIER.init()
const capsule = 0.305
const jog = (x: number, z: number): Command => ({
  x,
  z,
  pace: 'jog',
  jump: false,
})
const stander = (x: number, z: number): ResidentBody => ({
  id: 'test:npc/a',
  x,
  y: deck,
  z,
  stature: 1.8,
})

test('a resident blocks the traveller without lifting or jitter', () => {
  const m = new Motor()
  m.reset(spawn)
  m.setResidents([stander(0, 1)])
  const heights: number[] = []
  const zs: number[] = []
  for (let i = 0; i < 90; i++) {
    m.step(STEP, jog(0, -1))
    heights.push(m.current.y)
    zs.push(m.current.z)
  }
  const gap = m.current.z - 1
  assert.ok(gap > capsule + residentRadius - 0.03, 'overlaps: ' + gap)
  assert.ok(gap < capsule + residentRadius + 0.06, 'stops early: ' + gap)
  // Never climbs onto the capsule, and never bounces back off it: pressing
  // against a resident only creeps a few millimetres, always forward.
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.02)
  for (let i = 1; i < zs.length; i++)
    assert.ok(zs[i]! - zs[i - 1]! < 0.001, 'bounced at tick ' + i)
  const last = zs.slice(-30)
  assert.ok(Math.max(...last) - Math.min(...last) < 0.02)
  m.dispose()
})

test('the traveller slides around a resident when walking at an angle', () => {
  const m = new Motor()
  m.reset(spawn)
  m.setResidents([stander(0.15, 1)])
  let slowest = Infinity
  for (let i = 0; i < 120; i++) {
    m.step(STEP, jog(-0.25, -1))
    if (i > 20 && m.current.z > 0.5) slowest = Math.min(slowest, m.current.speed)
  }
  assert.ok(m.current.z < -1, 'did not get past: ' + m.current.z)
  assert.ok(slowest > 1, 'stalled against the resident: ' + slowest)
  m.dispose()
})

test('residents can move and be removed; camera and feet ignore them', () => {
  const m = new Motor()
  m.reset(spawn)
  m.setResidents([stander(0, 2)])
  m.step(STEP, jog(0, 0))
  // The camera sweeps straight through a resident.
  const origin = { x: 0, y: deck + 1.5, z: 4 }
  assert.equal(m.cameraDistance(origin, { x: 0, y: 0, z: -1 }, 3), 3)
  // Foot rays do not land on a resident's head.
  assert.ok(Math.abs(m.floor(0, deck + 1.6, 2) - (deck + 1.6)) < 1e-9)
  // Moving the resident away clears the way.
  m.setResidents([stander(0, 2)])
  m.setResidents([stander(1.2, 2)])
  m.step(STEP, jog(0, 0))
  for (let i = 0; i < 60; i++) m.step(STEP, jog(0, -1))
  assert.ok(m.current.z < 0.5)
  m.setResidents([])
  m.dispose()
})

test('residents at their posts leave the pier walkway open', () => {
  const land = createLand()
  const m = new Motor(land)
  m.reset(spawn, deck)
  m.setResidents(
    residents.flatMap((r) =>
      r.stops.map((stop, i) => ({
        id: r.id + '#' + i,
        x: stop.x,
        y: stop.y ?? land.height(stop.x, stop.z),
        z: stop.z,
        stature: r.stature,
      })),
    ),
  )
  // Straight down the middle of the pier to its end.
  let lowest = Infinity
  for (let i = 0; i < 240 && m.current.z > -5.3; i++) {
    m.step(STEP, jog(0, -1))
    lowest = Math.min(lowest, m.current.z)
  }
  assert.ok(lowest <= -5.3, 'blocked at z ' + lowest)
  assert.ok(Math.abs(m.current.y - deck - 0.015) < 0.03)
  m.dispose()
})
