import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { AnimationMixer, Color, type Bone, Group, MeshStandardMaterial, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { brigands, equip, letGo, type Brigand } from '../src/character/brigands.ts'
import { bandOn, meetings, roadBands } from '../src/npc/raiders.ts'
import { dress, dyed } from '../src/character/dress.ts'
import { outfits, wardrobe, type Figure, type Outfit } from '../src/character/outfits.ts'
import { droppedAxe } from '../src/character/dropped-axe.ts'
import { foeBody } from '../src/character/foe-body.ts'
import { withKick } from '../src/character/foe-kick.ts'
import { fallRig } from '../src/character/fall.ts'
import { foeAttacks, type FoeAttack } from '../src/combat/foe-attacks.ts'
import { manners } from '../src/combat/manners.ts'
import { sweepHit } from '../src/combat/sweep.ts'
import { lines } from '../src/economy/caravans.ts'
import { load, opponent } from './opponent.ts'

const ids = Object.keys(brigands) as Brigand[]
const clipsUsed = ['Idle', 'Idle_12', 'Alert', 'Walking', 'Armed_Walk', 'Running', 'Block', 'Hit_React', 'Hit_React_2', 'Surrender', 'Shrug']

function pose(root: Object3D, clips: Awaited<ReturnType<typeof load>>['animations'], name: string) {
  const mixer = new AnimationMixer(root)
  const clip = clips.find((c) => c.name === name)!
  mixer.clipAction(clip).play()
  return (time: number) => {
    mixer.setTime(time)
    root.updateMatrixWorld(true)
    return clip
  }
}

test('every brigand has the clips of a bout and keeps a sole on the ground', async () => {
  for (const id of ids) {
    const { scene, animations } = await load(brigands[id].file)
    const skin = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
    const point = new Vector3()
    let top = 0
    const boots: number[] = []
    scene.updateMatrixWorld(true)
    const count = skin.geometry.getAttribute('position').count
    for (let i = 0; i < count; i++) {
      const { y } = skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld)
      top = Math.max(top, y)
      if (y < 0.05) boots.push(i)
    }
    assert.ok(Math.abs(top - brigands[id].stature) < 0.05, id + ' stands ' + top)
    for (const name of clipsUsed) {
      assert.ok(animations.some((c) => c.name === name), id + ' lacks ' + name)
      const at = pose(scene, animations, name)
      for (const part of [0.1, 0.45, 0.8]) {
        at(part * animations.find((c) => c.name === name)!.duration)
        let low = Infinity
        for (const i of boots) low = Math.min(low, skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld).y)
        assert.ok(Math.abs(low) < 0.025, `${id} ${name} ${part}: sole at ${low.toFixed(3)}`)
      }
    }
  }
})

test('every blow of every opponent lands when it can, and never before', async () => {
  const degrees = 180 / Math.PI, turn = new Quaternion()
  for (const id of [...ids, undefined]) {
    const who = await opponent(id)
    const at = (bone: string) => (who.scene.getObjectByName('mixamorig' + bone) ?? who.scene.getObjectByName(bone))!.getWorldPosition(new Vector3())
    // Which way the face looks in the head's own frame: square to the
    // shoulders when the skin was bound.
    const head = who.scene.getObjectByName('mixamorigHead') as Bone
    const { skeleton } = who.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
    const inverse = (bone: string) => skeleton.boneInverses[skeleton.bones.findIndex((b) => b.name === 'mixamorig' + bone)]!
    const bound = (bone: string) => new Vector3().setFromMatrixPosition(inverse(bone).clone().invert())
    const face = new Vector3(0, 1, 0).cross(bound('RightArm').sub(bound('LeftArm'))).transformDirection(inverse('Head'))
    let count = 0
    for (const attack of ['chop', 'cut', 'reap', 'combo'] as const) {
      const { hits, length } = foeAttacks[attack]
      count++
      who.root.position.set(0, 0, 0)
      for (let i = 0; i < 60; i++) who.step()
      // Someone he has come up to (Sparring `close`).
      const target = { x: 0, z: -1.55, y0: 0.55, y1: 1.55, radius: 0.32 }
      const landed = hits.map(() => false)
      let [a0, a1] = who.step(attack, 0, count)
      for (let t = 1 / 60; t < length; t += 1 / 60) {
        const what = `${id ?? 'Brand'} ${attack} at ${t.toFixed(2)}`
        const blow = hits.findIndex(([from]) => t >= from - 0.21 && t <= from + 0.14)
        if (blow >= 0 && who.root.position.z - target.z > 0.95) who.root.position.z -= (blow ? 1.7 : 1) / 60
        const [b0, b1] = who.step(attack, t, count)
        const now = hits.findIndex(([from, to]) => t >= from && t <= to)
        if (sweepHit(a0, a1, b0, b1, target)) {
          assert.ok(t > hits[0]![0] - 0.04, what + ': touches too early')
          if (now >= 0) landed[now] = true
        }
        ;[a0, a1] = [b0, b1]
        const gaze = face.clone().applyQuaternion(head.getWorldQuaternion(turn)).setY(0)
        assert.ok(gaze.angleTo(new Vector3(0, 0, -1)) * degrees < 14, what + ': looks away')
        const fingers = new Vector3(0, 1, 0).applyQuaternion(who.scene.getObjectByName('mixamorigRightHand')!.getWorldQuaternion(turn))
        const wrist = fingers.angleTo(at('RightHand').sub(at('RightForeArm'))) * degrees
        assert.ok(wrist < 75, `${what}: wrist ${wrist.toFixed(0)} degrees`)
        const hips = at('Hips').sub(who.root.position)
        assert.ok(Math.hypot(hips.x, hips.z) < 0.35 && Math.min(at('LeftToeBase').y, at('RightToeBase').y) < 0.12, what + ': off balance')
      }
      assert.ok(landed.every(Boolean), `${id ?? 'Brand'} ${attack} misses: ${landed}`)
    }
  }
})

