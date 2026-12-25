// Helmets, shields and guards of src/items/war-gear.ts: that the game's own
// file has them all, that they sit on the traveller without his hair or his
// sleeves coming through, and that every size of shield can be carried,
// struck past and guarded with. See tests/natural.ts for the measures.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Bone, Box3, Group, Mesh, Raycaster, Vector3, type BufferGeometry, type Object3D, type SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { original, travellerAppearance } from '../src/character/appearance.ts'
import { gear, visibleGear } from '../src/character/gear.ts'
import { loadMeshyTraveller } from '../src/character/meshy.ts'
import { boardRadius } from '../src/character/shield-grip.ts'
import type { HairShell, Tube } from '../src/character/tuck.ts'
import { weapons } from '../src/character/forms.ts'
import { traders } from '../src/economy/traders.ts'
import { Equipment } from '../src/items/equipment.ts'
import { itemModel } from '../src/items/item-models.ts'
import { registry } from '../src/items/kit.ts'
import { warGear } from '../src/items/war-gear.ts'
import { fighter, loadWarGear, traveller } from './fighter.ts'
import { boardOf, watch } from './natural.ts'

const short = (id: string) => id.slice(id.indexOf(':') + 1)
const kind = (slot: string) => warGear.filter((item) => item.equip!.slot === slot)
const wear = (...items: [position: string, name: string][]) =>
  Equipment.from(registry, Object.fromEntries(items.map(([position, name]) => [position, { item: 'northbound:' + name, count: 1 }])))
const triangles = (node: Object3D) => {
  let n = 0
  node.traverse((o) => { const g = (o as Mesh).geometry as BufferGeometry | undefined; if (g) n += g.index!.count / 3 })
  return n
}

test('the war gear file holds a model of a sensible size for every item', async () => {
  // Until the file is read there is nothing but stand-ins.
  for (const item of warGear) assert.equal(itemModel(item), undefined, item.id)
  await loadWarGear()
  for (const item of warGear) {
    const model = itemModel(registry.get(item.id))!, name = short(item.id)
    model.updateMatrixWorld(true)
    const size = new Box3().setFromObject(model, true).getSize(new Vector3()), most = Math.max(size.x, size.y, size.z)
    assert.ok(triangles(model) > 5000 && triangles(model) < 34000, `${name}: ${triangles(model)} triangles`)
    const { slot, family } = item.equip!
    if (slot === 'head') {
      assert.ok(most > 0.2 && most < 0.4, `${name} is ${most} m`)
      assert.ok((model.userData.hairShell as HairShell).above > 0, name)
    } else if (slot === 'offHand') {
      assert.equal(family, 'shield')
      assert.deepEqual(model.userData.handle.at, [-0.0115, 0.12, 0], name)
      assert.deepEqual(model.userData.handle.along, [0, 0, 1], name)
      // The number the arm steers by is the board that is seen.
      const radius = boardRadius(model)
      assert.notEqual(model.userData.board, undefined, name)
      assert.ok(Math.abs(size.y / 2 - radius) < 0.012 && Math.abs(size.z / 2 - radius) < 0.012, `${name}: ${size.y / 2} beside ${radius}`)
    } else {
      assert.ok((model.userData.tube as Tube).length > 5, name)
      for (const side of ['_left', '_right']) assert.ok(model.children.some((node) => node.name === name + side), name + side)
    }
  }
})

test('someone in the harbour or at the fair sells every piece, dearer the finer it is', () => {
  const value = (name: string) => Math.max(...traders.flatMap(({ listings }) => listings.filter((l) => l.sells && l.item === 'northbound:' + name).map((l) => l.value)))
  for (const { id } of warGear) assert.ok(value(short(id)) > 0, id)
  for (const row of [
    ['leather-cap', 'nasal-helmet', 'spectacle-helmet', 'mail-coif', 'crested-helmet'],
    ['battered-shield', 'hide-targe', 'ship-shield', 'iron-bound-shield', 'gilded-shield'],
    ['leather-bracers', 'splinted-bracers', 'splinted-greaves'],
  ]) for (let i = 1; i < row.length; i++) assert.ok(value(row[i]!) > value(row[i - 1]!), row[i])
})

