import { finishNames } from '../src/items/palettes.ts'
import { finishFor } from '../src/items/finishes.ts'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { bladeWear } from '../src/character/battle-wear.ts'
import { Bone, Group, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { blockout, gear, visibleGear } from '../src/character/gear.ts'
import { findBone, sockets, visibleSlots } from '../src/character/sockets.ts'
import { Equipment } from '../src/items/equipment.ts'
import { bagFrom, registry, starterBag } from '../src/items/kit.ts'
import { equipmentRows, positionLabel } from '../src/ui/inventory.ts'

function skeleton(scale = 1) {
  const root = new Group()
  root.scale.setScalar(scale)
  const bones: Record<string, Bone> = {}
  for (const name of ['mixamorig:Head', 'mixamorig:RightHand', 'mixamorig:LeftHand']) {
    const bone = new Bone()
    bone.name = name
    root.add(bone)
    bones[name] = bone
  }
  return { root, bones }
}
const slotOf = (bag: ReturnType<typeof starterBag>, item: string) =>
  bag.inventory.entries().find((e) => e.stack.item === 'northbound:' + item)!.index

test('the starter bag holds valid items and nothing is worn', () => {
  const bag = starterBag()
  assert.ok(bag.inventory.count('northbound:dried-fish') === 4)
  assert.equal(bag.equipment.entries().length, 0)
  const copy = bagFrom(bag.inventory.toData(), bag.equipment.toData())
  assert.deepEqual(copy.inventory.toData(), bag.inventory.toData())
})

test('sockets are data per rig and resolve bones by pattern', () => {
  for (const id of ['meshy-humanoid-v1', 'meshy-humanoid-hands-v1'])
    assert.deepEqual(visibleSlots(id).sort(), ['feet', 'hands', 'head', 'mainHand', 'offHand', 'quiver', 'ranged'])
  assert.deepEqual(visibleSlots('unknown-rig'), [])
  const names = ['mixamorig:LeftHand', 'mixamorig:RightHand', 'mixamorig:RightHandIndex1']
  assert.equal(findBone(sockets['meshy-humanoid-v1']!.mainHand!, names), 'mixamorig:RightHand')
  assert.equal(findBone(sockets['meshy-humanoid-v1']!.mainHand!, ['Spine']), undefined)
})

test('visible gear follows the equipment, one item per socket', () => {
  const bag = starterBag()
  bag.equipment.equip(bag.inventory, slotOf(bag, 'seax'))
  bag.equipment.equip(bag.inventory, slotOf(bag, 'round-shield'))
  bag.equipment.equip(bag.inventory, slotOf(bag, 'wool-cloak')) // no socket
  const seen = visibleGear(bag.equipment, 'meshy-humanoid-v1')
  assert.deepEqual([...seen.keys()].sort(), ['mainHand', 'offHand'])
  assert.equal(visibleGear(bag.equipment, 'unknown-rig').size, 0)
  assert.equal(visibleGear(new Equipment(registry), 'meshy-humanoid-v1').size, 0)
})

test('gear attaches, swaps and removes items on the right bones', () => {
  const { root, bones } = skeleton()
  const g = gear(root, 'meshy-humanoid-v1')
  const bag = starterBag()
  g.sync(bag.equipment)
  assert.deepEqual(g.slots, [])
  bag.equipment.equip(bag.inventory, slotOf(bag, 'seax'))
  bag.equipment.equip(bag.inventory, slotOf(bag, 'iron-helmet'))
  g.sync(bag.equipment)
  assert.deepEqual(g.slots.sort(), ['head', 'mainHand'])
  assert.equal(bones['mixamorig:RightHand']!.children[0]!.name, 'gear:northbound:seax')
  assert.equal(bones['mixamorig:Head']!.children[0]!.name, 'gear:northbound:iron-helmet')
  assert.equal(bones['mixamorig:LeftHand']!.children.length, 0)
  // Swapping the weapon replaces the visual, not adds to it.
  bag.equipment.equip(bag.inventory, slotOf(bag, 'hand-axe'))
  g.sync(bag.equipment)
  assert.equal(bones['mixamorig:RightHand']!.children.length, 1)
  assert.equal(bones['mixamorig:RightHand']!.children[0]!.name, 'gear:northbound:hand-axe')
  // Syncing again changes nothing.
  const before = bones['mixamorig:RightHand']!.children[0]
  g.sync(bag.equipment)
  assert.equal(bones['mixamorig:RightHand']!.children[0], before)
  bag.equipment.unequip(bag.inventory, 'mainHand/0')
  bag.equipment.unequip(bag.inventory, 'head/0')
  g.sync(bag.equipment)
  assert.deepEqual(g.slots, [])
  assert.equal(bones['mixamorig:Head']!.children.length, 0)
})

test('items stay in metres on a scaled skeleton', () => {
  const { root, bones } = skeleton(0.01)
  const g = gear(root, 'meshy-humanoid-v1')
  const bag = starterBag()
  bag.equipment.equip(bag.inventory, slotOf(bag, 'seax'))
  g.sync(bag.equipment)
  assert.ok(Math.abs(bones['mixamorig:RightHand']!.children[0]!.scale.x - 100) < 1e-9)
})

test('a model resolver supplies real models, only for fitted rigs', () => {
  const { root, bones } = skeleton()
  const custom = new Object3D()
  custom.name = 'real'
  const rigs: string[] = []
  const g = gear(root, 'meshy-humanoid-v1', (_, rig) => (rigs.push(rig), custom))
  const bag = starterBag()
  bag.equipment.equip(bag.inventory, slotOf(bag, 'seax'))
  bag.equipment.equip(bag.inventory, slotOf(bag, 'iron-helmet'))
  g.sync(bag.equipment)
  // The seax names a model fitted to this rig; the helmet has none yet.
  assert.deepEqual(rigs, ['meshy-humanoid-v1'])
  assert.equal(bones['mixamorig:RightHand']!.children[0], custom)
  assert.equal(bones['mixamorig:Head']!.children[0]!.userData.temporary, true)
  // When the resolver has nothing, the blockout stands in.
  const other = skeleton()
  gear(other.root, 'meshy-humanoid-v1', () => undefined).sync(bag.equipment)
  assert.equal(other.bones['mixamorig:RightHand']!.children[0]!.userData.temporary, true)
})

test('blockouts cover the held and worn families and are flagged temporary', () => {
  for (const id of [
    'seax', 'sword', 'hand-axe', 'dane-axe', 'spear', 'round-shield', 'iron-helmet',
  ]) {
    const shape = blockout(registry.get('northbound:' + id))
    assert.ok(shape, id)
    assert.equal(shape.userData.temporary, true)
  }
  assert.equal(blockout(registry.get('northbound:dried-fish')), undefined)
})

test('inventory rows list every slot kind plus extra worn layers', () => {
  const base = equipmentRows([])
  assert.ok(base.includes('head/0') && base.includes('mainHand/0') && base.includes('accessory/1'))
  const rows = equipmentRows(['torso/2'])
  assert.ok(rows.includes('torso/2'))
  assert.ok(rows.indexOf('head/0') < rows.indexOf('torso/2'))
  assert.equal(new Set(rows).size, rows.length)
  assert.equal(positionLabel('torso/1'), 'Body 2')
  assert.equal(positionLabel('mainHand/0'), 'Main hand')
})

test('a helmet tucks hair inside and puts it back when removed', async () => {
  const { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, MeshBasicMaterial, Skeleton, SkinnedMesh } = await import('three')
  const { tuckHair } = await import('../src/character/tuck.ts')
  const head = new Bone()
  head.name = 'mixamorig:Head'
  // Bone frame in centimetres (scale 0.01), like the Meshy rigs.
  const geometry = new BufferGeometry()
  const points = [
    [0, 30, -2], // hair high above the crown: must move
    [0, 20, -20], // a knot of hair far behind: must move
    [0, 5, 10], // the chin, below the rim: must stay
    [0, 30, 0], // high, but bound to another bone: must stay
  ]
  geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3))
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute([0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0], 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0], 4))
  const other = new Bone()
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
  const root = new Group()
  root.add(mesh, head, other)
  mesh.bind(new Skeleton([head, other]))
  const shared = mesh.geometry
  const shell = { centre: [0, 0.148, -0.012] as const, radii: { x: 0.088, up: 0.108, front: 0.068, back: 0.108 }, above: 0.152 }
  const restore = tuckHair(root, 'mixamorig:Head', shell, 0.01)
  assert.notEqual(mesh.geometry, shared, 'shared geometry was edited')
  assert.deepEqual([...shared.attributes.position!.array], points.flat())
  const at = (i: number) => [0, 1, 2].map((k) => mesh.geometry.attributes.position!.getComponent(i, k) / 100)
  const inside = ([x, y, z]: number[]) =>
    Math.hypot(x! / 0.088, Math.max(0, y! - 0.148) / 0.108, (z! + 0.012) / (z! + 0.012 > 0 ? 0.068 : 0.108)) <= 1.0001
  assert.ok(inside(at(0)) && inside(at(1)), 'hair still outside')
  assert.deepEqual(at(2).map((n) => n * 100), points[2])
  assert.deepEqual(at(3).map((n) => n * 100), points[3])
  restore()
  assert.deepEqual([...mesh.geometry.attributes.position!.array], points.flat())
})

