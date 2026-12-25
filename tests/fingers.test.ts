import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readdirSync } from 'node:fs'
import { CylinderGeometry, Group, Mesh, Vector3, type Object3D } from 'three'
import { closed, handOf, pose, type Side } from '../src/character/fingers.ts'
import { fistOf, grasp, tips } from '../src/character/grasp.ts'
import { bodyOf } from './support/bodies.ts'
import { digits, gripOf, handSkin } from './support/grip.ts'

const sides = ['Right', 'Left'] as const, mm = (v: number) => (v * 1000).toFixed(1) + ' mm'
/** These hands are modelled closed, or have fingers of their own making. */
const without = ['npc-frostfang-raider.glb', 'npc-peasant.glb']
// Only the traveller and NPC rigs wield equipment. Huldra has her own rig,
// and hair, beards and garments are separate skins without hands.
const files = readdirSync('public/assets/characters').filter((f) =>
  /^(meshy-traveller-|npc-).*\.glb$/.test(f) && !without.includes(f))

const same = (a: Record<string, number>, b: Record<string, number>, what: string) => {
  for (const part of Object.keys(b)) assert.ok(Math.abs(a[part]! - b[part]!) < 1e-5, `${what}: ${part} is ${mm(a[part]! - b[part]!)} away`)
}

async function figure(file: string) {
  const root = new Group()
  root.add((await bodyOf(file)).scene)
  root.updateMatrixWorld(true)
  return root
}
const boneOf = (root: Object3D, side: Side) => root.getObjectByName(`mixamorig${side}Hand`)!
/** The way a haft runs through the hand: its first end by the thumb, tipped `slant` toward the fingers. */
const running = (side: Side, slant: number) => new Vector3((side === 'Right' ? -1 : 1) * Math.cos(slant), Math.sin(slant), 0)

for (const file of files)
  test(`${file}: the fingers come round every haft, and none goes through it`, async () => {
    const root = await figure(file)
    for (const side of sides) {
      const bone = boneOf(root, side), hand = handOf(bone)
      assert.ok(hand, `${side}: three joints in each of five fingers`)
      const skin = handSkin(root, side), { build } = hand
      for (const digit of digits) assert.ok(skin.parts.get(digit)!.length > 20, `${side}: ${digit} has flesh`)
      const size = bone.getWorldScale(new Vector3()).x, last = bone.getObjectByName(`mixamorig${side}HandThumb3`)!
      // Thicker than two thirds of its own fingers' length a hand does not get round.
      const long = build.digits[2]!.long.reduce((s, l) => s + l)
      for (const radius of [0.0093, 0.0125, 0.016, 0.0193, 0.022])
        for (const slant of [-0.35, 0, 0.35, tips.most]) {
          const shaft = { at: hand.fist(radius, undefined, slant), along: running(side, slant), radius }, what = `${side}, ${mm(radius)}, ${slant}`
          hand.hold(shaft)
          const { near, sides: flesh, inside } = gripOf(skin, shaft)
          // Where a thin haft slants the most the little finger comes to the palm before it.
          const steep = slant > 0.5
          for (const digit of digits.slice(1)) assert.ok(Math.abs(near[digit]!) < (steep ? 0.006 : 0.0045), `${what}: ${digit} is ${mm(near[digit]!)} from the haft`)
          assert.ok(near.Thumb! > -0.0125 && near.Thumb! < 0.026, `${what}: the thumb is ${mm(near.Thumb!)} from the haft`)
          assert.ok(flesh >= 5 && inside < (steep ? 0.05 : 0.03), `${what}: flesh on ${flesh} of 8 sides, ${(inside * 100).toFixed(0)} % of it deep in the wood`)
          if (radius > long * 0.22 || slant > 0.5) continue
          const tip = bone.worldToLocal(last.localToWorld(new Vector3(0, build.digits[0]!.long[2] / size, 0))).multiplyScalar(size)
          assert.ok(tip.z < shaft.at.z, `${what}: the thumb comes round to the front of it`)
        }
    }
  })

