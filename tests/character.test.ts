import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor, speeds, type Command } from '../src/character/motor.ts'
import { Animator, footPath, stride } from '../src/character/animation.ts'
import { bindRig } from '../src/character/rig.ts'
import { STEP } from '../src/core/clock.ts'
import { spawn } from '../src/world/course.ts'

await RAPIER.init()
const forward: Command = { x: 0, z: -1, pace: 'jog', jump: false }
function advance(m: Motor, n: number, cmd = forward) {
  for (let i = 0; i < n; i++) m.step(STEP, cmd)
  return m.current
}

test('stairs and 22 degree incline climb, 50 degree incline blocks', () => {
  const m = new Motor()
  for (const x of [0, -5, 5]) {
    m.reset({ x, z: 19 })
    const p = advance(m, 140)
    assert.ok(p.grounded)
    if (x === 5) assert.ok(p.z >= 16 && p.y < 1)
    else assert.ok(p.z < 12.6 && p.y > 2.23)
  }
  m.dispose()
})
test('wall blocks both capsule and camera, open ray ignores player', () => {
  const m = new Motor()
  m.reset({ x: 3, z: 10 })
  const origin = { x: 3, y: 2, z: 10 }
  const d = m.cameraDistance(origin, { x: 0, y: 0, z: -1 }, 5)
  assert.ok(d > 1 && d < 1.5)
  assert.equal(m.cameraDistance(origin, { x: 0, y: 0, z: 1 }, 5), 5)
  const p = advance(m, 90)
  assert.ok(p.z >= 8.79 && p.speed < 0.05)
  m.dispose()
})
test('jump is edge triggered, second impulse ignored, player lands', () => {
  const m = new Motor()
  const idle = { ...forward, z: 0 }
  advance(m, 4, idle)
  const jump = { ...idle, jump: true }
  advance(m, 1, jump)
  const vy = advance(m, 10, idle).vy
  assert.ok(advance(m, 1, jump).vy < vy)
  assert.ok(m.current.y > 1.5 && !m.current.grounded)
  assert.ok(advance(m, 50, idle).grounded)
  m.dispose()
})
test('normalized diagonal speed, braking and automatic pier recovery', () => {
  const m = new Motor()
  m.reset({ x: -9, z: 22 })
  assert.ok(
    Math.abs(
      advance(m, 32, { ...forward, pace: 'sprint', x: 1 }).speed -
        speeds.sprint,
    ) < 0.02,
  )
  assert.ok(advance(m, 25, { ...forward, z: 0 }).speed < 0.05)
  m.reset(spawn)
  let recovered = false
  for (let i = 0; i < 230; i++)
    if (m.step(STEP, forward)) {
      recovered = true
      break
    }
  assert.ok(recovered)
  assert.equal(m.current.z, spawn.z)
  m.dispose()
})
test('each gait keeps stance travel equal to ground travel', () => {
  for (const speed of Object.values(speeds)) {
    const { contact, length } = stride(speed)
    const distance =
      footPath(0, speed).forward - footPath(contact, speed).forward
    assert.ok(Math.abs(distance - contact * length) < 1e-6)
  }
})
test('generated GLB binds all sockets and drives a finite skeleton', async () => {
  const bytes = await readFile('public/assets/traveller.glb')
  const model = await new GLTFLoader().parseAsync(
    Uint8Array.from(bytes).buffer,
    '',
  )
  const rig = bindRig(model.scene, 'northbound-v1')
  assert.equal(rig.sockets.rightHand.parent, rig.right.hand)
  const animator = new Animator(),
    m = new Motor()
  for (const mode of ['Walk', 'Jog', 'Sprint', 'Jump', 'Idle'] as const) {
    for (let i = 0; i < 60; i++) animator.update(rig, m.current, STEP, mode)
    rig.root.updateMatrixWorld(true)
    rig.root.traverse((node) =>
      assert.ok(node.matrixWorld.elements.every(Number.isFinite)),
    )
  }
  m.dispose()
})
