import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  band,
  cardShare,
  cutoff,
  farSwitch,
  share,
  treeLevels,
} from '../src/world/tree-lod.ts'

const range = 42
const total = (d: number) => {
  const l = treeLevels(d, range)
  return share(l.near) + share(l.far) + cardShare(d)
}

test('outside the bands a tree draws one level in full', () => {
  assert.deepEqual(treeLevels(10, range), { near: 1 })
  assert.deepEqual(treeLevels(60, range), { far: 1 })
  assert.deepEqual(treeLevels(100, range), {})
  assert.equal(cardShare(100), 1)
  assert.equal(cardShare(60), 0)
})

test('inside a band two levels share every fragment exactly once', () => {
  for (let d = range - band; d <= farSwitch + band; d += 0.25) {
    assert.ok(Math.abs(total(d) - 1) < 1e-9, 'distance ' + d)
    const l = treeLevels(d, range)
    const drawn = [l.near, l.far].filter((c) => c !== undefined)
    assert.ok(drawn.length + Math.ceil(cardShare(d)) <= 2)
  }
})

test('coverage moves smoothly from near to far', () => {
  let last = 1
  for (let d = range - band; d <= range + band; d += 0.5) {
    const near = share(treeLevels(d, range).near)
    assert.ok(near <= last + 1e-12)
    last = near
  }
  assert.equal(share(treeLevels(range, range).near), 0.5)
})

test('partners keep complementary halves of the dither range', () => {
  const l = treeLevels(range, range)
  // near keeps dither < 0.5, far keeps dither >= 0.5
  assert.equal(l.near, 0.5)
  assert.equal(l.far, 2.5)
  // The far level keeps dither < 0.5; the card takes the rest.
  assert.equal(treeLevels(farSwitch, range).far, 0.5)
  assert.equal(cardShare(farSwitch), 0.5)
})

test('no modelled level is left past the cutoff', () => {
  assert.equal(treeLevels(cutoff, range).far, undefined)
  assert.ok(share(treeLevels(cutoff - 0.5, range).far) > 0)
})
