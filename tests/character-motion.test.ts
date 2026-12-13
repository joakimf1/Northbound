import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clothMotion } from '../src/character/cloth-motion.ts'
import { Vector4 } from 'three'
import { blinkAt, expression } from '../src/character/expression.ts'

const still = { forward: 0, side: 0, yaw: 0, turn: 0, vy: 0 }

test('the hem follows motion at different frame rates while the collar stays pinned', () => {
  const run = (hz: number) => {
    const cloth = clothMotion(16)
    for (let i = 0; i < hz; i++)
      cloth.advance(1 / hz, { ...still, forward: 4, turn: 2 }, .6, 0)
    assert.equal(cloth.pitch[0], 0)
    assert.equal(cloth.roll[0], 0)
    assert.ok(cloth.pitch[16]! > .3 && cloth.roll[16]! > .04)
    return cloth
  }
  const a = run(30), b = run(120)
  assert.ok(Math.abs(a.pitch[16]! - b.pitch[16]!) < .001)
  assert.ok(Math.abs(a.roll[16]! - b.roll[16]!) < .001)
  for (let i = 0; i < 120; i++) a.advance(1 / 60, still, 0, 0)
  assert.ok(Math.abs(a.pitch[16]!) < .001 && Math.abs(a.roll[16]!) < .001)
})

test('sitting folds the lower cloth and a slow frame cannot destabilize it', () => {
  const cloth = clothMotion(16)
  for (let i = 0; i < 60; i++) cloth.advance(1 / 60, still, 0, 1)
  assert.ok(cloth.pitch[16]! > 1.3 && cloth.pitch[4]! < .01)
  cloth.advance(5, { ...still, vy: -28 }, 2, 0)
  assert.ok(cloth.pitch.every(angle => Number.isFinite(angle) && Math.abs(angle) < 1.6))
})

test('blinks close, reopen and stay out of phase across residents', () => {
  assert.equal(blinkAt(1.68, 0), 1)
  assert.equal(blinkAt(1.68, 1.73), 0)
  assert.equal(blinkAt(1.81, 0), 0)
  assert.ok(blinkAt(1.64, 0) > 0 && blinkAt(1.64, 0) < 1)
  assert.equal(blinkAt(1.68 + 12.8, 0), 1)
})

test('the packed village accessories retain their attachment names and meshes', () => {
  const data = readFileSync(new URL('../public/assets/items/village-goods.glb', import.meta.url))
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  for (const name of ['willow-basket', 'coil', 'belt-purse']) {
    const node = gltf.nodes.find((n: { name: string }) => n.name === name)
    assert.ok(gltf.meshes[node.mesh].primitives.length > 0, name)
  }
})

test('cloth trails a sidestep in the rotated traveller frame', () => {
  const cloth = clothMotion(8)
  for (let i = 0; i < 60; i++) cloth.advance(1 / 60, { ...still, side: 2 }, 0, 0)
  assert.ok(cloth.roll[8]! > .1)
})

test('only the speaking resident moves their jaw and it relaxes after dialogue', () => {
  const face = expression(new Vector4(0, 1.6, .03, 1), 0)
  const shader = {
    uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <map_fragment>',
  } as Parameters<typeof face.shader>[0]
  face.shader(shader, 'costume')
  const state = shader.uniforms.expressionState!.value as Vector4
  face.update(.04, false)
  assert.equal(state.y, 0)
  face.update(.04, true)
  assert.ok(state.y > .5)
  face.update(.05, false)
  assert.equal(state.y, 0)
})