function bare() {
  const root = new Group(), bones: Record<string, Bone> = {}
  for (const name of ['Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg']) {
    root.add(bones[name] = new Bone())
    bones[name]!.name = 'mixamorig' + name
  }
  return { root, bones }
}

test('guards come on both sides, over what is worn under them, and leave nothing behind', async () => {
  await loadWarGear()
  const { root, bones } = bare(), g = gear(root, 'meshy-humanoid-v1', itemModel)
  for (const [slot, name, left, right] of [
    ['hands', 'leather-bracers', 'LeftForeArm', 'RightForeArm'], ['hands', 'splinted-bracers', 'LeftForeArm', 'RightForeArm'], ['feet', 'splinted-greaves', 'LeftLeg', 'RightLeg'],
  ] as const) {
    const under = slot === 'hands' ? 'leather-gloves' : 'leather-shoes'
    for (const order of [[[slot + '/0', under], [slot + '/1', name]], [[slot + '/1', name], [slot + '/0', under]]] as [string, string][][]) {
      const worn = wear(...order)
      assert.equal(visibleGear(worn, 'meshy-humanoid-v1').get(slot)!.id, 'northbound:' + name)
      g.sync(worn)
      assert.deepEqual(g.slots, [slot])
      const [one, other] = [bones[left]!, bones[right]!].map((bone) => {
        assert.deepEqual(bone.children.map((node) => node.name), ['gear:northbound:' + name])
        return new Box3().setFromObject(bone, true)
      }) as [Box3, Box3]
      // Mirror images of each other across the limb.
      for (const [a, b] of [[one.min.x, -other.max.x], [one.max.x, -other.min.x], [one.min.y, other.min.y], [one.max.z, other.max.z]] as const) assert.ok(Math.abs(a - b) < 1e-4, `${name}: ${a} and ${b}`)
    }
    g.sync(wear([slot + '/0', under]))
    assert.deepEqual(g.slots, [], 'what has no model is not shown')
    assert.ok(Object.values(bones).every((bone) => !bone.children.length))
  }
})

test('a stand-in is worn until the model has come, then the model once', async () => {
  await loadWarGear()
  let come = false
  const { root, bones } = bare(), g = gear(root, 'meshy-humanoid-v1', (item) => (come ? itemModel(item) : undefined))
  const worn = wear(['head/0', 'nasal-helmet'], ['offHand/0', 'ship-shield'], ['hands/1', 'leather-bracers'])
  const shown = (bone: string) => bones[bone]!.children
  g.sync(worn)
  const before = shown('LeftHand')[0]!
  assert.equal(before.userData.temporary, true)
  assert.equal(shown('LeftForeArm').length, 0, 'nothing stands in for bracers')
  g.sync(worn)
  assert.ok(shown('LeftHand')[0] === before, 'kept while there is nothing better')
  come = true
  g.sync(worn)
  const after = ['Head', 'LeftHand', 'LeftForeArm', 'RightForeArm'].map((bone) => {
    assert.equal(shown(bone).length, 1, bone)
    return shown(bone)[0]!
  })
  assert.ok(after.every((node) => !node.userData.temporary))
  assert.equal(boardRadius(after[1]), 0.45)
  g.sync(worn)
  assert.ok(['Head', 'LeftHand', 'LeftForeArm', 'RightForeArm'].every((bone, i) => shown(bone)[0] === after[i]), 'and left alone from then on')
})

