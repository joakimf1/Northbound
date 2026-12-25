import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3, SkinnedMesh } from 'three'
import { rigAsset } from './fighter.ts'
import { grovePose } from '../src/hollows/huldra.ts'

test('the shipped grove rig turns, looks back, blinks and returns with her feet on the bank', async () => {
  const { scene } = await rigAsset('huldra')
  const pose = grovePose(scene)
  const bone = (name: string) => scene.getObjectByName(name)!
  const left = bone('FootL'),
    right = bone('FootR')
  const start = left.position.clone(),
    end = right.position.clone()
  const brush = bone('Brush')
  const tip = () => brush.getWorldPosition(new Vector3())
  const initial = tip()
  let blink = false,
    turned = false,
    step = false
  let skins = 0
  scene.traverse((child) => {
    if (child instanceof SkinnedMesh) {
      skins++
      assert.ok(child.skeleton.bones.some((joint) => joint === bone('Gaze')))
    }
  })
  assert.ok(skins > 0)
  for (let i = 0; i < 600; i++) {
    const opacity = pose.update(1 / 60, 0, 2, 1.58, false)
    if (i > 30) assert.equal(opacity, 1)
    if (i === 90) assert.ok(tip().distanceTo(initial) > 0.01)
    if (i === 110) assert.ok(Math.abs(scene.rotation.y) < 0.02)
    if (bone('Blink').scale.y < 0.2) blink = true
    if (scene.rotation.y > 2.7 && bone('Gaze').rotation.y < -0.5) turned = true
    if (left.position.y > start.y + 0.03 || right.position.y > end.y + 0.03) step = true
    assert.ok(Math.min(left.position.y - start.y, right.position.y - end.y) > -1e-6)
    assert.ok(Math.min(left.position.y - start.y, right.position.y - end.y) < 1e-6)
  }
  assert.ok(blink && step && turned)
  assert.ok(Math.abs(scene.rotation.y) < 0.02)
  assert.ok(left.position.distanceTo(start) < 1e-6 && right.position.distanceTo(end) < 1e-6)
})

test('a startled Huldra turns away, fades and waits for the grove to be calm', async () => {
  const { scene } = await rigAsset('huldra')
  const pose = grovePose(scene)
  const update = (dt: number, leave: boolean) => pose.update(dt, 1, 3, 1.58, leave)
  assert.equal(update(1, true), 0)
  assert.equal(update(0.1, false), 0)
  assert.equal(update(0.6, false), 1)
  assert.equal(update(1.5, true), 1)
  assert.ok(scene.rotation.y > 3.6)
  const fading = update(0.5, true)
  assert.ok(fading > 0 && fading < 1)
  assert.equal(update(0, true), fading)
  assert.equal(update(0.6, true), 0)
  pose.reset()
  assert.equal(update(0.6, false), 1)
  assert.equal(scene.rotation.y, 1)
})

test('the first conversation releases the path, shows the hollow, then ends the encounter', async (t) => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { witnesses } = await import('../src/hollows/spirits.ts')
  const { newGame } = await import('../src/save/session.ts')
  const { mystery } = await import('../src/hollows/lore.ts')
  const { Encounters } = await import('../src/hollows/encounters.ts')
  const { grove } = await import('../src/hollows/layout.ts')
  const shipped = await rigAsset('huldra')
  const game = newGame()
  game.clock.state.seconds = 5.75 * 3600
  const ground = () => grove.grade
  const at = { x: grove.x, z: grove.z + 2, y: grove.grade }
  const pass = () => {}
  const encounter = new Encounters(game, { feedback: pass, mighty: () => false, say: pass }, pass)
  const views = witnesses(game, ground, encounter)
  const actor = views.root.getObjectByName('ravnhavn:hollows/huldra')!
  const load = t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => shipped)
  const tick = (dt: number) => views.update(at, true, dt, 0)
  tick(0.1)
  await new Promise((resolve) => setImmediate(resolve))
  tick(0.6)
  assert.equal(load.mock.calls[0]?.arguments[0], '/assets/characters/huldra.glb')
  assert.equal(views.bodies.length, 1)
  assert.match(mystery(game, at, ground, pass, true)!, /wool/)
  tick(1.49)
  assert.equal(views.bodies.length, 0)
  assert.ok(actor.visible)
  assert.ok(actor.children[0]!.rotation.y > 2.7)
  tick(1.1)
  assert.equal(actor.visible, false)
  assert.equal(mystery(game, at, ground, pass, true), undefined)
})
