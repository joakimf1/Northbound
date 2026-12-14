import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Group, Quaternion, Vector3, AnimationMixer, SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { rowingPose } from '../src/character/rowing.ts'
import type { Rig } from '../src/character/rig.ts'
import curl from '../src/character/oar-grip.json' with { type: 'json' }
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

test('both palm centres track the moving handles through the idle scan and fishing release', async () => {
  const { scene, animations } = await traveller()
  const body = new Group()
  scene.rotation.y = Math.PI
  body.add(scene)
  const sit = rowingPose(body, {} as Rig, scene)
  const hands = ['Left', 'Right'].map((side, i) => {
    const bone = scene.getObjectByName('mixamorig' + side + 'Hand')!
    const axes = curl.frames[i]!
    const centre = new Vector3().fromArray(axes, 3).multiplyScalar(.123)
      .addScaledVector(new Vector3().fromArray(axes, 6), -.04)
      .applyQuaternion(scene.quaternion)
      .applyQuaternion(bone.getWorldQuaternion(new Quaternion()).invert())
    return { bone, centre }
  })
  const mixer = new AnimationMixer(scene)
  mixer.clipAction(animations.find(a => a.name === 'Idle')!).play()
  body.rotation.y = Math.PI
  const view = {
    rider: { x: 0, y: 0, z: -.21, yaw: Math.PI },
    feet: [new Vector3(-.19, .148, .46), new Vector3(.19, .148, .46)],
    handTargets: [new Vector3(), new Vector3()],
    shaftAxes: [new Vector3(), new Vector3()],
    footRotation: body.quaternion.clone(), right: new Vector3(-1, 0, 0),
    pull: 0, onOars: 1, lineGrip: 0,
  } as const
  for (let i = 0; i <= 300; i++) {
    body.position.copy(view.rider)
    mixer.update(1 / 30)
    const pull = Math.sin(i / 8)
    for (const [j, side] of [-1, 1].entries()) {
      const handle = view.handTargets[j]!
      handle.set(side * (.32 - .052 * pull), .76 + .04 * Math.cos(i / 8), .08 + .135 * pull)
      view.shaftAxes[j]!.set(side * .66, .48, .28).sub(handle).normalize().multiplyScalar(-side)
    }
    const fishing = i === 300
    if (fishing) view.handTargets[1].set(.24, .77, .23)
    sit({ ...view, pull, onOars: Number(!fishing), lineGrip: Number(fishing) }, 1, 1)
    for (const [j, { bone, centre }] of hands.entries()) {
      if (fishing && j === 1) continue
      const at = centre.clone().applyQuaternion(bone.getWorldQuaternion(new Quaternion()))
        .add(bone.getWorldPosition(new Vector3()))
      const gap = at.distanceTo(view.handTargets[1 - j]!)
      assert.ok(gap < .003, bone.name + ' at frame ' + i + ' missed by ' + gap)
    }
  }
})
