import { dwellings } from '../src/world/ravnhavn-layout.ts'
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
import { legs, residents } from '../src/world/roster.ts'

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
    if (i > 20 && m.current.z > 0.5)
      slowest = Math.min(slowest, m.current.speed)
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

test('forge entrance is walkable and the hearth still blocks passage', () => {
  const land = createLand()
  const motor = new Motor(land)
  const entry = { x: -11, z: 20.56 }
  motor.reset(entry, land.height(entry.x, entry.z))
  for (let i = 0; i < 110; i++) motor.step(STEP, jog(-1, 0))
  assert.ok(motor.current.x < -12.5, 'crossed into the smithy')
  assert.ok(motor.current.x > -15.95, 'stopped by interior fixtures')
  motor.dispose()
})

test('new dwellings leave room for resident stops and established routes', () => {
  for (const house of dwellings)
    for (const resident of residents)
      for (const [a, b] of legs(resident)) {
        // Through the door of their own house.
        if (a.indoors || b.indoors) continue
        const count = Math.max(
          1,
          Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25),
        )
        for (let j = 0; j <= count; j++) {
          const t = j / count,
            x = a.x + (b.x - a.x) * t,
            z = a.z + (b.z - a.z) * t
          assert.ok(
            Math.abs(x - house.x) > house.w / 2 + 0.55 ||
              Math.abs(z - house.z) > house.d / 2 + 0.55,
            resident.id + ' route crosses ' + house.id,
          )
        }
      }
})

test('the pier and smithy are connected in both directions', () => {
  const land = createLand()
  const motor = new Motor(land)
  const waypoints = [
    [0, 13],
    [-2.8, 16.4],
    [-7, 17.1],
    [-10.3, 18.2],
    [-10.3, 20.55],
    [-12.8, 20.55],
  ] as const
  for (const [x, z] of [
    ...waypoints,
    ...waypoints.slice(0, -1).reverse(),
    [0, 4],
  ] as const) {
    for (let i = 0; i < 450; i++) {
      const dx = x - motor.current.x
      const dz = z - motor.current.z
      const distance = Math.hypot(dx, dz)
      if (distance < 0.15) break
      motor.step(STEP, { ...jog(dx / distance, dz / distance), pace: 'walk' })
    }
    assert.ok(
      Math.hypot(x - motor.current.x, z - motor.current.z) < 0.15,
      `cannot walk to ${x},${z}`,
    )
  }
  motor.dispose()
})

test('predator footprint stops a charge but does not steal a precise arrow hit', () => {
  const motor = new Motor()
  motor.reset(spawn)
  motor.setResidents([{ ...stander(0, 1), stature: 1, footprint: 0.91 }])
  for (let i = 0; i < 75; i++) motor.step(STEP, jog(0, -1))
  assert.ok(motor.current.z - 1 > 1.2 && motor.current.z - 1 < 1.27)
  assert.equal(
    motor.castSegment({ x: 0, y: deck + 0.6, z: 2.5 }, { x: 0, y: deck + 0.6, z: 0 }),
    undefined,
  )
  motor.setResidents([])
  for (let i = 0; i < 50; i++) motor.step(STEP, jog(0, -1))
  assert.ok(motor.current.z < 1)
  motor.dispose()
})

test('yard completion releases a player inside the frame and the pier can be walked from shore', async () => {
  const { lots, farmSolids } = await import('../src/world/farm-layout.ts')
  const land = createLand()
  const motor = new Motor(land)
  try {
    const shop = lots.find(l => l.id === 'smithy')!
    motor.setFarm(farmSolids(shop, 2))
    motor.reset({ x: shop.x, z: shop.z }, shop.y + .12)
    motor.setFarm(lots.flatMap(lot => farmSolids(lot, 3)))
    const face = shop.z - shop.d / 2
    assert.ok(motor.current.z < face)
    for (let i = 0; i < 70; i++) motor.step(STEP, jog(0, 1))
    assert.ok(motor.current.z < face)
    const pier = lots.find(l => l.id === 'pier')!
    motor.reset({ x: pier.x, z: 3 }, land.height(pier.x, 3))
    for (let i = 0; i < 116; i++) motor.step(STEP, jog(0, -1))
    assert.ok(motor.current.z < -2, 'walked along the deck')
    assert.ok(Math.abs(motor.current.y - pier.y) < .06, 'remained above the sea')
    motor.setFarm([])
    motor.reset({ x: shop.x, z: face - 1 }, land.height(shop.x, face - 1))
    for (let i = 0; i < 55; i++) motor.step(STEP, jog(0, 1))
    assert.ok(motor.current.z > face, 'loading an empty yard removes the walls')
  } finally {
    motor.dispose()
  }
})