/** Every vertex bound to `name` by `weight` or more, in the frame of `frame`. */
function skinOf(model: Object3D, name: string, weight: number, frame: Object3D) {
  const out: Vector3[] = []
  model.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    const index = mesh.skeleton.bones.findIndex((bone) => bone.name === 'mixamorig' + name), { position, skinIndex, skinWeight } = mesh.geometry.attributes
    const to = frame.matrix.clone().invert().multiply(mesh.skeleton.boneInverses[index]!).multiply(mesh.bindMatrix)
    for (let i = 0; i < position!.count; i++) {
      let w = 0
      for (let k = 0; k < 4; k++) if (skinIndex!.getComponent(i, k) === index) w += skinWeight!.getComponent(i, k)
      if (w >= weight) out.push(new Vector3().fromBufferAttribute(position!, i).applyMatrix4(to))
    }
  })
  return out
}
const placesOf = (model: Object3D) => {
  const all: number[][] = []
  model.traverse((node) => { if ((node as SkinnedMesh).isSkinnedMesh) all.push([...(node as SkinnedMesh).geometry.attributes.position!.array]) })
  return all
}

test('no hair comes through a helmet, and it is as before when the helmet is off', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  await loadWarGear()
  const actor = await loadMeshyTraveller(), g = gear(actor.model, actor.rigId!, itemModel), before = placesOf(actor.model)
  for (const id of ['northbound:iron-helmet', ...kind('head').map((item) => item.id)]) {
    g.sync(wear(['head/0', short(id)]))
    const node = g.node('head')!, shell = node.userData.hairShell as HairShell, [x, y, z] = shell.centre
    // The helmet alone, at the origin.
    const alone = node.clone(true)
    alone.position.set(0, 0, 0); alone.quaternion.identity(); alone.scale.setScalar(1)
    alone.updateMatrixWorld(true)
    const middle = new Vector3(x, y, z), ray = new Raycaster(), out: string[] = []
    let looked = 0
    for (const p of skinOf(actor.model, 'Head', 0.6, node)) {
      const behind = shell.dropAt ? Math.min(1, Math.max(0, z - p.z) / shell.dropAt) : 0
      if (p.y < shell.above - (shell.drop ?? 0) * behind + 0.004) continue
      const way = p.clone().sub(middle), far = way.length()
      if (far < 0.05 || looked++ % 3) continue
      // Seen from outside, the helmet is before the hair. A second look, a
      // hair's breadth beside, for a line that goes just between two triangles.
      way.normalize()
      const covered = [0, 0.0004].some((beside) => {
        ray.set(middle.clone().addScaledVector(way, 0.5).addScalar(beside), way.clone().negate())
        const hit = ray.intersectObject(alone, true)[0]
        return !!hit && 0.5 - hit.distance > far
      })
      if (!covered) out.push(p.toArray().map((v) => Math.round(v * 1000)).join(' '))
    }
    assert.ok(looked > 200, `${id}: ${looked} places looked at`)
    assert.deepEqual(out, [], id)
  }
  g.sync(wear())
  assert.ok(placesOf(actor.model).every((mesh, i) => mesh.every((v, k) => v === before[i]![k])))
})

test('sleeves and leg wraps lie inside the guards whatever his looks, and are as before when those are off', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  await loadWarGear()
  const actor = await loadMeshyTraveller(), g = gear(actor.model, actor.rigId!, itemModel), looks = travellerAppearance(actor.model)!, before = placesOf(actor.model)
  for (const [position, name, ...bones] of [
    ['hands/1', 'leather-bracers', 'LeftForeArm', 'RightForeArm'], ['hands/1', 'splinted-bracers', 'LeftForeArm', 'RightForeArm'], ['feet/1', 'splinted-greaves', 'LeftLeg', 'RightLeg'],
  ] as const) {
    g.sync(wear([position, name]))
    const tube = itemModel(registry.get('northbound:' + name))!.userData.tube as Tube
    // As he is, changed while they are on, and changed back.
    for (const style of [original, { ...original, build: 'Stout', cloak: 'Wool' }, original] as const) for (const bone of bones) {
      looks(style)
      const node = actor.model.getObjectByName('mixamorig' + bone)!.children.find((child) => child.name === 'gear:northbound:' + name)!, side = bone.startsWith('Left') ? 1 : -1
      let looked = 0
      for (const p of skinOf(actor.model, bone, 0.35, node)) {
        const i = tube.findIndex(([y]) => y >= p.y)
        if (i < 1) continue
        const [a, b] = [tube[i - 1]!, tube[i]!], k = (p.y - a[0]) / (b[0] - a[0]), at = (j: 1 | 2 | 3 | 4) => a[j] + (b[j] - a[j]) * k
        const far = Math.hypot((p.x - side * at(1)) / at(3), (p.z - at(2)) / at(4))
        assert.ok(far < 1.061, `${name} on ${bone}: ${far.toFixed(2)} at ${p.y.toFixed(3)}`)
        looked++
      }
      assert.ok(looked > 100, `${name} on ${bone}: ${looked} places looked at`)
    }
  }
  g.sync(wear())
  assert.ok(placesOf(actor.model).every((mesh, i) => mesh.every((v, k) => Math.abs(v - before[i]![k]!) < 1e-5)))
})

