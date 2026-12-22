import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Group, Quaternion, Vector3, AnimationMixer, SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fallRig } from '../src/character/fall.ts'
import { droppedAxe } from '../src/character/dropped-axe.ts'
import { loadMeshyTraveller } from '../src/character/meshy.ts'
import { gear } from '../src/character/gear.ts'
import { registry } from '../src/items/kit.ts'
import { Equipment } from '../src/items/equipment.ts'
import { rowingPose } from '../src/character/rowing.ts'
import type { Rig } from '../src/character/rig.ts'
import curl from '../src/character/oar-grip.json' with { type: 'json' }
import { oarGrip } from '../src/character/oar-grip.ts'
import { fighter, rigAsset, traveller } from './fighter.ts'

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

test('the support palm stays on the moving haft through carry, guard and a whole string', async t=>{
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  for (const id of ['dane-axe','hunting-spear']) {
    const f=await fighter(id)
    let gap=0
    const step=(guard=0)=>{ f.step(1/60,1.6,[],guard); gap=Math.max(gap,f.palmGap()) }
    for(let i=0;i<48;i++)step(Math.sin(i/48*Math.PI))
    for(const kind of ['light','light','heavy'] as const){
      f.strike.press(f.blade,kind,1,f.style)
      for(let i=0;i<32;i++)step()
    }
    for(let i=0;i<150;i++)step()
    assert.equal(f.strike.count,3)
    assert.ok(gap<.006,id+' palm gap '+gap)
  }
})

test('a held climb keeps the supporting wrist on the rail without accumulating spine rotation', async t => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const actor = await loadMeshyTraveller()
  // The feet are coming up, the hands have reached the rail and the walk
  // clip holds a single sample. No new mixer value will reset a drifting bone.
  const grip = { x: 0, y: .94, z: -.68 }
  const pose = { x: 0, y: .73, z: 0, yaw: 0, speed: 0, side: 0, forward: 0,
    vy: 0, grounded: false, turn: 0,
    travel: { climb: { phase: .32, grip }, pitch: 0, bank: 0, trip: 0, pain: 0,
      sneak: 0, crawl: 0, brush: 0, water: 0 } }
  actor.root.position.set(pose.x, pose.y, pose.z)
  const head = new Vector3(), wrist = new Vector3(), held = new Vector3()
  const handle = new Vector3(grip.x + .21, grip.y + .065, grip.z)
  for (let i = 0; i < 75; i++) {
    actor.update(pose, 1/60, () => pose.y)
    actor.bones.head.getWorldPosition(head)
    actor.bones.rightHand.getWorldPosition(wrist)
    if (i === 10) held.copy(head)
    if (i > 10) {
      assert.ok(held.distanceTo(head) < .02, 'head drifted by ' + held.distanceTo(head))
      assert.ok(wrist.distanceTo(handle) < .05, 'missed rail by ' + wrist.distanceTo(handle))
    }
  }
})

test('rest pins the pelvis to its seat and the horn follows the hand only while drinking', async t => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const actor = await loadMeshyTraveller()
  const pose = { x:37, y:2, z:41, yaw:1, speed:0, side:0, forward:0, vy:0, grounded:true, turn:0 }
  actor.root.position.copy(pose)
  actor.root.rotation.y=pose.yaw
  const floor=()=>pose.y
  const hips=actor.model.getObjectByName('mixamorigHips')!
  const unseated = await loadMeshyTraveller()
  unseated.root.position.copy(pose)
  unseated.root.rotation.y = pose.yaw
  for(let i=0;i<62;i++)unseated.update(pose,1/60,floor)
  const standing=unseated.model.getObjectByName('mixamorigHips')!.getWorldPosition(new Vector3())
  const seat={kind:'bench' as const,x:37.5,y:2.41,z:41.32,yaw:1}
  const expected=new Vector3(seat.x,seat.y+.086,seat.z)
  for(let i=0;i<60;i++){
    actor.update(pose,1/60,floor,undefined,undefined,undefined,{kind:'sit',time:1+i/60,weight:1,seat})
    assert.ok(hips.getWorldPosition(new Vector3()).distanceTo(expected)<.005)
  }
  actor.update(pose,1/60,floor,undefined,undefined,undefined,{kind:'horn',time:1.2,weight:1})
  const horn=actor.root.getObjectByName('traveller:horn')!
  const hand=actor.bones.rightHand.getWorldPosition(new Vector3())
  assert.ok(horn.visible)
  assert.ok(Math.abs(horn.getWorldPosition(new Vector3()).distanceTo(hand)-.087)<.002)
  actor.update(pose,1/60,floor)
  assert.ok(!horn.visible)
  const recovered=hips.getWorldPosition(new Vector3())
  assert.ok(recovered.distanceTo(standing)<.01)
})

