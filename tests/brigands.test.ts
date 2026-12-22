import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { AnimationMixer, Color, MeshStandardMaterial, Object3D, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { brigands, equip, letGo, roadBands, type Brigand } from '../src/character/brigands.ts'
import { dress, dyed } from '../src/character/dress.ts'
import { outfits, wardrobe, type Figure, type Outfit } from '../src/character/outfits.ts'
import { droppedAxe } from '../src/character/dropped-axe.ts'
import { chop, withStrokes } from '../src/character/axe-chop.ts'
import { fallRig } from '../src/character/fall.ts'
import { foeAttacks } from '../src/combat/foe-attacks.ts'
import { raiderTiming } from '../src/combat/sparring.ts'
import { sweepHit } from '../src/combat/sweep.ts'
import { lines } from '../src/economy/caravans.ts'

/** The shipped model without its pictures, which Node cannot decode. */
async function load(file: string) {
  const data = readFileSync('public/assets/characters/' + file)
  const size = data.readUInt32LE(12)
  const json = JSON.parse(data.toString('utf8', 20, 20 + size))
  json.materials = json.materials.map(() => ({}))
  delete json.images
  delete json.textures
  const header = Buffer.from(JSON.stringify(json))
  data.fill(32, 20, 20 + size)
  header.copy(data, 20)
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(data).buffer, '')
}
const ids = Object.keys(brigands) as Brigand[]
const clipsUsed = ['Idle', 'Idle_12', 'Alert', 'Walking', 'Armed_Walk', 'Running', 'Axe_Chop', 'Block', 'Hit_React', 'Hit_React_2', 'Surrender', 'Shrug']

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

test('the chop falls on an opponent ahead while a blow can land, and not before', async () => {
  for (const id of ids) {
    const { scene, animations } = await load(brigands[id].file)
    const { weapon } = equip(scene, id)
    assert.ok(weapon)
    const at = pose(scene, animations, 'Axe_Chop')
    const [from, to] = raiderTiming.attack.hit
    // Someone facing him, at the distance he steps in to.
    const target = { x: 0, z: 1.3, y0: 0.55, y1: 1.55, radius: 0.32 }
    const edge = (t: number) => {
      at(t)
      const point = (y: number) => new Vector3(0, y, 0).applyMatrix4(weapon.matrixWorld).toArray()
      return [point(0.16), point(0.6)] as const
    }
    const touches: number[] = []
    for (let t = 0; t < raiderTiming.attack.length - 0.03; t += 1 / 60) {
      const [a0, a1] = edge(t)
      const [b0, b1] = edge(t + 1 / 60)
      if (sweepHit(a0, a1, b0, b1, target)) touches.push(t)
    }
    assert.ok(touches.some((t) => t >= from && t <= to), `${id} never lands: ${touches.map((t) => t.toFixed(2))}`)
    // Drawing the axe back may brush past; only the stroke itself is judged.
    assert.ok(touches.every((t) => t > from - 0.02), `${id} touches at ${touches.map((t) => t.toFixed(2))}`)
    // On the road the blow is counted as the axe comes down (road-actor.ts).
    const tip = (t: number) => edge(t)[1]
    assert.ok(tip(chop.lands)[2] > 1.1 && tip(chop.lands)[1] > 0.8 && tip(chop.lands)[1] < 1.6, id + ' ' + tip(chop.lands))
    assert.ok(tip(chop.lands - 0.08)[1] > tip(chop.lands)[1] + 0.3, id + ' must come down from above')
  }
})

