import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Guard, blockClip, parryWindow } from '../src/character/guard.ts'
import { Sheath } from '../src/character/draw.ts'
import { Strike } from '../src/character/strike.ts'

const drawn = () => {
  const s = new Sheath()
  s.setDrawn()
  return s
}
const hold = (g: Guard, seconds: number, want: boolean, sheath = drawn(), strike?: Strike) => {
  for (let t = 0; t < seconds; t += 1 / 60) g.update(1 / 60, want, sheath, strike)
}

test('the guard rises, covers once mostly up and parries only at first', () => {
  const g = new Guard()
  const sheath = drawn()
  hold(g, 0.05, true, sheath)
  assert.equal(g.up, false, 'still rising')
  hold(g, 0.1, true, sheath)
  assert.equal(g.up, true)
  assert.equal(g.parrying, true)
  hold(g, parryWindow, true, sheath)
  assert.equal(g.up, true)
  assert.equal(g.parrying, false)
  assert.ok(g.time <= blockClip.hold)
})

test('letting go lowers the guard; raising it again opens a new parry', () => {
  const g = new Guard()
  const sheath = drawn()
  hold(g, 1, true, sheath)
  hold(g, 0.5, false, sheath)
  assert.equal(g.up, false)
  assert.equal(g.weight, 0)
  hold(g, 0.15, true, sheath)
  assert.equal(g.parrying, true)
})

test('no guard with the blade sheathed or during a stroke', () => {
  const g = new Guard()
  hold(g, 0.5, true, new Sheath())
  assert.equal(g.held, false)
  assert.equal(g.weight, 0)
  const sheath = drawn()
  const strike = new Strike()
  strike.press(sheath)
  strike.update(1 / 60, sheath)
  hold(g, 0.5, true, sheath, strike)
  assert.equal(g.up, false)
})