test('a sheathed seax rests on its holster and moves to the hand', async () => {
  const { Quaternion, Vector3 } = await import('three')
  const { seaxModel } = await import('../src/items/seax-model.ts')
  const root = new Group()
  root.scale.setScalar(0.01)
  const hips = new Bone()
  hips.name = 'mixamorigHips'
  const hand = new Bone()
  hand.name = 'mixamorigRightHand'
  hand.position.set(30, 100, 10)
  hand.rotation.set(0.4, -0.2, 0.9)
  root.add(hips)
  hips.add(hand)
  const g = gear(root, 'meshy-humanoid-v1', () => seaxModel())
  const bag = starterBag()
  const id = bag.inventory.entries().find((e) => e.stack.item === 'northbound:seax')!.index
  bag.equipment.equip(bag.inventory, id)
  g.sync(bag.equipment)
  assert.equal(g.canSheathe('mainHand'), true)
  const sheath = hips.children.find((c) => c.name === 'seax:sheath')!
  assert.ok(sheath, 'sheath on the hips')
  const knife = sheath.userData.seat.children[0]
  assert.equal(knife.name, 'gear:northbound:seax')
  g.stow('mainHand', false)
  assert.equal(knife.parent, hand)
  // The grip target puts the hand where the knife would lie in its seat.
  const p = new Vector3(), q = new Quaternion()
  assert.equal(g.gripTarget('mainHand', p, q), true)
  hand.position.copy(p).multiplyScalar(100) // root scale 0.01, hips at origin
  hand.quaternion.copy(q)
  root.updateMatrixWorld(true)
  const seat = (sheath.userData.seat as Object3D).getWorldPosition(new Vector3())
  const held = knife.getWorldPosition(new Vector3())
  assert.ok(held.distanceTo(seat) < 1e-6, 'held knife matches the seat')
  const a = (sheath.userData.seat as Object3D).getWorldQuaternion(new Quaternion())
  assert.ok(knife.getWorldQuaternion(new Quaternion()).angleTo(a) < 1e-6)
  // The held blade, for hits: from the grip to the point, 30 cm.
  const base = new Vector3(), tip = new Vector3()
  knife.userData.blade = [0.075, 0.375]
  assert.equal(g.bladeSegment('mainHand', base, tip), true)
  assert.ok(Math.abs(base.distanceTo(tip) - 0.3) < 1e-6)
  g.stow('mainHand', true)
  assert.equal(knife.parent, sheath.userData.seat)
  assert.equal(g.bladeSegment('mainHand', base, tip), false, 'sheathed')
  bag.equipment.unequip(bag.inventory, 'mainHand/0')
  g.sync(bag.equipment)
  assert.equal(hips.children.length, 1, 'sheath removed with the item')
})

