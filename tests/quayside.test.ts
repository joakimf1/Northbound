import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group } from 'three'
import { dressQuay } from '../src/world/quayside.ts'

test('quay details stay attached and clear the goods and forge entrance', () => {
  const forge = new Group(), market = new Group()
  const update = dressQuay(forge, market)
  const sign = forge.getObjectByName('ravnhavn:forge/hammer')!
  const scales = market.getObjectByName('ravnhavn:market/scales')!
  const gull = market.getObjectByName('ravnhavn:market/gull')!
  const head = gull.getObjectByName('gull:head')!
  assert.ok(new Box3().setFromObject(sign).min.y > 2)
  const perch = gull.position.clone()
  for (let i = 0; i < 60; i++) {
    update(i / 10, 3)
    assert.ok(new Box3().setFromObject(scales).min.y > 1.36)
    assert.ok(gull.position.equals(perch))
    assert.ok(Math.abs(head.rotation.y) < .85)
  }
  update(1, 0)
  const glance = head.rotation.y
  assert.equal(Math.abs(scales.rotation.x), 0)
  update(4, 2)
  assert.ok(glance * head.rotation.y < 0)
  assert.ok(Math.abs(scales.rotation.x) > .01)
})