test('Brand has a kick of his own, which the brigands do not', async () => {
  const kick = (clips: { name: string; duration: number }[]) => clips.find((c) => c.name === foeAttacks.kick.clip)
  const { scene, animations } = await load('npc-frostfang-raider.glb')
  const clips = withKick(animations)
  assert.ok(Math.abs(kick(clips)!.duration - foeAttacks.kick.length) < 0.06)
  const at = pose(scene, clips, foeAttacks.kick.clip!)
  const hips = scene.getObjectByName('mixamorigHips')!
  for (let t = 0; t < foeAttacks.kick.length; t += 0.1) {
    at(t)
    const { x, z } = hips.getWorldPosition(new Vector3())
    assert.ok(Math.hypot(x, z) < 0.55, `wanders off at ${t.toFixed(1)}: ${x.toFixed(2)} ${z.toFixed(2)}`)
  }
  assert.ok(!kick(withKick((await load(brigands[ids[0]!].file)).animations)))
})

test('every hand closes on the haft', async () => {
  for (const id of ids) {
    const { scene } = await load(brigands[id].file)
    equip(scene, id)
    scene.updateMatrixWorld(true)
    const skin = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
    const slot = skin.skeleton.bones.findIndex((b) => b.name === 'mixamorigRightHand')
    const bone = skin.skeleton.bones[slot]!
    const size = bone.getWorldScale(new Vector3()).x
    const point = new Vector3()
    let knuckles = false
    let fingers = false
    for (let i = 0; i < skin.geometry.getAttribute('position').count; i++) {
      let weight = 0
      for (let k = 0; k < 4; k++) {
        if (skin.geometry.getAttribute('skinIndex').getComponent(i, k) === slot) weight += skin.geometry.getAttribute('skinWeight').getComponent(i, k)
      }
      if (weight < 0.6) continue
      skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld)
      bone.worldToLocal(point).multiplyScalar(size)
      // Round the haft of `haftGrip`, as seen along it.
      const y = point.y - 0.102
      const z = point.z + 0.035
      if (Math.hypot(y, z) > 0.08) continue
      knuckles ||= z > 0.01
      fingers ||= y > 0 && z < -0.01
    }
    assert.ok(knuckles && fingers, id)
  }
})

test('a raider who yields lets his axe fall, and has it again next time', async () => {
  const { scene } = await load(brigands['raider-hooded'].file)
  const { weapon } = equip(scene, 'raider-hooded')
  const root = new Object3D()
  root.position.set(5, 2, -3)
  root.add(scene)
  root.updateMatrixWorld(true)
  const drop = letGo(weapon!, root)
  const before = root.children.length
  for (let i = 0; i < 90; i++) drop(true, 1 / 60)
  const loose = root.children.at(-1)!
  assert.equal(root.children.length, before + 1)
  assert.ok(!weapon!.visible && loose.position.y < 0.05)
  assert.ok(Math.abs(loose.getWorldScale(new Vector3()).x - 1) < 0.01)
  drop(false, 1 / 60)
  assert.equal(root.children.length, before)
  assert.ok(weapon!.visible)
})

