import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Impact, stopScale } from '../src/combat/impact.ts'

test('a blow slows the fighters briefly, then time runs at full speed', () => {
  const i = new Impact()
  assert.equal(i.update(1 / 60), 1)
  i.hit(1)
  assert.equal(i.update(1 / 60), stopScale)
  let stopped = 1 / 60
  while (i.update(1 / 60) !== 1) stopped += 1 / 60
  assert.ok(stopped >= 0.08 && stopped <= 0.11, String(stopped))
})

test('stronger blows stop longer and shake harder; shakes fade', () => {
  const light = new Impact(),
    heavy = new Impact()
  light.hit(0)
  heavy.hit(1)
  assert.ok(heavy.stop > light.stop)
  assert.ok(heavy.shake > light.shake)
  for (let t = 0; t < 1; t += 1 / 60) heavy.update(1 / 60)
  assert.equal(heavy.shake, 0)
})

test('shakes add up to at most full trauma', () => {
  const i = new Impact()
  for (let n = 0; n < 10; n++) i.hit(1)
  assert.equal(i.trauma, 1)
  assert.equal(i.shake, 1)
})
