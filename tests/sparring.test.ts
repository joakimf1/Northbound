import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Sparring, raiderTiming, type Opponent, type SparEvent } from '../src/combat/sparring.ts'

const home = { x: 0, z: 0, yaw: 0 }
/** The player stands 1.5 m in front of him (his forward is -Z). */
const player = (over: Partial<Opponent> = {}): Opponent => ({
  x: 0, z: -1.5, armed: true, strikes: false, striking: false, ...over,
})
const run = (s: Sparring, seconds: number, who: Opponent, dt = 1 / 30) => {
  const events: SparEvent['kind'][] = []
  for (let t = 0; t < seconds; t += dt) for (const e of s.update(dt, who)) events.push(e.kind)
  return events
}

test('a bout starts only when the player comes close with a drawn blade', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99)
  assert.deepEqual(run(s, 1, player({ armed: false })), [])
  assert.equal(s.state, 'waiting')
  assert.deepEqual(run(s, 0.1, player({ z: -8 })), [])
  assert.deepEqual(run(s, 0.04, player()), ['challenge'])
  assert.equal(s.state, 'guard')
  assert.equal(s.fighting, true)
})

test('he attacks after a pause and touches a player in reach once per swing', () => {
  const s = new Sparring(home, raiderTiming, () => 0.5) // pause 1.65 s
  run(s, 0.04, player())
  const events = run(s, 1.6, player())
  assert.ok(!events.includes('swing'), 'still pausing')
  const swing = run(s, 0.3, player())
  assert.ok(swing.includes('swing'))
  assert.equal(s.state, 'attack')
  const hit = run(s, raiderTiming.attack.length, player())
  assert.deepEqual(hit.filter((e) => e === 'touch-player'), ['touch-player'])
  assert.equal(s.score.partner, 1)
  assert.equal(s.state, 'guard')
})

test('a swing misses a player out of reach, even with his step in', () => {
  for (const where of [{ z: 2.6 }, { z: -2.6 }]) {
    const s = new Sparring(home, raiderTiming, () => 0)
    run(s, 0.04, player())
    s.state = 'attack'
    s.time = 0
    s.yaw = 0
    const events = run(s, raiderTiming.attack.length, player(where), 1 / 30)
    assert.ok(!events.includes('touch-player'), JSON.stringify(where))
  }
})

test('three touches on the player win him the bout', () => {
  const s = new Sparring(home, raiderTiming, () => 0)
  run(s, 0.04, player())
  const events = run(s, 20, player())
  assert.equal(events.filter((e) => e === 'touch-player').length, 3)
  assert.ok(events.includes('won'))
  assert.equal(s.state, 'won')
  assert.equal(s.fighting, false)
  // He waits out his rest, then goes back to waiting once the blade is away.
  run(s, raiderTiming.rest + 1, player())
  assert.equal(s.state, 'won')
  assert.deepEqual(run(s, 0.1, player({ armed: false })), ['reset'])
  assert.equal(s.state, 'waiting')
})

test('touches make him flinch, three make him yield; a raised shield blocks', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99) // never blocks, long pauses
  assert.equal(s.struck(), undefined, 'not in a bout')
  run(s, 0.04, player())
  assert.equal(s.struck(), 'touched')
  assert.equal(s.state, 'flinch')
  run(s, raiderTiming.flinch + 0.1, player())
  assert.equal(s.state, 'guard')
  assert.equal(s.struck(), 'touched')
  assert.equal(s.flinchVariant, 0, 'the two flinches alternate')
  assert.equal(s.struck(), 'yielded')
  assert.equal(s.score.player, 3)
  assert.equal(s.fighting, false)
  const b = new Sparring(home, raiderTiming, () => 0.1) // blocks
  run(b, 0.04, player())
  run(b, 1 / 30, player({ strikes: true, striking: true }))
  assert.equal(b.state, 'block')
  assert.equal(b.struck(), 'blocked')
  assert.equal(b.score.player, 0)
  run(b, 0.6, player({ striking: false }))
  assert.equal(b.state, 'guard')
})

test('he closes in, backs off when crowded and gives up on a player who leaves', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99)
  run(s, 0.04, player({ z: -4 }))
  run(s, 1, player({ z: -4 }))
  assert.ok(s.z < -1, 'walked toward the player: ' + s.z)
  const near = s.z
  run(s, 0.5, player({ z: s.z - 0.6 }))
  assert.ok(s.z > near, 'backed off')
  assert.deepEqual(run(s, 0.1, player({ z: -30 })), ['reset'])
  assert.equal(s.state, 'waiting')
  run(s, 30, player({ z: -30, armed: false }))
  assert.ok(Math.hypot(s.x, s.z) < 0.2, 'back at his spot')
})

/** Runs one swing at the player and returns its events. */
const swingAt = (who: Opponent) => {
  const s = new Sparring(home, raiderTiming, () => 0)
  run(s, 0.04, player())
  s.state = 'attack'
  s.time = 0
  s.yaw = 0
  return { s, events: run(s, raiderTiming.attack.length, who) }
}