test("Brand's own chop lands in the same time and leaves him on his spot", async () => {
  const { scene, animations } = await load('npc-frostfang-raider.glb')
  const at = pose(scene, withStrokes(animations), 'Left_Slash')
  const hand = scene.getObjectByName('mixamorigRightHand')!
  const hips = scene.getObjectByName('mixamorigHips')!
  const [from, to] = raiderTiming.attack.hit
  const target = { x: 0, z: 1.3, y0: 0.55, y1: 1.55, radius: 0.32 }
  const edge = (t: number) => {
    at(t)
    // As swept in sparring-partner.ts.
    const point = (span: number) => new Vector3(0.483, 0.334, -0.18).multiplyScalar(span).applyMatrix4(hand.matrixWorld).toArray()
    return [point(0.35), point(1.18)] as const
  }
  const touches: number[] = []
  for (let t = 0; t < 2.05; t += 1 / 60) {
    const [a0, a1] = edge(t)
    const [b0, b1] = edge(t + 1 / 60)
    if (sweepHit(a0, a1, b0, b1, target)) touches.push(t)
    const { x, z } = hips.getWorldPosition(new Vector3())
    assert.ok(Math.hypot(x, z) < 0.5, `${t.toFixed(2)} s: ${x.toFixed(2)} ${z.toFixed(2)}`)
  }
  assert.ok(touches.some((t) => t >= from && t <= to), 'never lands: ' + touches.map((t) => t.toFixed(2)))
  assert.ok(touches.every((t) => t > from - 0.05), 'touches at ' + touches.map((t) => t.toFixed(2)))
})

test('the wide cut and its way back both cross an opponent, on every one of them', async () => {
  for (const id of [...ids, undefined]) {
    const { scene, animations } = await load(id ? brigands[id].file : 'npc-frostfang-raider.glb')
    const weapon = id && equip(scene, id).weapon
    const hand = scene.getObjectByName('mixamorigRightHand')!
    const hips = scene.getObjectByName('mixamorigHips')!
    const clips = withStrokes(animations)
    const { clip, length, hits } = foeAttacks.reap
    const at = pose(scene, clips, clip)
    const edge = (t: number) => {
      at(t)
      const point = (y: number, span: number) => (weapon
        ? new Vector3(0, y, 0).applyMatrix4(weapon.matrixWorld)
        : new Vector3(0.483, 0.334, -0.18).multiplyScalar(span).applyMatrix4(hand.matrixWorld)).toArray()
      return [point(0.16, 0.35), point(0.6, 1.18)] as const
    }
    for (const [i, [from, to]] of hits.entries()) {
      let touched = false
      // He steps in again for the second one (Sparring, Ambush).
      const target = { x: 0, z: i ? 0.95 : 1.1, y0: 0.55, y1: 1.55, radius: 0.32 }
      for (let t = from; t <= to; t += 1 / 60) {
        const [a0, a1] = edge(t), [b0, b1] = edge(t + 1 / 60)
        if (sweepHit(a0, a1, b0, b1, target)) touched = true
      }
      assert.ok(touched, `${id ?? 'Brand'} misses at ${from}`)
    }
    for (let t = 0; t < length; t += 0.1) {
      at(t)
      const { x, z } = hips.getWorldPosition(new Vector3())
      assert.ok(Math.hypot(x, z) < 0.55, `${id ?? 'Brand'} wanders off at ${t.toFixed(1)}: ${x.toFixed(2)} ${z.toFixed(2)}`)
    }
  }
})

test('Brand has a string of his own and a kick, which the brigands do not', async () => {
  const names = (clips: { name: string }[]) => Object.values(foeAttacks).map((a) => a.clip).filter((n) => clips.some((c) => c.name === n))
  const brand = withStrokes((await load('npc-frostfang-raider.glb')).animations)
  assert.deepEqual(names(brand), ['Left_Slash', 'Reap', 'Combo', 'Kick'])
  for (const { clip, length } of Object.values(foeAttacks))
    assert.ok(Math.abs(brand.find((c) => c.name === clip)!.duration - length) < 0.06, clip)
  assert.ok(!names(withStrokes((await load(brigands[ids[0]!].file)).animations)).includes('Kick'))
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

test('each camp has the raiders it needs, and no two of them look alike', () => {
  const everyone = lines.flatMap((l) => roadBands[l.id])
  assert.equal(new Set(everyone).size, everyone.length)
  assert.equal(roadBands.fish.length, 2)
  for (const person of everyone) {
    const [figure, name] = person.split('/') as [Figure, string]
    assert.ok(name in outfits[figure], person)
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
