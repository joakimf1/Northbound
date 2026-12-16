import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Locomotion, cycles } from '../src/character/locomotion.ts'
import { Motor, speeds, strafeSpeeds, type Command, type Pose } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { spawn } from '../src/world/course.ts'

await RAPIER.init()
const still: Pose = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  speed: 0,
  grounded: true,
  vy: 0,
  forward: 0,
  side: 0,
  turn: 0,
}
const run = (l: Locomotion, pose: Partial<Pose>, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) l.update({ ...still, ...pose }, STEP)
  return l.weights
}
const near = (a: number, b: number, e = 0.03) => Math.abs(a - b) < e

test('gaits blend by speed and direction', () => {
  const l = new Locomotion()
  assert.ok(near(run(l, {}, 1).idle, 1))
  let w = run(l, { speed: 1.5, forward: 1.5 }, 1)
  assert.ok(near(w.walk, 1) && w.run < 0.03)
  w = run(l, { speed: 3.35, forward: 3.35 }, 1)
  assert.ok(near(w.run, 1))
  w = run(l, { speed: 1.1, forward: -1.1 }, 1)
  assert.ok(near(w.back, 1))
  w = run(l, { speed: 1.2, side: 1.2 }, 1)
  assert.ok(near(w.right, 1))
  w = run(l, { speed: 1.2, side: -0.85, forward: 0.85 }, 1)
  assert.ok(near(w.left, 0.5) && near(w.walk, 0.5))
})

test('clip loops follow travelled distance', () => {
  const l = new Locomotion()
  run(l, { speed: 1.23, forward: 1.23 }, 0.5)
  const before = l.forward
  run(l, { speed: 1.23, forward: 1.23 }, 0.25)
  // 0.25 s at the clip's own pace is a quarter of a walk loop.
  const moved = (l.forward - before + 1) % 1
  assert.ok(near(moved, (1.23 * 0.25) / cycles.walk, 0.02), String(moved))
})

test('stopping finishes the step on a foot strike', () => {
  const l = new Locomotion()
  run(l, { speed: 1.5, forward: 1.5 }, 1.37)
  run(l, {}, 1)
  // Settled with a foot down: footstep phase at 0 or 0.5.
  const p = l.phase
  assert.ok(Math.min(p, Math.abs(p - 0.5), 1 - p) < 0.02, String(p))
  assert.ok(near(l.weights.idle, 1))
})

test('turning on the spot shuffles toward the turn', () => {
  const l = new Locomotion()
  const w = run(l, { turn: 3 }, 0.6)
  assert.ok(w.left > 0.8 && w.right < 0.05)
  const r = run(new Locomotion(), { turn: -3 }, 0.6)
  assert.ok(r.right > 0.8)
})

test('jump, fall and landing are separate phases', () => {
  const l = new Locomotion()
  run(l, {}, 0.5)
  let w = run(l, { grounded: false, vy: 5 }, 0.1)
  assert.ok(w.start > 0.5, 'takeoff ' + w.start)
  w = run(l, { grounded: false, vy: 1 }, 0.4)
  assert.ok(w.air > 0.7, 'air ' + w.air)
  w = run(l, { grounded: false, vy: -7 }, 0.4)
  assert.ok(w.fall > 0.7, 'fall ' + w.fall)
  w = run(l, {}, 0.12)
  assert.ok(w.land > 0.6, 'land ' + w.land)
  // A hard landing holds longer than a hop.
  run(l, {}, 0.3)
  assert.ok(l.weights.land > 0.3)
  run(l, {}, 1)
  assert.ok(near(l.weights.idle, 1))
  // Stepping off a small ledge does not flash the airborne pose.
  w = run(l, { grounded: false, vy: -1 }, 0.06)
  assert.ok(w.air + w.fall + w.start < 0.05)
})

test('a respawn mid-fall stands at once, with no landing', () => {
  const fallen = () => {
    const l = new Locomotion()
    run(l, { speed: 3.3, forward: 3.3 }, 0.5)
    run(l, { grounded: false, vy: -9 }, 1)
    assert.ok(l.weights.fall > 0.9)
    return l
  }
  // Without a reset the next frame on the ground still shows the fall and
  // starts a hard landing.
  const kept = fallen()
  run(kept, {}, STEP)
  assert.ok(kept.weights.fall > 0.5 && kept.landTime < 0.05)
  const reset = fallen()
  reset.reset()
  const w = run(reset, {}, STEP)
  assert.equal(w.idle, 1)
  assert.equal(w.start + w.air + w.fall + w.land, 0)
  assert.equal(reset.landTime, Infinity)
  assert.equal(reset.plant, 1)
  assert.equal(reset.pitch, 0)
})

test('the body leans into acceleration and sprint, banks into turns', () => {
  const l = new Locomotion()
  for (let i = 0; i < 20; i++)
    l.update({ ...still, speed: i * 0.25, forward: i * 0.25 }, STEP)
  assert.ok(l.pitch > 0.01)
  run(l, { speed: 5.6, forward: 5.6 }, 1.5)
  assert.ok(l.pitch > 0.09)
  run(l, { speed: 3.35, forward: 3.35, turn: 2 }, 1)
  assert.ok(l.roll < -0.05)
})

const advance = (m: Motor, n: number, cmd: Command) => {
  for (let i = 0; i < n; i++) m.step(STEP, cmd)
  return m.current
}

