import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Sheath, seaxStrokes } from '../src/character/draw.ts'

const run = (s: Sheath, seconds: number, step = 1 / 60) => {
  for (let t = 0; t < seconds; t += step) s.update(step)
}

test('a sheath draws, holds and sheathes in order', () => {
  const s = new Sheath()
  assert.equal(s.state, 'sheathed')
  assert.equal(s.inHand, false)
  assert.equal(s.toggle(), true)
  assert.equal(s.state, 'drawing')
  assert.equal(s.time, seaxStrokes.draw.from)
  // Toggling mid-transition is ignored.
  assert.equal(s.toggle(), false)
  const { from, to, rate } = seaxStrokes.draw
  run(s, (to - from) / rate + 0.1)
  assert.equal(s.state, 'drawn')
  assert.equal(s.inHand, true)
  run(s, 0.5)
  assert.ok(Math.abs(s.layers.stance - 1) < 1e-9 && s.layers.draw === 0)
  assert.ok(Math.abs(s.guard - 1) < 1e-9)
  assert.equal(s.toggle(), true)
  assert.equal(s.state, 'sheathing')
  assert.equal(s.inHand, true)
  const sh = seaxStrokes.sheathe
  run(s, (sh.to - sh.from) / sh.rate + 0.1)
  assert.equal(s.state, 'sheathed')
  assert.equal(s.inHand, false)
  run(s, 1)
  assert.deepEqual({ ...s.layers }, { draw: 0, sheathe: 0, stance: 0 })
  assert.equal(s.guard, 0)
})

test('the weapon changes hands at the grip time', () => {
  const s = new Sheath()
  s.toggle()
  s.time = seaxStrokes.draw.grip - 1e-3
  assert.equal(s.inHand, false)
  s.time = seaxStrokes.draw.grip
  assert.equal(s.inHand, true)
  s.reset()
  run(s, 0) // no-op
  s.toggle()
  run(s, 5)
  s.toggle()
  s.time = seaxStrokes.sheathe.grip - 1e-3
  assert.equal(s.inHand, true)
  s.time = seaxStrokes.sheathe.grip
  assert.equal(s.inHand, false)
})

test('the reach peaks at the grip and is zero outside its window', () => {
  const s = new Sheath()
  assert.equal(s.reach, 0)
  s.toggle()
  const { reach, grip } = seaxStrokes.draw
  s.time = reach[0]
  assert.equal(s.reach, 0)
  s.time = grip
  assert.equal(s.reach, 1)
  s.time = (reach[0] + grip) / 2
  assert.ok(s.reach > 0 && s.reach < 1)
  s.time = reach[1]
  assert.equal(s.reach, 0)
})

test('reset puts the weapon away at once and ignores bad frame times', () => {
  const s = new Sheath()
  s.toggle()
  run(s, 5)
  s.reset()
  assert.equal(s.state, 'sheathed')
  assert.equal(s.inHand, false)
  assert.deepEqual({ ...s.layers }, { draw: 0, sheathe: 0, stance: 0 })
  s.toggle()
  const before = s.time
  s.update(-1)
  assert.equal(s.time, before)
})

test('a loaded save can start with the weapon drawn and in guard', () => {
  const s = new Sheath()
  s.setDrawn()
  assert.equal(s.state, 'drawn')
  assert.equal(s.inHand, true)
  assert.equal(s.reach, 0)
  assert.deepEqual({ ...s.layers }, { draw: 0, sheathe: 0, stance: 1 })
  assert.equal(s.guard, 1)
  assert.equal(s.toggle(), true)
  assert.equal(s.state, 'sheathing')
})

test('held props ease into stance and reverse without restarting a draw', () => {
  const state = new Sheath()
  state.ready(true)
  assert.equal(state.guard, 0)
  run(state, .1)
  const midway = state.guard
  assert.ok(midway > 0 && midway < 1)
  state.ready(false)
  assert.equal(state.guard, midway)
  assert.equal(state.reach, 0)
  run(state, .5)
  assert.equal(state.guard, 0)
  assert.equal(state.layers.stance, 0)
})