for (const { id } of kind('offHand')) for (const weapon of ['sword', 'spear'] as const) {
  test(`the ${short(id)} and the ${weapon}: carried, struck past and guarded with as a body can`, async (t) => {
    t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
    const f = await fighter(weapon, short(id))
    const eye = watch(f.actor.root, f.actor.model), end = (y: number) => f.prop.localToWorld(new Vector3(0, y, 0)), wrong: string[] = []
    const board = f.held.node('offHand')!
    assert.equal(board.name, 'gear:' + id)
    const see = (when: string, { hung = false, jumps = true } = {}) =>
      eye.see({ [hung ? 'hung' : 'haft']: [end(f.rear), end(f.front)] as const, shield: boardOf(board) }, when, { jumps })
    const tell = (doing: string) => wrong.push(...eye.faults().map((fault) => `${doing}: ${fault}`))
    for (const stowed of [true, false]) for (const [gait, speed, guard] of [['standing', 0, 0], ['walking', 1.5, 0], ['running', 4.2, 0], ['on guard', 0, 1]] as const) {
      if (stowed && guard) continue
      f.reset()
      if (stowed) f.blade.reset()
      else f.blade.ready(true)
      f.held.stow('mainHand', stowed)
      Object.assign(f.pose, { speed, forward: speed })
      for (let i = 0; i < 50; i++) f.step(1 / 60, undefined, [], guard)
      for (let i = 0; i < 70; i++) {
        f.step(1 / 60, undefined, [], guard)
        see(String(i), { hung: stowed, jumps: i > 0 })
      }
      tell(`${stowed ? 'sheathed' : 'in hand'}, ${gait}`)
    }
    const { light } = weapons[f.style ?? 'seax']
    for (const kinds of [light.map(() => 'light' as const), ['heavy', 'light'] as const, ['light', 'bash', 'light'] as const]) {
      f.reset()
      Object.assign(f.pose, { speed: 0, forward: 0 })
      for (let i = 0; i < 50; i++) f.step()
      see('rest', { jumps: false })
      f.strike.count = 0
      f.strike.press(f.blade, kinds[0]!, 1, f.style)
      for (let i = 0; i < 700 && (f.strike.playing || i < 2); i++) {
        if (f.strike.cutting && !f.strike.queued && f.strike.count < kinds.length) f.strike.press(f.blade, kinds[f.strike.count]!, 1, f.style)
        f.step(1 / 60, 1.4)
        see(`${f.strike.id} ${f.strike.time.toFixed(2)}`)
      }
      tell(kinds.join(', '))
    }
    for (const [doing, zone] of [['standing', 'body'], ['on guard', 'head']] as const) {
      f.reset()
      for (let i = 0; i < 50; i++) f.step()
      see('rest', { jumps: false })
      for (let i = 0; i < 70; i++) {
        if (i === 6) f.actor.flinch(zone)
        f.step(1 / 60, undefined, [], doing === 'on guard' ? 1 : 0)
        see((i / 60).toFixed(2))
      }
      tell(`${doing}, struck in the ${zone}`)
    }
    assert.deepEqual(wrong, [])
  })
}
