import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Sheath } from '../src/character/draw.ts'
import { Strike, seaxStab } from '../src/character/strike.ts'
import { HitLog, closestSegments, sweepHit, type Capsule } from '../src/combat/sweep.ts'
import { Sway } from '../src/world/dummy.ts'
import { combatWave } from '../src/combat/sounds.ts'

const drawn = () => {
  const s = new Sheath()
  s.toggle()
  for (let t = 0; t < 3; t += 1 / 60) s.update(1 / 60)
  assert.equal(s.state, 'drawn')
  return s
}
const tick = (sheath: Sheath, strike: Strike, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    sheath.update(1 / 60)
    strike.update(1 / 60, sheath)
  }
}

test('a press while sheathed draws first, then strikes', () => {
  const sheath = new Sheath()
  const strike = new Strike()
  assert.equal(strike.press(sheath), true)
  assert.equal(sheath.state, 'drawing')
  tick(sheath, strike, 0.5)
  assert.equal(strike.playing, false, 'waits for the blade to be out')
  tick(sheath, strike, 2)
  assert.equal(sheath.state, 'drawn')
  assert.equal(strike.playing, true)
  assert.equal(strike.count, 1)
})

test('the hit window, commitment and turn follow the stroke', () => {
  const sheath = drawn()
  const strike = new Strike()
  strike.press(sheath)
  strike.update(0, sheath)
  assert.equal(strike.time, seaxStab.from)
  assert.equal(strike.cutting, false)
  assert.equal(strike.committed, true)
  assert.equal(strike.turn, 0)
  const at = (time: number) => {
    strike.time = time
    return { cutting: strike.cutting, turn: strike.turn }
  }
  assert.equal(at(seaxStab.hit[0] - 0.01).cutting, false)
  assert.equal(at(seaxStab.hit[0]).cutting, true)
  assert.equal(at(seaxStab.hit[1] + 0.01).cutting, false)
  assert.ok(Math.abs(at(1.0).turn - seaxStab.turn) < 1e-9, 'fully turned in the lunge')
  assert.equal(at(seaxStab.to).turn, 0)
  strike.time = seaxStab.from
  tick(sheath, strike, (seaxStab.to - seaxStab.from) / seaxStab.rate + 0.05)
  assert.equal(strike.playing, false)
  assert.equal(strike.committed, false)
  tick(sheath, strike, 0.5)
  assert.equal(strike.weight, 0)
})

test('a press during a stroke plays next; a late one is dropped', () => {
  const sheath = drawn()
  const strike = new Strike()
  strike.press(sheath)
  tick(sheath, strike, 0.3)
  assert.equal(strike.press(sheath), true)
  tick(sheath, strike, (seaxStab.to - seaxStab.from) / seaxStab.rate)
  assert.equal(strike.count, 2, 'the remembered press played')
  strike.time = seaxStab.buffer + 0.01
  assert.equal(strike.press(sheath), false)
  strike.reset()
  sheath.toggle()
  assert.equal(strike.press(sheath), false, 'not while sheathing')
  tick(sheath, strike, 0.1)
  assert.equal(strike.playing, false)
})

test('segments: closest points and distance', () => {
  const near = closestSegments([0, 0, 0], [1, 0, 0], [0.5, -1, 1], [0.5, 1, 1])
  assert.ok(Math.abs(near.distance2 - 1) < 1e-12)
  assert.deepEqual(near.blade, [0.5, 0, 0])
  const parallel = closestSegments([0, 0, 0], [0, 1, 0], [2, 0, 0], [2, 1, 0])
  assert.ok(Math.abs(parallel.distance2 - 4) < 1e-12)
  const point = closestSegments([1, 1, 1], [1, 1, 1], [0, 0, 1], [0, 2, 1])
  assert.ok(Math.abs(point.distance2 - 1) < 1e-12)
})

const post: Capsule = { x: 0, z: 0, y0: 0.8, y1: 1.7, radius: 0.18 }

test('a fast blade cannot pass through a target between frames', () => {
  // The point jumps from 1 m in front to 1 m behind in one frame.
  const contact = sweepHit([0.3, 1.2, 1.2], [0.0, 1.2, 1.0], [0.3, 1.2, -0.8], [0.0, 1.2, -1.0], post)
  assert.ok(contact, 'hit found inside the sweep')
  assert.ok(contact.at > 0 && contact.at < 1)
  assert.ok(Math.abs(Math.hypot(contact.point[0], contact.point[2]) - post.radius) < 1e-6)
  assert.ok(contact.travel > 1.9)
})

test('a blade passing beside, above or below misses', () => {
  assert.equal(sweepHit([0.5, 1.2, 1], [0.4, 1.2, 0.8], [0.5, 1.2, -1], [0.4, 1.2, -0.8], post), undefined)
  assert.equal(sweepHit([0, 2.1, 1], [0, 2.1, 0.7], [0, 2.1, -1], [0, 2.1, -0.7], post), undefined)
  assert.equal(sweepHit([0, 0.3, 1], [0, 0.3, 0.7], [0, 0.3, -1], [0, 0.3, -0.7], post), undefined)
  // Standing still inside the target counts (a slow push).
  assert.ok(sweepHit([0, 1.2, 0.5], [0, 1.2, 0.1], [0, 1.2, 0.5], [0, 1.2, 0.1], post))
})