test('authored item files supply the model, its sheath and seat', async () => {
  const { useItemAsset, itemModel } = await import('../src/items/item-models.ts')
  const scene = new Group()
  const knife = new Group()
  knife.name = 'seax'
  const sheath = new Group()
  sheath.name = 'seax_sheath'
  const seat = new Object3D()
  seat.name = 'seax_seat'
  sheath.add(seat)
  scene.add(knife, sheath)
  const before = itemModel(registry.get('northbound:seax'))!
  assert.equal(before.name, 'seax', 'built-in stand-in before loading')
  useItemAsset('northbound:seax', scene)
  const made = itemModel(registry.get('northbound:seax'))!
  assert.notEqual(made, knife)
  assert.equal(made.userData.sheath.name, 'seax_sheath')
  assert.equal(made.userData.sheath.userData.seat.name, 'seax_seat')
  assert.equal(made.userData.sheathSource, undefined)
  assert.deepEqual(made.userData.blade, [0.075, 0.375])
  assert.throws(() => useItemAsset('northbound:axe', scene))
})

test('authored equipment files fit the Meshy rigs', async () => {
  const { readFileSync } = await import('node:fs')
  const { itemModel } = await import('../src/items/item-models.ts')
  for (const [id, file] of [
    ['northbound:sword', 'sword'],
    ['northbound:spear', 'spear'],
    ['northbound:broad-axe', 'broad-axe'],
    ['northbound:hand-axe', 'hand-axe'],
    ['northbound:round-shield', 'round-shield'],
  ] as const) {
    const item = registry.get(id)
    assert.equal(item.model, id)
    assert.ok(item.rigs?.includes('meshy-humanoid-v1'))
    // Until the file is read there is no model, so the blockout shows.
    assert.equal(itemModel(item), undefined)
    assert.ok(blockout(item))
    const glb = readFileSync(`public/assets/items/${file}.glb`)
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString())
    assert.ok(
      json.nodes.some((node: { name?: string }) => node.name === file),
      `${file}.glb has a node named ${file}`,
    )
  }
})

