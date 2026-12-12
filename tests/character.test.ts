import test from 'node:test'
import assert from 'node:assert/strict'
import { FixedClock, STEP } from '../src/core/clock.ts'
import { CharacterController } from '../src/characters/controller.ts'
import {
  createLocomotionState,
  defaultLocomotion,
  planStep,
  type MoveIntent,
  type Pace,
} from '../src/characters/locomotion.ts'
import { createLabLayout } from '../src/world/lab-layout.ts'
import { loadRapier, PhysicsScene } from '../src/physics/rapier.ts'

const layout = createLabLayout()
const capsule = { radius: 0.3, height: 1.8 }

async function character(x: number, z: number, y = 0) {
  const physics = new PhysicsScene(await loadRapier(), layout.blocks)
  const body = physics.createCharacter(capsule, { x, y, z })
  return {
    physics,
    hero: new CharacterController('test:hero', body, {
      spawn: { x, y, z },
      killHeight: layout.killHeight,
    }),
  }
}

const intent = (
  forward: number,
  pace: Pace = 'jog',
  heading = 0,
  jump = false,
): MoveIntent => ({ forward, right: 0, heading, pace, jump })

/** Runs forward until `z` is passed or `seconds` elapse. */
function runTo(
  hero: CharacterController,
  z: number,
  seconds: number,
  move = intent(1),
) {
  const gaits = new Set<string>()
  for (let t = 0; t < seconds && hero.position.z > z; t += STEP) {
    hero.step(move, STEP)
    gaits.add(hero.gait)
  }
  for (let i = 0; i < 30; i++) hero.step(intent(0), STEP)
  return gaits
}

test('diagonal input is not faster and heading rotates movement', () => {
  const straight = createLocomotionState()
  const diagonal = createLocomotionState()
  straight.grounded = diagonal.grounded = true
  for (let i = 0; i < 240; i++) {
    planStep(straight, intent(1), STEP)
    planStep(diagonal, { ...intent(1), right: 1 }, STEP)
  }
  const jog = defaultLocomotion.speeds.jog
  assert.ok(Math.abs(Math.hypot(straight.vx, straight.vz) - jog) < 1e-3)
  assert.ok(Math.abs(Math.hypot(diagonal.vx, diagonal.vz) - jog) < 1e-3)
  const turned = createLocomotionState()
  turned.grounded = true
  for (let i = 0; i < 240; i++)
    planStep(turned, intent(1, 'walk', -Math.PI / 2), STEP)
  assert.ok(Math.abs(turned.vx - defaultLocomotion.speeds.walk) < 1e-3)
  assert.ok(Math.abs(turned.facing + Math.PI / 2) < 1e-3)
})

for (const [rise, x] of [
  [0.15, -14],
  [0.2, -10],
  [0.3, -6],
] as const) {
  test(`climbs and descends ${rise * 100} cm stairs without going airborne`, async () => {
    const { hero } = await character(x, -2)
    const up = runTo(hero, -7, 6)
    assert.ok(Math.abs(hero.position.y - 1.2) < 0.03, 'top ' + hero.position.y)
    assert.ok(!up.has('airborne'))
    const down = runTo(hero, -Infinity, 4, intent(-1, 'walk'))
    assert.ok(hero.position.y < 0.05, 'bottom ' + hero.position.y)
    assert.ok(!down.has('airborne'))
  })
}

test('a 45 cm ledge blocks the controller', async () => {
  const { hero } = await character(-2, -2)
  runTo(hero, -6, 2)
  assert.ok(hero.position.y < 0.05)
  assert.ok(hero.position.z > -4.05)
  assert.equal(hero.gait, 'idle')
})

for (const [degrees, x, climbs] of [
  [15, 4, true],
  [30, 8, true],
  [40, 12, true],
  [50, 16, false],
] as const) {
  test(`${climbs ? 'climbs' : 'cannot climb'} a ${degrees}° slope`, async () => {
    const { hero } = await character(x, -2)
    runTo(hero, -4 - 1.5 / Math.tan((degrees * Math.PI) / 180) - 1, 5)
    if (climbs) assert.ok(Math.abs(hero.position.y - 1.5) < 0.05)
    else assert.ok(hero.position.y < 0.6, 'height ' + hero.position.y)
  })
}

test('jumps to the configured height and lands', async () => {
  const { hero } = await character(0, 4)
  for (let i = 0; i < 10; i++) hero.step(intent(0), STEP)
  hero.step(intent(0, 'jog', 0, true), STEP)
  let peak = 0
  let airborne = false
  for (let i = 0; i < 90; i++) {
    hero.step(intent(0), STEP)
    peak = Math.max(peak, hero.position.y)
    airborne ||= hero.gait === 'airborne'
  }
  assert.ok(airborne)
  assert.ok(
    Math.abs(peak - defaultLocomotion.jumpHeight) < 0.05,
    'peak ' + peak,
  )
  assert.ok(Math.abs(hero.position.y) < 0.01)
  assert.equal(hero.gait, 'idle')
})

test('traversal agrees across render rates', async () => {
  async function sample(fps: number) {
    const { hero } = await character(8, -2)
    const clock = new FixedClock()
    let alpha = 0
    for (let i = 0; i < Math.round(1.5 * fps); i++) {
      alpha = clock.advance(1 / fps, (dt) => hero.step(intent(1), dt))
    }
    return hero.pose(alpha)
  }
  const reference = await sample(60)
  assert.ok(reference.y > 0.3, 'reached the slope')
  for (const fps of [30, 75, 144]) {
    const pose = await sample(fps)
    assert.ok(Math.abs(pose.z - reference.z) < 0.08, fps + ' fps z ' + pose.z)
    assert.ok(Math.abs(pose.y - reference.y) < 0.05, fps + ' fps y ' + pose.y)
  }
})

test('falling below the course respawns at the spawn point', async () => {
  const physics = new PhysicsScene(await loadRapier(), layout.blocks)
  const body = physics.createCharacter(capsule, { x: 70, y: 0, z: 0 })
  const hero = new CharacterController('test:hero', body, {
    spawn: { x: 0, y: 0, z: 4 },
    killHeight: layout.killHeight,
  })
  for (let i = 0; i < 180; i++) hero.step(intent(0), STEP)
  assert.ok(Math.abs(hero.position.x) < 0.01)
  assert.ok(Math.abs(hero.position.z - 4) < 0.01)
})
