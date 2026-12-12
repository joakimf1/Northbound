import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { FixedClock, STEP } from '../src/core/clock.ts'
import { FloatTest, markerId } from '../src/world/physics.ts'
import { Models } from '../src/assets/models.ts'

test('interpolated motion agrees across render rates', () => {
  function sample(fps: number) {
    const clock = new FixedClock()
    const physics = new FloatTest()
    let alpha = 0
    for (let i = 0; i < fps; i++) {
      alpha = clock.advance(1 / fps, (dt) => physics.step(dt))
    }
    return physics.sampleHeight(markerId, alpha)
  }
  for (const fps of [30, 60, 90, 144]) {
    assert.ok(Math.abs(sample(fps) - 0.09 * Math.sin((1 - STEP) * 1.6)) < 1e-10)
  }
})

test('a stall has bounded work and does not leave a backlog', () => {
  let ticks = 0
  const clock = new FixedClock()
  clock.advance(20, () => ticks++)
  assert.equal(ticks, 6)
  clock.advance(0, () => ticks++)
  assert.equal(ticks, 6)
})

test('model loading retries failures and clones each instance at meter scale', async () => {
  const loader = new GLTFLoader()
  let calls = 0
  loader.loadAsync = async () => {
    if (++calls === 1) throw new Error('Offline')
    return { scene: new Group(), animations: [] } as unknown as GLTF
  }
  const models = new Models(
    new Map([
      [
        'test',
        {
          url: 'example.glb',
          attribution: 'Test fixture',
          metersPerUnit: 0.01,
        },
      ],
    ]),
    loader,
  )
  await assert.rejects(models.instantiate('missing'), /Unregistered/)
  await assert.rejects(models.instantiate('test'), /Cannot load/)
  const [a, b] = await Promise.all([
    models.instantiate('test'),
    models.instantiate('test'),
  ])
  a.root.position.x = 2
  assert.equal(b.root.position.x, 0)
  assert.equal(b.root.scale.x, 0.01)
  assert.equal(calls, 2)
})

test('inline data URLs are parsed without fetching', async () => {
  const loader = new GLTFLoader()
  let fetched = 0
  let parsed: ArrayBuffer | undefined
  loader.loadAsync = async () => {
    fetched++
    throw new Error('Blocked by policy')
  }
  loader.parseAsync = async (data) => {
    parsed = data as ArrayBuffer
    return { scene: new Group(), animations: [] } as unknown as GLTF
  }
  const models = new Models(
    new Map([
      [
        'inline',
        {
          url: 'data:model/gltf-binary;base64,' + btoa('glTF\u0002'),
          attribution: 'Test fixture',
          metersPerUnit: 1,
        },
      ],
    ]),
    loader,
  )
  await models.instantiate('inline')
  assert.equal(fetched, 0)
  assert.deepEqual([...new Uint8Array(parsed!)], [103, 108, 84, 70, 2])
})
