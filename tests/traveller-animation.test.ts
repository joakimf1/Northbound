import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Group, Quaternion, Vector3, AnimationMixer, SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { fallRig } from '../src/character/fall.ts'
import { droppedAxe } from '../src/character/dropped-axe.ts'
import { loadMeshyTraveller } from '../src/character/meshy.ts'
import { propPose } from '../src/character/prop-pose.ts'
import { Strike } from '../src/character/strike.ts'
import { Sheath } from '../src/character/draw.ts'
import { gear } from '../src/character/gear.ts'
import { registry } from '../src/items/kit.ts'
import { Equipment } from '../src/items/equipment.ts'
import { sweepHit } from '../src/combat/sweep.ts'
import { rowingPose } from '../src/character/rowing.ts'
import type { Rig } from '../src/character/rig.ts'
import curl from '../src/character/oar-grip.json' with { type: 'json' }
import { oarGrip } from '../src/character/oar-grip.ts'

// Test the shipped player as well as the procedural fixture. Remove only the
// image references so the GLB can be sampled without a browser image decoder.
const traveller = () => rigAsset('meshy-traveller-male')
async function rigAsset(name: string) {
  const file = readFileSync('public/assets/characters/' + name + '.glb')
  const size = file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8', 20, 20 + size))
  json.materials = json.materials.map(() => ({}))
  delete json.images
  delete json.textures
  const header = Buffer.from(JSON.stringify(json))
  assert.ok(header.length <= size)
  file.fill(32, 20, 20 + size)
  header.copy(file, 20)
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(file).buffer, '')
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

test('buffered weapon arcs cross a target in front of the shipped traveller', async (t) => {
  // Keep the production mixer, socket placement, IK and sweep. Only skip
  // image decoding and the network load.
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, side: 0, forward: 0,
    vy: 0, grounded: true, turn: 0 }
  for (const id of ['sword', 'broad-axe', 'spear']) {
    const actor = await loadMeshyTraveller()
    const held = gear(actor.model, actor.rigId!, () => new Group())
    held.sync(Equipment.from(registry, {
      'mainHand/0': { item: 'northbound:' + id, count: 1 },
    }))
    const layer = propPose(actor.root)
    const blade = new Sheath(), strike = new Strike()
    blade.ready(true)
    const target = { x: 0, y0: .85, y1: 1.55, radius: .3, z: id === 'spear' ? -2.4 : -1.7 }
    const base = new Vector3(), tip = new Vector3()
    const hits = new Set<number>()
    const path: Vector3[] = []
    for (let i = 0; i < 190; i++) {
      if (i === 20 || i === 48) strike.press(blade)
      layer.restore()
      blade.update(1 / 60)
      strike.update(1 / 60, blade)
      actor.update(pose, 1 / 60, () => 0, blade, strike)
      layer.update(strike, 0, blade.guard)
      const a = base.toArray(), b = tip.toArray()
      assert.ok(held.bladeSegment('mainHand', base, tip))
      if (!strike.cutting) continue
      if (strike.followUp) path.push(tip.clone())
      if (sweepHit(a, b, base.toArray(), tip.toArray(), target)) hits.add(strike.count)
    }
    assert.deepEqual([...hits], [1, 2], id)
    const start = path[0]!, end = path.at(-1)!
    if (id === 'sword') assert.ok(start.x > 1 && end.x < -.6)
    if (id === 'broad-axe') assert.ok(start.y > 2 && end.y < .75)
    if (id === 'spear') {
      const far = Math.min(...path.map(p => p.z))
      assert.ok(start.z - far > .7 && end.z - far > .25)
    }
  }
})

