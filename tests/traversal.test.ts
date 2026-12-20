import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor, type Command } from '../src/character/motor.ts'
import {
  Footing,
  immersion,
  traction,
  motion,
} from '../src/character/traversal.ts'
import { creek, createLand } from '../src/world/cove.ts'
import { litter, localTrees } from '../src/world/litter.ts'
import { regionHeight } from '../src/world/region.ts'
import { STEP } from '../src/core/clock.ts'
import { reviewViews } from '../src/boot/hash-starts.ts'

await RAPIER.init()
const land = createLand()
const m = new Motor(land)
const step = (n = 1, cmd: Partial<Command> = {}) => {
  for (let i = 0; i < n; i++)
    m.step(STEP, { x: 0, z: 0, jump: false, pace: 'jog', ...cmd })
  return m.current
}
function start(name: string) {
  const view = reviewViews[name]!
  m.reset({ x: view.x, z: view.z }, regionHeight(view.x, view.z), view.yaw)
  step(6)
  return { x: -Math.sin(view.yaw), z: -Math.cos(view.yaw) }
}
test('the real Vikstrand rail and a fallen tree support a crossing and a stable landing', () => {
  for (const name of ['view-rail', 'view-log']) {
    const input = start(name)
    const before = m.current
    assert.ok(step(1, { ...input, jump: true }).travel?.climb)
    const over = step(27)
    assert.ok(over.y > before.y + 0.21 && !over.grounded)
    const after = step(72)
    assert.ok(after.grounded && !after.travel?.climb)
    assert.ok(
      (after.x - before.x) * input.x + (after.z - before.z) * input.z > 1,
    )
  }
})
test('a solid rail stops normal travel, and a blocked landing does not start a vault', () => {
  const input = start('view-rail')
  assert.ok(step(48, input).z > 30.32)
  m.setResidents([
    { id: 'test:watch', x: 1171, y: 2.4, z: 29.48, stature: 1.78 },
  ])
  step(2)
  assert.ok(!step(1, { ...input, jump: true }).travel?.climb)
  m.setResidents([])
})
test('a reachable boulder accepts a step up, not a teleport past it', () => {
  const at = { x: -9.228, z: 5.712 }
  m.reset(at, land.height(at.x, at.z))
  const ground = step(6).y
  assert.ok(step(1, { jump: true, z: -1 }).travel?.climb)
  const after = step(86)
  assert.ok(after.grounded && after.y > ground + 0.25)
  assert.ok(Math.abs(after.z - 4.704) < 0.25)
})
test('sneak and crawl slow the player and restore ordinary pace on rising', () => {
  m.reset({ x: 0, z: 3 })
  const sneak = step(38, { z: -1, stance: 'sneak' })
  const crawl = step(38, { z: -1, stance: 'crawl' })
  const up = step(38, { z: -1 })
  assert.equal(motion(sneak.travel), 'Sneak')
  assert.equal(motion(crawl.travel), 'Crawl')
  assert.ok(crawl.speed < sneak.speed && sneak.speed < up.speed)
  assert.ok(up.grounded && Math.abs(up.y - 0.915) < 0.005 && up.speed > 3)
})
test('the creek and sea slow movement by depth, keeping the head above water', () => {
  const input = start('view-ford')
  const wet = step(27, { ...input, stance: 'crawl' })
  assert.ok(wet.travel!.water > 0.21 && wet.travel!.crawl < 0.02)
  assert.equal(motion(wet.travel), 'Wade')
  assert.ok(immersion({ x: creek(40), y: 4, z: 40 }) > 0.3)
  assert.equal(immersion({ x: 0, y: 0.915, z: 0 }), 0)
  assert.equal(immersion({ x: -4, y: -0.59, z: 0 }), 0.59)
  const t = wet.travel!
  assert.ok(
    traction(t) < traction({ ...t, water: 0 }) &&
      traction(t) > traction({ ...t, water: 0.64 }),
  )
})
test('the same brush the forest draws resists movement, but is passable', () => {
  const b = litter(localTrees(land), land.height, 79).shrubs[0]!
  m.reset({ x: b.x, z: b.z }, b.y)
  const t = step(22).travel!
  assert.ok(
    t.brush > 0.85 &&
      traction(t) > 0 &&
      traction(t) < traction({ ...t, brush: 0 }),
  )
})
test('a sustained fast descent causes one short stumble and recovery, never at walking speed', () => {
  for (const speed of [1.55, 4]) {
    const f = new Footing()
    const next = () => f.tick(STEP, 'stand', 0, 0, -0.56, 0.1, speed, true)
    let trips = 0,
      last = 0
    for (let i = 0; i < 180; i++) {
      const t = next()
      if (!last && t.trip) trips++
      last = t.trip
    }
    assert.equal(trips, speed > 2 ? 1 : 0)
    assert.equal(last, 0)
  }
})
test('a hard landing causes a temporary limp, normal jumps do not', () => {
  m.reset({ x: 0, z: 2 }, 4.55)
  const hit = step(62)
  assert.equal(hit.travel?.injury, 'legs')
  assert.ok(traction(hit.travel!) < 0.5)
  assert.equal(step(560).travel?.injury, undefined)
  step(1, { jump: true })
  assert.equal(step(60).travel?.injury, undefined)
  m.injure('head')
  assert.equal(step().travel?.injury, 'head')
  m.reset({ x: 0, z: 2 })
  assert.equal(step().travel?.injury, undefined)
})
test.after(() => m.dispose())

test('sprinting down the training incline puts out an arm and recovers on the flat', () => {
  const course = new Motor()
  course.reset({ x: -5, z: 11.4 }, 2.4, Math.PI)
  let lost = false
  for (let i = 0; i < 125; i++) {
    course.step(STEP, { x: 0, z: i < 74 ? 1 : 0, jump: false, pace: 'sprint' })
    lost ||= motion(course.current.travel) === 'Stumble'
  }
  assert.ok(lost)
  assert.equal(course.current.travel!.trip, 0)
  assert.ok(course.current.grounded)
  course.dispose()
})

test('seat selection uses the solid trunk, a boulder, the longhouse bench and the outdoor fire', () => {
  for (const [name, kind] of [['view-log','log'],['view-rock','rock'],['view-bench','bench'],['view-fire','fire']] as const) {
    start(name)
    assert.equal(m.rest().kind, kind, name)
  }
})
