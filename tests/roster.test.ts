import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP } from '@gltf-transform/extensions'
import { createLand, creek, hutDistance } from '../src/world/cove.ts'
import { offsetFor, residents, stepAt, yawToward } from '../src/world/roster.ts'

const land = createLand()

test('resident ids and files are unique and well formed', () => {
  assert.equal(new Set(residents.map((r) => r.id)).size, residents.length)
  assert.equal(new Set(residents.map((r) => r.file)).size, residents.length)
  for (const r of residents) {
    assert.match(r.id, /^ravnhavn:npc\/[a-z-]+$/)
    assert.ok(r.routine.length > 0)
    assert.ok(r.stature > 1.5 && r.stature < 2, r.id + ' stature')
    for (const step of r.routine) assert.ok(step.seconds > 0)
  }
})

test('residents stand on clear ground, apart from each other', () => {
  for (const r of residents) {
    if (r.y === undefined) {
      assert.ok(land.height(r.x, r.z) > 0.8, r.id + ' is in the water')
      assert.ok(hutDistance(r.x, r.z) > 0.8, r.id + ' is inside the hut')
      assert.ok(Math.abs(r.x - creek(r.z)) > 2.5, r.id + ' is in the creek')
    }
    for (const t of land.trees) {
      assert.ok(
        Math.hypot(t.x - r.x, t.z - r.z) > 1 + t.size * 0.04,
        r.id + ' is inside a tree',
      )
    }
    for (const rock of land.rocks) {
      assert.ok(
        Math.hypot(rock.x - r.x, rock.z - r.z) > 0.6 + rock.size * 0.5,
        r.id + ' is inside a rock',
      )
    }
  }
  for (const a of residents)
    for (const b of residents)
      if (a !== b)
        assert.ok(
          Math.hypot(a.x - b.x, a.z - b.z) > 1.2,
          a.id + ' crowds ' + b.id,
        )
})

test('yawToward turns the -Z forward axis toward the target', () => {
  const look = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })
  for (const [x, z] of [
    [0, -5],
    [5, 0],
    [0, 5],
    [-3, -4],
  ] as const) {
    const f = look(yawToward({ x: 0, z: 0 }, { x, z }))
    const length = Math.hypot(x, z)
    assert.ok(Math.abs(f.x - x / length) < 1e-9)
    assert.ok(Math.abs(f.z - z / length) < 1e-9)
  }
})

test('routines wrap around and offsets are stable', () => {
  const routine = [
    { clip: 'A', seconds: 2 },
    { clip: 'B', seconds: 3 },
  ]
  assert.equal(stepAt(routine, 0).clip, 'A')
  assert.equal(stepAt(routine, 1.99).clip, 'A')
  assert.equal(stepAt(routine, 2).clip, 'B')
  assert.equal(stepAt(routine, 5).clip, 'A')
  assert.equal(stepAt(routine, -0.5).clip, 'B')
  assert.equal(offsetFor('x'), offsetFor('x'))
  assert.ok(offsetFor('x') >= 0 && offsetFor('x') < 1)
})

test('every routine clip exists in the resident GLB', async () => {
  const io = new NodeIO().registerExtensions([EXTTextureWebP])
  for (const r of residents) {
    const doc = await io.read('public/assets/characters/' + r.file)
    const names = new Set(
      doc
        .getRoot()
        .listAnimations()
        .map((a) => a.getName()),
    )
    for (const step of r.routine)
      assert.ok(names.has(step.clip), r.id + ' lacks clip ' + step.clip)
  }
})

import { sites, cleared } from '../src/world/sites.ts'
test('market, workshop and boat frames clear residents, pier and trees', () => {
  assert.equal(new Set(sites.map((s) => s.id)).size, 3)
  for (const r of residents)
    assert.equal(cleared(r.x, r.z, 0.36), false, r.name)
  for (const t of land.trees) assert.equal(cleared(t.x, t.z, 1), false)
  for (let z = -6; z <= 25; z += 0.2) assert.equal(cleared(0, z, 1.45), false)
})