test('a guard facing him takes the blow without a touch', () => {
  const { s, events } = swingAt(player({ yaw: Math.PI, guard: 'up' }))
  assert.deepEqual(events.filter((e) => e !== 'swing'), ['guarded'])
  assert.equal(s.score.partner, 0)
})

test('a guard turned away from him does not cover', () => {
  const { s, events } = swingAt(player({ yaw: 0, guard: 'up' }))
  assert.ok(events.includes('touch-player'))
  assert.equal(s.score.partner, 1)
})

test('a parry staggers him, and a stroke then always lands', () => {
  const { s, events } = swingAt(player({ yaw: Math.PI, guard: 'parry' }))
  assert.ok(events.includes('parried'))
  assert.equal(s.state, 'stagger')
  assert.equal(s.score.partner, 0)
  assert.equal(s.struck(), 'touched')
  assert.equal(s.score.player, 1)
})

test('he recovers from a stagger into his guard', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99)
  run(s, 0.04, player())
  s.state = 'stagger'
  s.time = 0
  run(s, raiderTiming.stagger - 0.1, player())
  assert.equal(s.state, 'stagger')
  run(s, 0.2, player())
  assert.equal(s.state, 'guard')
})

test('after a touch he backs off for a moment, then closes in again', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99)
  const p = player({ z: -1.5 })
  run(s, 0.04, p)
  s.struck()
  run(s, raiderTiming.flinch + 0.05, p)
  const before = Math.hypot(s.x - p.x, s.z - p.z)
  run(s, 0.8, p)
  const backed = Math.hypot(s.x - p.x, s.z - p.z)
  assert.ok(backed > before + 0.5, `${before} → ${backed}`)
  run(s, 3, p)
  assert.ok(Math.hypot(s.x - p.x, s.z - p.z) < 2, 'closes in again')
})

test('he walks round a wall between him and the player', () => {
  // A wall 1 m wide across his path at z = -3; the player beyond it.
  const wall = (x: number, z: number) => Math.abs(z + 3) < 0.5 && Math.abs(x) < 0.6
  const s = new Sparring(home, raiderTiming, () => 0.99, wall)
  const p = player({ z: -6 })
  s.state = 'guard'
  let inside = false
  for (let t = 0; t < 4; t += 1 / 30) {
    s.update(1 / 30, p)
    if (wall(s.x, s.z)) inside = true
  }
  assert.equal(inside, false)
  assert.ok(s.z < -4, `got past it (z ${s.z.toFixed(2)})`)
})

test('he stops rather than walk into a wall he cannot get round', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99, (_x, z) => z < -0.6)
  s.state = 'guard'
  run(s, 2, player({ z: -6 }))
  assert.ok(s.z > -0.6)
})

test('a swing is sometimes followed at once by another', () => {
  const s = new Sparring(home, raiderTiming, () => 0.1)
  run(s, 0.04, player())
  s.state = 'attack'
  s.time = raiderTiming.attack.length - 0.01
  s.yaw = 0
  run(s, 0.05, player())
  assert.equal(s.state, 'guard')
  const events = run(s, 0.4, player())
  assert.ok(events.includes('swing'))
})

test('he steps in as he swings, but not into the player', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99)
  run(s, 0.04, player({ z: -1.6 }))
  s.state = 'attack'
  s.time = 0
  s.yaw = 0
  const z0 = s.z
  run(s, 1, player({ z: -1.6 }))
  assert.ok(z0 - s.z > 0.25, `stepped ${(z0 - s.z).toFixed(2)} m`)
  const t = new Sparring(home, raiderTiming, () => 0.99)
  run(t, 0.04, player({ z: -0.9 }))
  t.state = 'attack'
  t.time = 0
  run(t, 1, player({ z: -0.9 }))
  assert.ok(Math.abs(t.z) < 0.05, 'already close: no step')
})

test('when swept, only a reported axe contact touches, once per swing', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99)
  s.swept = true
  run(s, 0.04, player())
  s.state = 'attack'
  s.time = 0
  s.yaw = 0
  const events = run(s, 0.5, player())
  assert.ok(!events.includes('touch-player'), 'no timed touch')
  assert.deepEqual(s.axeLanded(player()), [], 'before the window')
  run(s, raiderTiming.attack.hit[0] - 0.5 + 0.05, player())
  assert.deepEqual(s.axeLanded(player()).map((e) => e.kind), ['touch-player'])
  assert.deepEqual(s.axeLanded(player()), [], 'once per swing')
  assert.equal(s.score.partner, 1)
})

test('a swept blow on a guard facing him is guarded', () => {
  const s = new Sparring(home, raiderTiming, () => 0.99)
  s.swept = true
  run(s, 0.04, player())
  s.state = 'attack'
  s.time = raiderTiming.attack.hit[0] + 0.01
  s.yaw = 0
  const landed = s.axeLanded(player({ yaw: Math.PI, guard: 'up' }))
  assert.deepEqual(landed.map((e) => e.kind), ['guarded'])
})