test('two copies keep separate finishes through swaps and save/load', () => {
  const { inventory, equipment } = starterBag()
  const item = 'northbound:sword'
  inventory.add({ item, count: 1 })
  const copies = inventory.entries().filter(e => e.stack.item === item)
  for (const [i, copy] of copies.entries()) {
    assert.ok(equipment.equip(inventory, copy.index).ok)
    assert.ok(equipment.setVariant('mainHand/0', i ? 'Midnight' : 'Ember'))
  }
  assert.throws(() => equipment.setVariant('mainHand/0', 'missing'))
  const loaded = bagFrom(inventory.toData(), equipment.toData())
  assert.equal(loaded.equipment.at('mainHand/0')?.variant, 'Midnight')
  assert.equal(loaded.inventory.entries().find(e => e.stack.item === item)?.stack.variant, 'Ember')
  assert.equal(finishFor('northbound:dried-fish'), undefined)
  assert.equal(finishFor('northbound:round-shield', 'painted'), 'Original')
  assert.equal(new Set(finishNames).size, 15)
})

test('belt and sling hold equipped arms between draws and clear on unequip',async()=>{
  const { Equipment }=await import('../src/items/equipment.ts')
  const { registry }=await import('../src/items/kit.ts')
  const { Vector3 }=await import('three')
  const root=new Group()
  for (const part of ['Hips','Spine2','RightHand']) {
    const bone=new Bone()
    bone.name='mixamorig'+part
    root.add(bone)
  }
  const worn=gear(root,'meshy-humanoid-v1',()=>{
    const model=new Group()
    model.userData.blade=[.15,.6]
    return model
  },true)
  for (const [id,parent] of [['sword','Hips'],['bearded-axe','Hips'],['hunting-spear','Spine2'],['dane-axe','Spine2']]) {
    worn.sync(Equipment.from(registry,{'mainHand/0':{item:'northbound:'+id,count:1}}))
    assert.equal(worn.node('mainHand')?.parent?.parent?.name,'mixamorig'+parent)
    assert.equal(worn.bladeSegment('mainHand',new Vector3(),new Vector3()),false)
    worn.stow('mainHand',false)
    assert.equal(worn.node('mainHand')?.parent?.name,'mixamorigRightHand')
    worn.sync(Equipment.from(registry,{}))
    assert.ok(root.children.every(bone=>bone.children.length===0))
  }
})

test('a weapon stain never changes the shared finish or the next weapon', () => {
  const steel = new MeshStandardMaterial()
  function weapon() {
    const item = new Group()
    item.userData.blade = [.1,.8]
    const edge = new Mesh(undefined,steel)
    item.add(edge)
    return {item,edge}
  }
  const a = weapon(), b = weapon(), wear = bladeWear()
  wear.stain(a.item,.7)
  assert.notEqual(a.edge.material,steel)
  assert.equal(b.edge.material,steel)
  wear.stain(b.item,1)
  assert.equal(a.edge.material,steel)
  wear.step(20,1)
  assert.equal(b.edge.material,steel)
})
