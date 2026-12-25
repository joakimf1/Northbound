import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor, type Command, type Pose } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { lab } from '../src/world/course.ts'
import type { Foe } from '../src/combat/foes.ts'
import { clash, type Edge } from '../src/combat/clash.ts'
import { Manoeuvres, type Hold } from '../src/combat/manoeuvres.ts'
import { Sparring } from '../src/combat/sparring.ts'

await RAPIER.init()
const command = (): Command => ({ x: 0, z: 0, pace: 'jog', jump: false })
const standing = { x: 0, y: 0, z: 0, yaw: 0, grounded: true } as Pose
const opponent = { ...standing, armed: true, strikes: false, striking: false }
function duel(blocked = () => false) {
  const bout = new Sparring({ x: 0, z: -0.89, yaw: Math.PI }, undefined, () => 0.5, blocked)
  bout.update(STEP, opponent)
  const foe = { bout, target: { y0: 0.55 } } as Foe
  const moves = new Manoeuvres()
  const resolved: Hold[] = []
  function tick(frames: number) {
    for (let i = 0; i < frames; i++) {
      moves.step(STEP, standing, command(), (f, kind) => {
        resolved.push(kind)
        f.bout.releaseHold(kind)
      })
      bout.update(STEP, opponent)
    }
  }
  return { foe, bout, moves, tick, resolved }
}

test('clash considers both weapon times and the first body impact', () => {
  const edge = (x: number, z: number): Edge => [
    [x, 0, z],
    [x, 1, z],
  ]
  const a = edge(-1, 0),
    b = edge(1, 0),
    c = edge(0, -1),
    d = edge(0, 1)
  assert.ok(clash(a, b, c, d))
  assert.equal(clash(a, b, c, d, 0.4), undefined)
  assert.equal(clash(a, b, c, edge(0, 3)), undefined)
  assert.equal(clash(a, b, edge(0, 0.18), edge(0, 0.18)), undefined)
  const { bout } = duel()
  bout.state = 'attack'
  bout.time = bout.timing.attack.hit[0]
  assert.ok(bout.clash())
  assert.ok(!bout.clash())
  assert.deepEqual(bout.axeLanded(opponent), [])
  assert.ok(bout.opening)
})

test('sidestep and roll use the motor, recover and stop', () => {
  for (const kind of ['step', 'roll'] as const) {
    const m = new Motor()
    m.reset(lab)
    const moves = new Manoeuvres()
    for (let i = 0; i < 10; i++) m.step(STEP, command())
    const x = m.current.x
    moves.begin(kind, m.current, { ...command(), x: 1 })
    let low = 0
    for (let i = 0; i < 66; i++) {
      const c = command()
      moves.step(STEP, m.current, c, () => assert.fail())
      low = Math.max(low, moves.lowering)
      m.step(STEP, c)
    }
    assert.ok(
      Math.abs(m.current.x - x - (kind === 'step' ? 1.27 : 2.6)) < 0.1,
      String(m.current.x - x),
    )
    assert.ok(low > (kind === 'step' ? 0.25 : 1))
    assert.ok(!moves.active && m.current.speed < 0.05)
  }
})

test('shove opens a grip, obeys walls and does not award a touch', () => {
  for (const wall of [true, false]) {
    const { moves, bout, foe, tick, resolved } = duel(() => wall)
    assert.match(moves.begin('strip', standing, command(), foe) ?? '', /off balance/)
    moves.begin('push', standing, command(), foe)
    tick(48)
    assert.deepEqual(resolved, ['push'])
    assert.equal(bout.score.player, 0)
    assert.ok(bout.opening)
    assert.ok(wall ? bout.z === -0.89 : bout.z < -1.4)
  }
})

test('grips release once and only while in reach, with temporary penalties', () => {
  for (const kind of ['throw', 'strip'] as const) {
    const { moves, bout, foe, tick, resolved } = duel()
    bout.state = 'stagger'
    moves.begin(kind, standing, command(), foe)
    tick(27)
    assert.ok(moves.active?.latched)
    tick(56)
    assert.deepEqual(resolved, [kind])
    assert.ok(kind === 'throw' ? bout.fallen : bout.disarmed)
    tick(185)
    assert.equal(bout.fallen + bout.disarmed, 0)
    const missed = duel()
    missed.bout.state = 'stagger'
    missed.moves.begin(kind, standing, command(), missed.foe)
    missed.tick(27)
    missed.bout.z = -2.8
    missed.tick(60)
    assert.deepEqual(missed.resolved, [])
  }
})

test('defeat survives a flinch, wakes once after the fall and cancels on reset', async () => {
  const moves = new Manoeuvres()
  let wakes = 0
  for (const reset of [true, false]) {
    moves.defeat(standing, () => wakes++)
    moves.interrupt()
    for (let i = 0; i < 100; i++) moves.step(STEP, standing, command(), () => assert.fail())
    assert.equal(moves.label, 'Down')
    if (reset) moves.clear()
    for (let i = 0; i < 100; i++) moves.step(STEP, standing, command(), () => assert.fail())
    await Promise.resolve()
    assert.equal(wakes, reset ? 0 : 1)
  }
})

test('a queued takedown steps back into reach and turns to face the opponent', () => {
  const motor = new Motor()
  motor.reset(lab, 0.9, -0.72)
  const bout = new Sparring({ x: lab.x, z: lab.z - 1.82, yaw: Math.PI }, undefined, () => 0.5)
  const foe = { bout, target: { y0: 1.45 } } as Foe
  const moves = new Manoeuvres()
  const resolved: Hold[] = []
  const tick = () => {
    const c = command()
    moves.step(STEP, motor.current, c, (_, kind) => {
      resolved.push(kind)
      bout.releaseHold(kind)
    })
    motor.step(STEP, c)
    bout.update(STEP, { ...opponent, ...motor.current })
  }
  for (let i = 0; i < 8; i++) tick()
  moves.begin('push', motor.current, command(), foe)
  for (let i = 0; i < 30; i++) tick()
  moves.begin('throw', motor.current, command(), foe)
  for (let i = 0; i < 78; i++) tick()
  assert.deepEqual(resolved, ['push', 'throw'])
  assert.ok(bout.fallen > 0)
  assert.ok(Math.abs(motor.current.yaw) < 0.1)
})

test('a shield driven into the traveller sends them back half a metre on their feet', () => {
  const { moves } = duel()
  const pose = { ...standing } as Pose
  moves.driveBack({ x: 0, z: -1 }, pose)
  let gone = 0
  for (let i = 0; i < 60; i++) {
    const c = { ...command(), z: -1 }
    moves.step(STEP, pose, c, () => {})
    if (c.burst) {
      assert.equal(c.z, 0, 'no walking on meanwhile')
      assert.ok(Math.abs(c.burst.x) < 1e-9 && c.burst.z > 0, 'straight away from it')
      gone += c.burst.z * STEP
    }
  }
  assert.ok(gone > 0.4 && gone < 0.7, gone.toFixed(2))
  assert.equal(moves.active, undefined, 'and they do not fall')
  // Off the ground there is nothing to push against.
  moves.driveBack({ x: 0, z: -1 }, pose)
  const c = command()
  moves.step(STEP, { ...pose, grounded: false }, c, () => {})
  assert.equal(c.burst, undefined)
})
