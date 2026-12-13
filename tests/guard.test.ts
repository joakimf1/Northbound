import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Guard, guardTiming } from '../src/combat/guard.ts'
import {
  Sparring,
  raiderTiming,
  type Opponent,
  type SparEvent,
} from '../src/combat/sparring.ts'

const hold = (g: Guard, seconds: number, wants = true, dt = 1 / 60) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) g.update(dt, wants)
}

test('the guard rises and falls over its timings', () => {
  const g = new Guard()
  hold(g, guardTiming.raise / 2)
  assert.ok(g.raised > 0.4 && g.raised < 0.6)
  assert.equal(g.active, false)
  hold(g, 0.2)
  assert.equal(g.raised, 1)
  assert.equal(g.active, true)
  hold(g, guardTiming.lower + 0.05, false)
  assert.equal(g.raised, 0)
  assert.equal(g.receive(), 'open')
})

test('a guard that cannot be raised stays down', () => {
  const g = new Guard()
  for (let i = 0; i < 60; i++) g.update(1 / 60, true, false)
  assert.equal(g.raised, 0)
})

test('a block raised just before the blow parries it', () => {
  const g = new Guard()
  hold(g, guardTiming.raise + 0.1)
  assert.equal(g.receive(), 'parried')
  assert.ok(g.meter > 0.99)
})

test('a held guard blocks, wears down, and breaks when spent', () => {
  const g = new Guard()
  hold(g, 0.8)
  assert.equal(g.receive(), 'blocked')
  assert.ok(Math.abs(g.meter - 0.66) < 0.05)
  assert.equal(g.receive(), 'blocked')
  assert.equal(g.receive(), 'broken')
  assert.equal(g.meter, guardTiming.keeps)
  assert.equal(g.active, false)
  // It stays down for a moment even with the button held …
  hold(g, 1)
  assert.equal(g.raised, 0)
  assert.equal(g.receive(), 'open')
  // … then comes back up.
  hold(g, 0.5)
  assert.equal(g.active, true)
})

test('the guard recovers while it is down', () => {
  const g = new Guard()
  hold(g, 0.8)
  g.receive()
  g.receive()
  const worn = g.meter
  hold(g, 1, false)
  assert.ok(g.meter > worn + 0.25)
  hold(g, 5, false)
  assert.equal(g.meter, 1)
})

const home = { x: 0, z: 0, yaw: 0 }
const player = (over: Partial<Opponent> = {}): Opponent => ({
  x: 0,
  z: -1.5,
  armed: true,
  strikes: false,
  striking: false,
  ...over,
})
const run = (s: Sparring, seconds: number, who: Opponent, dt = 1 / 30) => {
  const events: SparEvent[] = []
  for (let t = 0; t < seconds; t += dt) events.push(...s.update(dt, who))
  return events
}

test('his blow is blocked, parried or lands depending on the guard', () => {
  const swing = (
    defend: Opponent['defend'],
    seconds = raiderTiming.attack.length,
  ) => {
    const s = new Sparring(home, raiderTiming, () => 0)
    run(s, 0.04, player())
    s.state = 'attack'
    s.time = 0
    s.yaw = 0
    const events = run(s, seconds, player({ defend }))
    return { s, kinds: events.map((e) => e.kind) }
  }
  const blocked = swing(() => 'blocked')
  assert.ok(blocked.kinds.includes('blocked'))
  assert.ok(!blocked.kinds.includes('touch-player'))
  assert.equal(blocked.s.score.partner, 0)

  const parried = swing(() => 'parried', 1)
  assert.ok(parried.kinds.includes('parried'))
  assert.equal(parried.s.score.partner, 0)
  assert.equal(parried.s.state, 'flinch', 'he is thrown off balance')

  const broken = swing(() => 'broken')
  assert.ok(broken.kinds.includes('touch-player'))
  assert.equal(broken.s.score.partner, 1)

  const open = swing(undefined)
  assert.ok(open.kinds.includes('touch-player'))
  assert.equal(open.s.score.partner, 1)
})

test('the guard is asked once per swing, only when the blow would reach', () => {
  let asked = 0
  const s = new Sparring(home, raiderTiming, () => 0)
  run(s, 0.04, player())
  s.state = 'attack'
  s.time = 0
  s.yaw = 0
  run(
    s,
    raiderTiming.attack.length,
    player({ defend: () => (asked++, 'blocked') }),
  )
  assert.equal(asked, 1)
  // Out of reach: no touch, so nothing to defend.
  asked = 0
  const far = new Sparring(home, raiderTiming, () => 0)
  run(far, 0.04, player())
  far.state = 'attack'
  far.time = 0
  far.yaw = 0
  run(
    far,
    raiderTiming.attack.length,
    player({ z: -2.8, defend: () => (asked++, 'blocked') }),
  )
  assert.equal(asked, 0)
})

test('a parried partner can be touched by the player', () => {
  const s = new Sparring(home, raiderTiming, () => 0)
  run(s, 0.04, player())
  s.state = 'attack'
  s.time = 0
  s.yaw = 0
  run(s, 1, player({ defend: () => 'parried' }))
  assert.equal(s.state, 'flinch')
  assert.equal(s.struck(), 'touched')
  assert.equal(s.score.player, 1)
})