test('both duel rigs fall onto the ground, then restore the animated skeleton', async () => {
  for (const name of ['meshy-traveller-male', 'npc-frostfang-raider']) {
    const { scene } = await rigAsset(name)
    const fall = fallRig(scene, () => 0)
    assert.ok(fall)
    const hips = scene.getObjectByName('mixamorigHips')!
    const head = scene.getObjectByName('mixamorigHead')!
    const at = new Vector3()
    const original = hips.position.clone()
    const rotation = hips.quaternion.clone()
    for (let i = 0; i < 90; i++) {
      fall.restore()
      fall.update(2.35 - i / 60, 1 / 60, 0)
    }
    assert.ok(hips.getWorldPosition(at).y > .1 && at.y < .35, name)
    assert.ok(head.getWorldPosition(at).y > 0 && at.y < .6, name + ' ' + at.y)
    fall.restore()
    fall.update(0, 1 / 60, 0)
    assert.ok(hips.position.equals(original))
    assert.ok(hips.quaternion.equals(rotation))
  }
})

test('disarming the raider separates the actual axe and restores the original mesh', async () => {
  const { scene } = await rigAsset('npc-frostfang-raider')
  const hand = scene.getObjectByName('mixamorigRightHand')!
  const skin = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
  const original = skin.geometry
  const drop = droppedAxe(scene, hand, scene, () => 0)
  assert.ok(drop)
  for (let i = 0; i < 60; i++) drop.update(3.1 - i / 60, 1 / 60)
  const loose = scene.getObjectByName('fallen-axe') as SkinnedMesh
  assert.ok(loose?.visible && loose.position.y < .15)
  assert.ok(loose.geometry.index!.count > 60)
  assert.equal(skin.geometry.index!.count + loose.geometry.index!.count, original.index!.count)
  drop.update(0, 1 / 60)
  assert.ok(!loose.visible)
  assert.equal(skin.geometry, original)
})

test('the helmet sits level in the bind pose and stays in the head frame', async () => {
  const { scene, animations } = await traveller()
  const worn = gear(scene, 'meshy-humanoid-v1')
  const equipment = Equipment.from(registry, {
    'head/0': { item: 'northbound:iron-helmet', count: 1 },
  })
  const skin = scene.getObjectByName('char1') as SkinnedMesh
  const original = skin.geometry.getAttribute('position').array.slice()
  worn.sync(equipment)
  const helm = worn.node('head')!
  const head = scene.getObjectByName('mixamorigHead')!
  assert.equal(helm.parent, head)
  assert.ok(helm.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion()) < 0.001)
  assert.ok(Math.abs(helm.getWorldPosition(new Vector3()).x) < 0.001)
  assert.notDeepEqual(skin.geometry.getAttribute('position').array, original)
  const local = helm.quaternion.clone()
  const mixer = new AnimationMixer(scene)
  for (const clip of animations) {
    const action = mixer.clipAction(clip).play()
    mixer.update(0.25)
    assert.ok(helm.quaternion.equals(local))
    action.stop()
  }
  worn.sync(new Equipment(registry))
  assert.deepEqual(skin.geometry.getAttribute('position').array, original)
})
