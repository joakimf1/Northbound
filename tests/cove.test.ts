import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Mesh } from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createLand, start, creek, creekLevel } from '../src/world/cove.ts'
import { Motor } from '../src/character/motor.ts'
import { Animator } from '../src/character/animation.ts'
import { mantle } from '../src/character/mantle.ts'
import { bindRig } from '../src/character/rig.ts'
import { STEP } from '../src/core/clock.ts'
await RAPIER.init()
const land = createLand()
test('trail leads continuously to the pier, away from lab geometry', () => {
  const m = new Motor(land)
  m.reset(start, land.height(start.x, start.z))
  for (let i = 0; i < 460; i++) {
    assert.equal(m.step(STEP, { x: 0, z: -1, pace: 'jog', jump: false }), false)
    const p = m.current
    if (p.z > 4.3) assert.ok(Math.abs(p.y - land.height(p.x, p.z)) < 0.08)
  }
  assert.ok(m.current.z < 1 && m.current.grounded)
  assert.ok(Math.abs(m.current.y - 0.915) < 0.015)
  m.dispose()
})
test('cabin walls stop movement and the creek bed stays below the surface', () => {
  const m = new Motor(land)
  m.reset({ x: -7, z: 19 }, land.height(-7, 19))
  for (let i = 0; i < 90; i++)
    m.step(STEP, { x: 0, z: -1, pace: 'jog', jump: false })
  assert.ok(m.current.z > 15.8 && m.current.z < 16.1)
  for (let z = 2; z < 148; z++)
    assert.ok(land.height(creek(z), z) < creekLevel(z))
  m.dispose()
})
test('stride phase follows distance at 30, 60 and 144 Hz, cloak trails turns', async () => {
  const bytes = await readFile('public/assets/traveller.glb')
  const model = await new GLTFLoader().parseAsync(
    Uint8Array.from(bytes).buffer,
    '',
  )
  const rig = bindRig(model.scene, 'northbound-v1')
  const cloth = mantle(rig)
  const mesh = rig.root.children.at(-1) as Mesh
  const pos = mesh.geometry.attributes.position!
  const m = new Motor()
  for (const fps of [30, 60, 144]) {
    const a = new Animator()
    for (let i = 0; i <= fps; i++) {
      const p = { ...m.current, z: (-1.55 * i) / fps, speed: 1.55 }
      a.update(rig, p, 1 / fps, 'Live')
      cloth(1 / fps, 0, p.speed, 0)
    }
    assert.ok(Math.abs(a.phase - (1.55 / 1.42 - 1)) < 0.0001)
  }
  const hem = pos.count - 25
  const before = pos.getX(hem)
  for (let i = 0; i < 35; i++) cloth(STEP, 0.06 * i, 5.6, 0)
  assert.ok(Math.abs(pos.getX(hem) - before) > 0.12)
  assert.ok(pos.getZ(hem) > 0.55)
  assert.ok(pos.array.every(Number.isFinite))
  m.dispose()
})

test('camera sweeps stop before the cabin and tree trunks without extending short offsets', () => {
  const m = new Motor(land)
  m.reset(start, land.height(start.x, start.z))
  m.step(STEP, { x: 0, z: 0, pace: 'walk', jump: false })
  const wall = { x: -7, y: 3, z: 16 }
  const forward = { x: 0, y: 0, z: -1 }
  const reach = m.cameraDistance(wall, forward, 0.64)
  assert.ok(reach > 0.19 && reach < 0.26)
  assert.equal(m.cameraDistance(wall, forward, 0.02), 0.02)
  const t = land.trees[0]!
  const trunk = m.cameraDistance({ x: t.x, y: t.y + 1, z: t.z + 1 }, forward, 4)
  assert.ok(trunk <= 1 - 0.019 * t.size - 0.16)
  m.dispose()
})