test('each stroke hits each target once', () => {
  const log = new HitLog()
  assert.equal(log.first(1, 'dummy'), true)
  assert.equal(log.first(1, 'dummy'), false)
  assert.equal(log.first(1, 'other'), true)
  assert.equal(log.first(2, 'dummy'), true)
})

test('the dummy sways away from a blow and settles', () => {
  const sway = new Sway()
  sway.push(0, -1, 1) // struck toward -Z
  sway.update(0.05)
  assert.ok(sway.x < 0, 'tips toward -Z')
  assert.ok(Math.abs(sway.z) < 1e-9)
  let peak = 0
  for (let i = 0; i < 300; i++) {
    sway.update(1 / 60)
    peak = Math.max(peak, Math.abs(sway.x))
  }
  assert.ok(peak <= 0.35)
  assert.ok(Math.abs(sway.x) < 0.01, 'settled after five seconds')
  sway.update(10) // a long frame stays stable
  assert.ok(Number.isFinite(sway.x))
})

test('combat sounds are finite, bounded and repeatable', () => {
  for (const kind of ['swing', 'straw', 'hit', 'block'] as const) {
    const a = combatWave(kind, 22050, 1)
    const b = combatWave(kind, 22050, 1)
    assert.deepEqual(a, b)
    let peak = 0
    for (const v of a) {
      assert.ok(Number.isFinite(v))
      peak = Math.max(peak, Math.abs(v))
    }
    assert.ok(peak > 0.05 && peak <= 2, kind + ' peak ' + peak)
  }
})

test('only a buffered attack plays a follow-up, alternating during a long chain', () => {
  const sheath = drawn(), strike = new Strike()
  strike.press(sheath)
  strike.update(0, sheath)
  for (const expected of [false, true, false, true]) {
    assert.equal(strike.followUp, expected)
    if (strike.count < 4) strike.press(sheath)
    tick(sheath, strike, 1.36)
  }
  assert.equal(strike.playing, false)
  strike.press(sheath)
  strike.update(0, sheath)
  assert.equal(strike.followUp, false)
  assert.equal(strike.count, 5)
})

test('a caught blow recoils, withdraws and clears on the next stroke', () => {
  const blade = drawn(),
    strike = new Strike()
  strike.press(blade, 'light', 1, 'axe')
  strike.update(0, blade)
  strike.update(0.34, blade)
  const caught = strike.time
  assert.ok(strike.cutting)
  strike.contact(true)
  strike.update(0.06, blade)
  assert.ok(strike.recoil > 0.95 && strike.sample < caught && !strike.cutting)
  strike.press(blade, 'light', 1, 'axe')
  strike.update(0.31, blade)
  assert.equal(strike.bodyWeight, 0)
  assert.equal(strike.recoil, 0)
  while (strike.count === 1 && strike.playing) strike.update(1 / 60, blade)
  assert.equal(strike.count, 2)
  assert.ok(!strike.caught)
  strike.update(0.35, blade)
  assert.ok(strike.cutting)
  strike.contact()
  strike.update(0.05, blade)
  assert.ok(strike.cutting && strike.recoil > 0.25 && strike.recoil < 0.4)
  strike.reset()
  assert.equal(strike.chain, 0)
  assert.equal(strike.link, 0)
  assert.equal(strike.recoil, 0)
})

test('weapon timing crosses phase boundaries independently of update frequency', () => {
  const blade = drawn()
  for (const style of ['sword', 'axe', 'dane', 'spear', 'longSpear'] as const) {
    const run = (n: number) => {
      const s = new Strike()
      s.press(blade, 'heavy', 1, style)
      s.update(0, blade)
      for (let i = 0; i < n; i++) s.update(1.15 / n, blade)
      return s.time
    }
    assert.ok(Math.abs(run(1) - run(97)) < 1e-7, style)
  }
})

test('finishing transfer needs a weak opponent in reach and releases on block', () => {
  for (const [kind, range, hp, finish] of [
    ['heavy', 1.3, 1, true],
    ['heavy', 1.3, 2, false],
    ['light', 1.3, 1, false],
    ['heavy', 3, 1, false],
  ] as const) {
    const blade = drawn()
    const strike = new Strike()
    strike.press(blade, kind, 1, 'axe')
    strike.update(0, blade)
    strike.focus(range, false, hp)
    assert.equal(strike.finishing, finish)
    for (let i = 0; i < 100 && strike.time < 0.8; i++) strike.update(1 / 60, blade)
    assert.ok(strike.drive > 0)
    strike.contact(true)
    strike.update(0.4, blade)
    assert.ok(!strike.cutting && !strike.drive)
    strike.reset()
    assert.ok(!strike.finishing)
  }
})
