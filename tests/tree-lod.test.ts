import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  band,
  cutoff,
  farSwitch,
  share,
  treeLevels,
} from '../src/world/tree-lod.ts'

const range = 42
const total = (d: number) => {
  const l = treeLevels(d, range)
  return share(l.near) + share(l.far) + share(l.horizon)
}

test('outside the bands a tree draws one level in full', () => {
  assert.deepEqual(treeLevels(10, range), { near: 1 })
  assert.deepEqual(treeLevels(60, range), { far: 1 })
  assert.deepEqual(treeLevels(100, range), { horizon: 2 })
})

test('inside a band two levels share every fragment exactly once', () => {
  for (let d = range - band; d <= farSwitch + band; d += 0.25) {
    assert.ok(Math.abs(total(d) - 1) < 1e-9, 'distance ' + d)
    const l = treeLevels(d, range)
    const drawn = [l.near, l.far, l.horizon].filter((c) => c !== undefined)
    assert.ok(drawn.length <= 2)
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
  const h = treeLevels(farSwitch, range)
  assert.equal(h.far, 0.5)
  assert.equal(h.horizon, 2.5)
})

test('horizon trees fade out before the cutoff', () => {
  assert.equal(share(treeLevels(cutoff - 2 * band, range).horizon), 1)
  const mid = share(treeLevels(cutoff - band, range).horizon)
  assert.ok(mid > 0.4 && mid < 0.6)
  assert.equal(treeLevels(cutoff, range).horizon, undefined)
})