test('walk mode keeps facing the view: sidestep and back up', () => {
  const m = new Motor()
  m.reset(spawn)
  const face = 0
  let p = advance(m, 60, { x: 1, z: 0, pace: 'walk', jump: false, face })
  assert.ok(Math.abs(p.yaw) < 1e-6)
  assert.ok(near(p.side, strafeSpeeds.side, 0.05), 'side ' + p.side)
  p = advance(m, 60, { x: 0, z: 1, pace: 'walk', jump: false, face })
  assert.ok(near(p.forward, -strafeSpeeds.back, 0.05), 'back ' + p.forward)
  p = advance(m, 60, { x: 0, z: -1, pace: 'walk', jump: false, face })
  assert.ok(near(p.forward, speeds.walk, 0.05))
  m.dispose()
})

test('standing in walk mode, the body turns once the view is far off', () => {
  const m = new Motor()
  m.reset(spawn)
  const idle = { x: 0, z: 0, pace: 'walk' as const, jump: false }
  let p = advance(m, 30, { ...idle, face: 0.8 })
  assert.equal(p.yaw, 0)
  p = advance(m, 60, { ...idle, face: 1.6 })
  assert.ok(near(p.yaw, 1.6, 0.06), 'yaw ' + p.yaw)
  m.dispose()
})

test('from a standstill the traveller turns before pushing off', () => {
  const m = new Motor()
  m.reset(spawn)
  // Ask to go straight back (+Z) while facing -Z.
  const p = advance(m, 6, { x: 0, z: 1, pace: 'jog', jump: false })
  assert.ok(Math.abs(p.yaw) > 1, 'yaw ' + p.yaw)
  assert.ok(p.speed < 1.5, 'speed ' + p.speed)
  m.dispose()
})

test('a sidestep takes over on the current supporting foot', () => {
  const l = new Locomotion()
  run(l, { forward: 1.2, speed: 1.2 }, .63)
  const phase = l.phase
  l.update({ ...still, side: 1.2, speed: 1.2 }, STEP)
  const next = (2 * l.strafe - .22 + 1) % 1
  assert.ok(near(next, (phase + 2 * 1.2 * STEP / cycles.strafe) % 1, 1e-6))
})

test('push-off builds speed progressively and a sprint brakes to rest', () => {
  const m = new Motor()
  const go = { x: 0, z: -1, pace: 'sprint' as const, jump: false }
  m.reset({ x: -9, z: 22 })
  advance(m, 6, { ...go, z: 0 })
  const first = advance(m, 4, go).speed
  const next = advance(m, 4, go).speed - first
  assert.ok(first > .5 && next > first)
  const fast = advance(m, 26, go)
  assert.ok(near(fast.speed, speeds.sprint))
  const stop = advance(m, 25, { ...go, z: 0 })
  assert.ok(stop.speed < .05 && fast.z - stop.z > .8 && fast.z - stop.z < 1.2)
  m.dispose()
})

test('a reversal slows before accelerating away and settles on the new heading', () => {
  const m = new Motor()
  m.reset({ x: -9, z: 22 })
  const go = { x: 0, z: -1, pace: 'jog' as const, jump: false }
  advance(m, 34, go)
  const reverse = { ...go, z: 1 }
  const pivot = advance(m, 12, reverse)
  assert.ok(pivot.speed < .6)
  const away = advance(m, 48, reverse)
  assert.ok(Math.cos(away.yaw) < -.99 && away.forward > 3 && Math.abs(away.turn) < .1)
  m.dispose()
})

test('strafing shifts weight into the step then counterbalances on braking', () => {
  const l = new Locomotion()
  run(l, { side: 1.2, speed: 1.2 }, .1)
  assert.ok(l.roll > 0)
  run(l, { side: 1.2, speed: 1.2 }, .7)
  run(l, {}, .1)
  assert.ok(l.roll < 0)
})

test('a fading backpedal or sidestep continues toward its next foot plant', () => {
  const back = new Locomotion()
  run(back, { forward: -1.2, speed: 1.2 }, .4)
  const backBefore = back.back
  run(back, {}, .11)
  assert.ok((back.back - backBefore + 1) % 1 > .03)

  const side = new Locomotion()
  run(side, { side: 1.2, speed: 1.2 }, .4)
  const sideBefore = side.strafe
  run(side, {}, .11)
  assert.ok((side.strafe - sideBefore + 1) % 1 > .015)
})

test('gaze leads a turn, stays bounded and recentres in the air', () => {
  const l = new Locomotion()
  run(l, { turn: 6, speed: 3, forward: 3 }, .1)
  assert.ok(l.gaze > .2 && l.gaze <= .32)
  run(l, { turn: -6 }, .5)
  assert.ok(l.gaze < -.29 && l.gaze >= -.32)
  run(l, { grounded: false, turn: -6 }, .8)
  assert.ok(Math.abs(l.gaze) < .002)
})

test('quiet glances settle when moving and breathing recovers after a sprint',()=>{
  const l=new Locomotion()
  run(l,{},3)
  assert.ok(l.glance>.15 && Math.abs(l.settleRoll) <= .018)
  run(l,{speed:5,forward:5},4)
  assert.ok(Math.abs(l.glance)<.001)
  let peak=0
  for(let i=0;i<60;i++){
    l.update(still,STEP)
    peak=Math.max(peak,Math.abs(l.breath))
  }
  assert.ok(peak>.014)
  run(l,{},13)
  assert.ok(Math.abs(l.breath)<.01)
})
