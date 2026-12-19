import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor } from '../src/character/motor.ts'
import { createLand } from '../src/world/cove.ts'
import { regionTile, keysAt, regionHeight } from '../src/world/region.ts'
await RAPIER.init()
const land = createLand()
test('outer tiles match cove and adjacent tile edges exactly', () => {
  const a = regionTile('0,3'),
    b = regionTile('0,4')
  for (let k = 0; k <= 50; k++) {
    assert.equal(a.positions[k * 3 + 1], land.height(k, 150))
    assert.equal(a.positions[(2550 + k) * 3 + 1], b.positions[k * 3 + 1])
  }
  assert.deepEqual(a.trees, regionTile('0,3').trees)
  assert.equal(keysAt(999, 999, 1).length, 9)
  assert.equal(keysAt(1999, 1999, 1).length, 4)
  assert.equal(keysAt(0, 0, 1).length, 0)
})
test('walk from cove over two seams and unload distant collision on return', () => {
  const m = new Motor(land)
  m.reset({ x: 0, z: 146 }, land.height(0, 146))
  for (let i = 0; i < 790; i++)
    assert.equal(
      m.step(1 / 60, { x: 0, z: 1, pace: 'sprint', jump: false }),
      false,
    )
  assert.ok(m.current.z > 201, String(m.current.z))
  assert.ok(
    Math.abs(m.current.y - regionHeight(m.current.x, m.current.z)) < 0.12,
  )
  assert.equal(m.loadedTiles, 9)
  m.reset({ x: 0, z: 960 }, regionHeight(0, 960))
  assert.ok(m.loadedTiles <= 9)
  m.reset({ x: 0, z: 3 })
  assert.equal(m.loadedTiles, 0)
  m.dispose()
})

import { river, spring } from '../src/world/ecology.ts'
import { creek, creekLevel } from '../src/world/cove.ts'
test('headwater joins the old channel and flows downhill over a step', () => {
  assert.equal(river(150), creekLevel(150))
  for (let z = 150; z <= spring; z += 0.5) {
    assert.ok(river(z) > river(z - 0.5))
    assert.ok(regionHeight(creek(z), z) < river(z), String(z))
  }
  assert.ok(river(227) - river(224) > 4)
})