test('a hand that closes moves its own flesh and nothing else', async () => {
  const root = await figure('meshy-traveller-male.glb'), [right, left] = sides.map((side) => handSkin(root, side))
  const all = (skin: typeof right) => [...digits, 'Palm'].map((part) => {
    const at: Vector3[] = []
    skin!.settle(), skin!.points(part, (p) => at.push(p.clone()))
    return at
  })
  const before = [all(right), all(left)], hand = handOf(boneOf(root, 'Right'))!
  hand.hold({ at: hand.fist(0.016), along: running('Right', 0), radius: 0.016 })
  const after = [all(right), all(left)], moved = (h: number, part: number) => Math.max(...before[h]![part]!.map((p, i) => p.distanceTo(after[h]![part]![i]!)))
  digits.forEach((digit, i) => assert.ok(moved(0, i) > 0.012, `${digit} closes: ${mm(moved(0, i))}`))
  assert.ok(moved(0, 5) < 0.03, 'the palm only follows the roots of the fingers')
  for (let i = 0; i < 6; i++) assert.ok(moved(1, i) < 1e-6, 'the other hand is as it was')
  hand.hold({ at: hand.fist(0.016), along: running('Right', 0), radius: 0.016 }, 0)
  all(right).forEach((part, i) => part.forEach((p, k) => assert.ok(p.distanceTo(before[0]![i]![k]!) < 1e-6, 'it opens as it was')))
})

test('a haft that slants in the hand is followed without a leap', async () => {
  for (const file of ['meshy-traveller-male.glb', 'npc-raider-masked.glb', 'npc-smith.glb']) {
    const root = await figure(file)
    for (const side of sides) {
      const hand = handOf(boneOf(root, side))!, was = pose(), radius = 0.0145
      const bones = digits.flatMap((d) => [1, 2, 3].map((k) => root.getObjectByName(`mixamorig${side}Hand${d}${k}`)!))
      for (let i = 0; i <= 60; i++) {
        const slant = 0.25 + 0.5 * Math.sin(i / 9)
        hand.hold({ at: hand.fist(radius, undefined, slant), along: running(side, slant), radius })
        bones.forEach((bone, k) => {
          const turned = i ? was[k]!.angleTo(bone.quaternion) * (180 / Math.PI) : 0
          assert.ok(turned < 14, `${file} ${side}: ${bone.name} leaps ${turned.toFixed(0)} degrees`)
          was[k]!.copy(bone.quaternion)
        })
      }
    }
  }
})

test('the thumb finds the same place whatever it held before', async () => {
  const hand = handOf(boneOf(await figure('meshy-traveller-male.glb'), 'Right'))!, at = hand.fist(0.016), along = running('Right', 0)
  const fresh = closed(hand.build, { at, along, radius: 0.016 }, new Float64Array(5))
  const used = closed(hand.build, { at, along, radius: 0.016 }, new Float64Array([1, -1, 1, 0.5, 0.5]))
  fresh.forEach((q, i) => assert.ok(q.angleTo(used[i]!) < 1e-6))
})

test('three fingers hook the string of a bow and the thumb keeps clear of it', async () => {
  for (const file of ['meshy-traveller-male.glb', 'npc-hunter.glb']) {
    const root = await figure(file), hand = handOf(boneOf(root, 'Right'))!
    hand.hook()
    const { near } = gripOf(handSkin(root, 'Right'), { at: hand.onString(), along: running('Right', 0), radius: 0.0016 })
    for (const digit of ['Index', 'Middle', 'Ring']) assert.ok(Math.abs(near[digit]!) < 0.006, `${file}: ${digit} is ${mm(near[digit]!)} from the string`)
    assert.ok(near.Thumb! > 0.01 && near.Palm! > 0.01, `${file}: the thumb is ${mm(near.Thumb!)} from the string`)
  }
})

const stick = (radius: number) => new Mesh(new CylinderGeometry(radius, radius, 1.4, 12))
/** Puts a stick in the fist of the right hand, as sockets do. */
function holding(root: Object3D, radius: number) {
  const bone = boneOf(root, 'Right'), size = bone.getWorldScale(new Vector3()).x, prop = stick(radius)
  prop.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), running('Right', 0))
  prop.scale.setScalar(1 / size)
  prop.position.copy(fistOf(bone, radius)).divideScalar(size)
  bone.add(prop)
  root.updateMatrixWorld(true)
  return prop
}

