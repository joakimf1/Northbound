import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { AnimationMixer, SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { oarGrip } from '../src/character/oar-grip.ts'

// Test the shipped player as well as the procedural fixture. Remove only the
// image references so the GLB can be sampled without a browser image decoder.
async function traveller() {
  const file = readFileSync('public/assets/characters/meshy-traveller-male.glb')
  const size = file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8', 20, 20 + size))
  json.materials = json.materials.map(() => ({}))
  delete json.images
  delete json.textures
  const header = Buffer.from(JSON.stringify(json))
  assert.ok(header.length <= size)
  file.fill(32, 20, 20 + size)
  header.copy(file, 20)
  return new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
}

test('all traveller clips keep the skinned skeleton finite throughout playback', async () => {
  const { scene, animations } = await traveller()
  const mixer = new AnimationMixer(scene)
  const skin = scene.getObjectByName('char1')
  assert.ok(skin instanceof SkinnedMesh)
  assert.ok(animations.length > 0)
  for (const clip of animations) {
    assert.ok(clip.validate() && clip.duration > 0, clip.name)
    const action = mixer.clipAction(clip).play()
    for (let t = 0; t < clip.duration; t += 1 / 60) {
      action.time = t
      mixer.update(0)
      scene.updateMatrixWorld(true)
      for (const bone of skin.skeleton.bones)
        assert.ok(bone.matrixWorld.elements.every(Number.isFinite), clip.name)
    }
    action.stop()
  }
})

test('each finger curl deforms only the intended hand', async () => {
  const { scene } = await traveller()
  const grip = oarGrip(scene)
  const skin = scene.getObjectByName('char1')
  assert.ok(grip && skin instanceof SkinnedMesh)
  const joints = skin.geometry.getAttribute('skinIndex')
  for (const [index, name] of ['RightHand', 'LeftHand'].entries()) {
    const delta = skin.geometry.morphAttributes.position![index]!
    let moved = 0
    for (let i = 0; i < delta.count; i++) {
      if (!delta.getX(i) && !delta.getY(i) && !delta.getZ(i)) continue
      assert.ok(skin.skeleton.bones[joints.getX(i)]!.name.endsWith(name))
      moved++
    }
    assert.ok(moved > 0)
  }
  grip.weight(1, 0)
  assert.deepEqual(skin.morphTargetInfluences, [1, 0])
  grip.weight(.75)
  assert.deepEqual(skin.morphTargetInfluences, [.75, .75])
})