test('the support palm stays on the moving haft through carry, guard and both cuts', async t=>{
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const {itemModel}=await import('../src/items/item-models.ts')
  const pose={x:0,y:0,z:0,yaw:0,speed:0,side:0,forward:0,vy:0,grounded:true,turn:0}
  for (const id of ['dane-axe','hunting-spear']) {
    const actor=await loadMeshyTraveller()
    const held=gear(actor.model,actor.rigId!,itemModel)
    held.sync(Equipment.from(registry,{'mainHand/0':{item:'northbound:'+id,count:1}}))
    const layer=propPose(actor.root)
    const blade=new Sheath(), strike=new Strike()
    blade.ready(true)
    const base=new Vector3(), tip=new Vector3(), palm=new Vector3()
    const hits=new Set<number>()
    let gap=0, min=Infinity, max=0
    const target={ x:0, y0:.76, y1:1.58, radius:.33, z:id==='dane-axe'?-1.63:-2.05 }
    for(let i=0;i<266;i++){
      if(i===52)strike.press(blade)
      if(i===69)strike.press(blade,'heavy')
      layer.restore()
      blade.update(1/60)
      strike.update(1/60,blade)
      actor.update(pose,1/60,()=>0,blade,strike)
      layer.update(strike,i<48?Math.sin(i/48*Math.PI):0,blade.guard)
      const a=base.toArray(), b=tip.toArray()
      assert.ok(held.bladeSegment('mainHand',base,tip))
      const left=actor.bones.leftHand
      palm.set(0,.102,-.035).divideScalar(left.getWorldScale(new Vector3()).x)
      left.localToWorld(palm)
      held.node('mainHand')!.worldToLocal(palm)
      gap=Math.max(gap,Math.hypot(palm.x,palm.z))
      min=Math.min(min,palm.y)
      max=Math.max(max,palm.y)
      if(strike.cutting && sweepHit(a,b,base.toArray(),tip.toArray(),target)) hits.add(strike.count)
    }
    assert.ok(gap<.006,id+' palm gap '+gap)
    assert.ok(min>.15 && max-min>.1,id+' hand travel '+min+' to '+max)
    assert.deepEqual([...hits],[1,2],id)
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

test('all three light strikes reach a standing opponent and keep both grips on long weapons', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const { styleFor } = await import('../src/character/weapon-motion.ts')
  const { itemModel } = await import('../src/items/item-models.ts')
  const pose = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    side: 0,
    forward: 0,
    vy: 0,
    grounded: true,
    turn: 0,
  }
  const ranges = {
    sword: 1.7,
    'hand-axe': 1.4,
    'broad-axe': 1.5,
    'bearded-axe': 1.5,
    ravenbite: 1.55,
    spear: 2.35,
    'hunting-spear': 2.04,
    'dane-axe': 1.65,
    javelin: 1.85,
  }
  const results = []
  for (const [name, distance] of Object.entries(ranges)) {
    const id = 'northbound:' + name,
      spec = registry.get(id).equip
    const actor = await loadMeshyTraveller()
    const layer = propPose(actor.root)
    const held = gear(actor.model, actor.rigId!, itemModel)
    held.sync(Equipment.from(registry, { 'mainHand/0': { item: id, count: 1 } }))
    const blade = new Sheath(),
      strike = new Strike()
    blade.ready(true)
    const base = new Vector3(),
      tip = new Vector3(),
      palm = new Vector3()
    const target = { x: 0, z: -distance, y0: 0.76, y1: 1.55, radius: 0.32 }
    const hits = new Set<number>()
    const third: Vector3[] = []
    let gap = 0,
      jump = 0
    for (let i = 0; i < 350; i++) {
      if (i === 20 || (strike.playing && strike.count < 3 && strike.cutting && !strike.queued))
        strike.press(
          blade,
          'light',
          name === 'dane-axe' ? 0.84 : name === 'javelin' ? 1.15 : 1,
          styleFor(spec),
        )
      layer.restore()
      blade.update(1 / 60)
      const before = strike.count
      strike.update(1 / 60, blade)
      actor.update(pose, 1 / 60, () => 0, blade, strike)
      layer.update(strike, 0, blade.guard)
      const a = base.toArray(),
        b = tip.toArray()
      assert.ok(held.bladeSegment('mainHand', base, tip))
      if (before && before !== strike.count)
        jump = Math.max(jump, tip.distanceTo(new Vector3(...b)))
      if (spec?.twoHanded) {
        const left = actor.bones.leftHand
        palm.set(0, 0.102, -0.035).divideScalar(left.getWorldScale(new Vector3()).x)
        left.localToWorld(palm)
        held.node('mainHand')!.worldToLocal(palm)
        gap = Math.max(gap, Math.hypot(palm.x, palm.z))
      }
      if (!strike.cutting) continue
      if (strike.chain === 2) third.push(tip.clone())
      if (sweepHit(a, b, base.toArray(), tip.toArray(), target)) hits.add(strike.count)
    }
    results.push({ name, hits: [...hits], gap, jump, third })
  }
  for (const { name, hits, gap, jump, third } of results) {
    assert.deepEqual(hits, [1, 2, 3], name)
    assert.ok(gap < 0.006, name + ' palm gap ' + gap)
    assert.ok(jump < 0.015, name + ' tip discontinuity ' + jump)
    assert.ok(third.length > 8)
    if (name.includes('spear') || name === 'javelin') {
      const z = Math.min(...third.map((v) => v.z))
      assert.ok(
        third[0]!.z - z > 0.36 && third.at(-1)!.z - z > 0.13,
        name + ' must extend and withdraw',
      )
    } else {
      assert.ok(
        third[0]!.x < -0.3 && third.at(-1)!.x > 0.6,
        name + ' must cross back from the left',
      )
    }
  }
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

test('light and finishing attacks with each melee weapon reach a close opponent', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const { styleFor } = await import('../src/character/weapon-motion.ts')
  const { itemModel } = await import('../src/items/item-models.ts')
  const pose = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    side: 0,
    forward: 0,
    vy: 0,
    grounded: true,
    turn: 0,
  }
  const wolf = [
    { x: 0, z: -1.42, y0: 0.36, y1: 0.88, radius: 0.34 },
    { x: 0, z: -0.785, y0: 0.73, y1: 0.97, radius: 0.24 },
  ]
  const missed: string[] = []
  for (const low of [true, false])
    for (const kind of ['light', 'heavy'] as const)
      for (const name of [
        'sword',
        'seax',
        'hand-axe',
        'broad-axe',
        'bearded-axe',
        'ravenbite',
        'spear',
        'dane-axe',
        'hunting-spear',
        'javelin',
      ]) {
        const targets = low ? wolf : [{ x: 0, z: -1.24, y0: 0.48, y1: 1.5, radius: 0.32 }]
        const id = 'northbound:' + name
        const actor = await loadMeshyTraveller()
        const layer = propPose(actor.root)
        const held = gear(actor.model, actor.rigId!, itemModel, true)
        held.sync(Equipment.from(registry, { 'mainHand/0': { item: id, count: 1 } }))
        const blade = new Sheath(),
          strike = new Strike()
        blade.ready(true)
        const base = new Vector3(),
          tip = new Vector3()
        let clearance = Infinity,
          frame = 0
        let hit = false
        for (let i = 0; i < 108; i++) {
          if (i === 18)
            strike.press(
              blade,
              kind,
              name === 'dane-axe' ? 0.84 : 1,
              styleFor(registry.get(id).equip),
            )
          layer.restore()
          blade.update(1 / 60)
          strike.update(1 / 60, blade)
          if (i === 18) strike.focus(low ? 1.42 : 1.24, low, 1)
          held.stow('mainHand', false)
          actor.update(pose, 1 / 60, () => 0, blade, strike)
          layer.update(strike, 0, blade.guard)
          const a = base.toArray(),
            b = tip.toArray()
          assert.ok(held.bladeSegment('mainHand', base, tip))
          if (strike.playing && registry.get(id).equip?.twoHanded) {
            const head = actor.bones.head.getWorldPosition(new Vector3())
            head.y += 0.115
            held.node('mainHand')!.worldToLocal(head)
            const height = Math.max(
              name === 'hunting-spear' ? -0.65 : -0.165,
              Math.min(name === 'hunting-spear' ? 1.54 : 1.19, head.y),
            )
            const d = Math.hypot(head.x, head.z, head.y - height)
            if (d < clearance) {
              clearance = d
              frame = i
            }
          }
          if (
            strike.cutting &&
            targets.some((c) => sweepHit(a, b, base.toArray(), tip.toArray(), c))
          )
            hit = true
        }
        assert.ok(clearance > 0.18, name + ' shaft too close to head at frame ' + frame)
        if (!hit) missed.push(name + ' ' + kind + (low ? ' wolf' : ' raider'))
      }
  assert.deepEqual(missed, [])
})