test('a disarmed outlaw drops his own axe and takes it up again', async () => {
  const { scene } = await load(brigands.outlaw.file)
  const { weapon } = equip(scene, 'outlaw')
  const hand = scene.getObjectByName('mixamorigRightHand')!
  const drop = droppedAxe(scene, hand, scene, () => 0, weapon)
  assert.ok(drop && weapon)
  for (let i = 0; i < 60; i++) drop.update(3.1 - i / 60, 1 / 60)
  const loose = scene.getObjectByName('fallen-axe')!
  assert.ok(loose.visible && loose.position.y < 0.15)
  assert.equal(weapon.visible, false)
  assert.ok(Math.abs(loose.children[0]!.getWorldScale(new Vector3()).x - 1) < 0.01, 'the axe keeps its size')
  drop.update(0, 1 / 60)
  assert.ok(!loose.visible && weapon.visible)
})

test('every brigand falls onto the ground', async () => {
  for (const id of ids) {
    const { scene } = await load(brigands[id].file)
    const fall = fallRig(scene, () => 0)
    assert.ok(fall)
    for (let i = 0; i < 90; i++) {
      fall.restore()
      fall.update(2.35 - i / 60, 1 / 60, 0)
    }
    const at = new Vector3()
    assert.ok(scene.getObjectByName('mixamorigHips')!.getWorldPosition(at).y < 0.35, id)
    assert.ok(scene.getObjectByName('mixamorigHead')!.getWorldPosition(at).y < 0.6, id)
  }
})

test('each camp has a band for every day, and no two raiders look alike', () => {
  for (const { id } of lines) {
    assert.equal(roadBands[id].length, 4)
    assert.equal(new Set(roadBands[id].map((band) => band[0]!.manner)).size, id === 'fish' ? 2 : 4, id + ' has the same fight every day')
    for (const band of roadBands[id]) {
      assert.equal(band.length, id === 'fish' ? 2 : 1)
      for (const { person, manner } of band) {
        const [figure, name] = person.split('/') as [Figure, string]
        assert.ok(name in outfits[figure], person)
        // Whoever knows a face knows how he fights.
        const all = lines.flatMap((l) => roadBands[l.id].flat()).filter((r) => r.person === person)
        assert.ok(all.every((r) => r.manner === manner), person + ' fights in two ways')
      }
    }
  }
  const homes = lines.flatMap(({ id }) => [...new Set(roadBands[id].flat().map((r) => r.person))])
  assert.equal(new Set(homes).size, homes.length, 'the same person at two camps')
  assert.deepEqual([0, 1, 4, -1].map((day) => bandOn('salt', day)[0]!.manner), ['axe', 'spear', 'axe', 'knife'])
})

test('the developer panel can call up every mix of raiders once', () => {
  const kinds = (band: readonly { manner: string }[]) => band.map((r) => r.manner).join()
  const all = new Set(Object.values(roadBands).flat().map(kinds))
  assert.deepEqual(new Set(meetings.map((m) => kinds(m.band))), all)
  assert.equal(new Set(meetings.map((m) => m.name)).size, meetings.length)
  assert.ok(Object.keys(manners).every((manner) => meetings.some((m) => kinds(m.band) === manner)), 'each of them alone')
})

test('each manner has its own weapon in the hands, and no shield beside a long one', async () => {
  for (const { person, manner } of Object.values(roadBands).flat(2)) {
    const id = person.split('/')[0] as Brigand
    const { scene } = await load(brigands[id].file)
    const { weapon, shield, grip } = equip(scene, id, manner)
    assert.ok(weapon, person)
    assert.equal(!!shield, manner === 'shield', person)
    assert.equal(grip, manner === 'spear' ? 'shaft' : 'one', person)
  }
})

test('outfits change one instance and leave the shared model alone', async () => {
  const { scene } = await load(brigands['raider-hooded'].file)
  const skin = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
  const material = skin.material
  const geometry = skin.geometry
  dress(scene, 'raider-hooded', outfits['raider-hooded'].exile)
  assert.ok(skin.material instanceof MeshStandardMaterial)
  assert.notEqual(skin.material, material)
  assert.notEqual(skin.geometry, geometry)
  assert.ok(!geometry.hasAttribute('costume'))
})

test('dyes stay as muted as the cloth they colour', () => {
  for (const [figure, set] of Object.entries(outfits) as [Figure, Record<string, Outfit>][]) {
    for (const [name, outfit] of Object.entries(set)) {
      for (const part of ['main', 'second'] as const) {
        if (outfit[part] === undefined) continue
        const cloth = wardrobe[figure][part]
        const c = dyed(outfit[part], cloth).multiplyScalar(Math.sqrt(cloth[3] * cloth[4]))
        const hsl = new Color(c.r, c.g, c.b).getHSL({ h: 0, s: 0, l: 0 })
        assert.ok(hsl.s < 0.6 && hsl.l > 0.02 && hsl.l < 0.65, `${figure}/${name} ${part} ${JSON.stringify(hsl)}`)
      }
    }
  }
})