test('hands close on what hangs in them and open when it is gone', async () => {
  const root = await figure('npc-guard.glb'), hands = grasp(root), radius = 0.015
  assert.equal(grasp(root), hands, 'whoever asks has the same hands')
  hands.update()
  const skin = handSkin(root, 'Right'), shaft = { at: fistOf(boneOf(root, 'Right'), radius), along: running('Right', 0), radius }
  const open = gripOf(skin, shaft), prop = holding(root, radius)
  hands.update(1 / 60)
  assert.ok(gripOf(skin, shaft).near.Pinky! > 0.004 || open.near.Pinky! < 0.004, 'not at once')
  for (let i = 0; i < 10; i++) hands.update(1 / 60)
  const shut = gripOf(skin, shaft)
  for (const digit of digits.slice(1)) assert.ok(Math.abs(shut.near[digit]!) < 0.0045, digit)
  prop.visible = false
  for (let i = 0; i < 12; i++) hands.update(1 / 60)
  same(gripOf(skin, shaft).near, open.near, 'they are as easy as before')
})

test('the left hand joins in on a haft for two hands, when it is there', async () => {
  const root = await figure('npc-guard.glb'), hands = grasp(root), radius = 0.015, prop = holding(root, radius)
  const [right, left] = sides.map((side) => boneOf(root, side)) as [Object3D, Object3D], skin = handSkin(root, 'Left')
  const shaft = { at: fistOf(left, radius), along: running('Left', 0), radius }
  hands.update()
  const easy = gripOf(skin, shaft).near
  // The left hand is moved to the haft, .3 m along it.
  const put = () => {
    root.updateMatrixWorld(true)
    const to = right.localToWorld(prop.position.clone()).add(new Vector3(0, 1, 0).transformDirection(prop.matrixWorld).multiplyScalar(-0.3))
    left.quaternion.premultiply(left.parent!.getWorldQuaternion(left.quaternion.clone()).invert().multiply(right.getWorldQuaternion(right.quaternion.clone())).multiply(left.quaternion.clone().invert()))
    root.updateMatrixWorld(true)
    const fist = left.localToWorld(fistOf(left, radius).divideScalar(left.getWorldScale(new Vector3()).x))
    left.position.copy(left.parent!.worldToLocal(left.getWorldPosition(new Vector3()).add(to).sub(fist)))
    root.updateMatrixWorld(true)
  }
  put()
  hands.update()
  same(gripOf(skin, shaft).near, easy, 'a haft for one hand is left alone')
  prop.userData.twoHanded = true
  hands.update()
  const { near } = gripOf(skin, shaft)
  for (const digit of digits.slice(1)) assert.ok(Math.abs(near[digit]!) < 0.0045, `${digit} is ${mm(near[digit]!)} from the haft`)
})

test('a hand closes on what it is told of, and lets go when nobody tells', async () => {
  const root = await figure('npc-farmer-woman.glb'), hands = grasp(root), bone = boneOf(root, 'Left'), radius = 0.0175, skin = handSkin(root, 'Left')
  const shaft = { at: fistOf(bone, radius), along: running('Left', 0), radius }, size = bone.getWorldScale(new Vector3()).x
  hands.update()
  const easy = gripOf(skin, shaft).near, at = bone.localToWorld(shaft.at.clone().divideScalar(size)), along = shaft.along.clone().transformDirection(bone.matrixWorld)
  for (let i = 0; i < 12; i++) hands.take('Left', at, along, radius), hands.update(1 / 60)
  const { near } = gripOf(skin, shaft)
  for (const digit of digits.slice(1)) assert.ok(Math.abs(near[digit]!) < 0.0045, `${digit} is ${mm(near[digit]!)} from it`)
  for (let i = 0; i < 12; i++) hands.update(1 / 60)
  same(gripOf(skin, shaft).near, easy, 'it is as easy as before')
})
