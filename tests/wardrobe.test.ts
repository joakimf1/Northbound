import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { BufferAttribute, BufferGeometry, Vector3, type Mesh, type SkinnedMesh } from 'three'
import { original, readAppearance } from '../src/character/appearance.ts'
import { cloaks } from '../src/character/cloaks.ts'
import { mantles, trousers, tunics, type Garment, wardrobe } from '../src/character/clothes.ts'
import { bath, dyes, type Dye } from '../src/character/dyes.ts'
import { partsOf, plan, type Dress } from '../src/character/garments.ts'
import { gear } from '../src/character/gear.ts'
import { beardColour, beards, hairColours, hairstyles, type Growth } from '../src/character/looks.ts'
import { reach, type HairShell } from '../src/character/tuck.ts'
import pictures from '../src/items/clothes.json' with { type: 'json' }
import { Equipment } from '../src/items/equipment.ts'
import { registry } from '../src/items/kit.ts'
import { dressed, rig, worn } from './dressed.ts'
import { rigAsset, traveller } from './fighter.ts'

const files = 'public/assets/characters/'
const each = <T extends object>(of: T) => Object.keys(of) as (keyof T)[]
/** His own look with one thing changed, for everything there is to change. */
const looks: Dress[] = [
  ...each(tunics).map((tunic) => ({ ...original, tunic })), ...each(trousers).map((legs) => ({ ...original, trousers: legs })),
  // The wool cloak is an item in the bag.
  ...[...each(cloaks), 'Wool' as const].map((cloak) => ({ ...original, cloak })), ...each(hairstyles).map((hairstyle) => ({ ...original, hairstyle })),
  ...each(beards).map((beard) => ({ ...original, beard })), { ...original, tunic: 'Mail', trousers: 'Feast', cloak: 'None', hairstyle: 'Shaven', beard: 'Shaven' },
]

test('every garment has a name, a line about it, a file and a picture', () => {
  for (const part of each(wardrobe)) for (const [choice, { name, about, file }] of Object.entries<Garment>(wardrobe[part])) {
    assert.ok(name && about, choice)
    if (file) assert.ok(existsSync(files + 'garment-' + file + '.glb'), file)
    if (choice !== 'None') assert.ok(pictures.names.includes(part + '-' + choice), part + ' ' + choice)
  }
  assert.deepEqual(Object.keys(mantles).sort(), Object.keys(cloaks).sort())
})

test('he keeps all of his own until something else is chosen, and each thing comes off alone', () => {
  const his = plan(original)
  assert.equal(his.pieces.length, 0)
  assert.equal(his.drape, false)
  const without = (look: Partial<Dress>) => { const { keeps } = plan({ ...original, ...look }); return [...his.keeps].filter((part) => !keeps.has(part)).sort() }
  assert.deepEqual(without({ cloak: 'None' }), ['cape', 'clasp', 'collar'])
  assert.deepEqual(without({ trousers: 'Hunter' }), ['legs'])
  assert.deepEqual(without({ tunic: 'Work' }), ['bib', 'collar', 'top'])
  assert.deepEqual(without({ hairstyle: 'Short' }), ['crown'])
  assert.deepEqual(without({ beard: 'Braided' }), ['jaw'])
  // His own beard is only longer or shorter.
  assert.deepEqual(without({ beard: 'Long' }), [])
})

test('whatever a look puts on him is in its file, on joints he has, with whole weights and lit', async () => {
  const { scene } = await traveller(), joints = new Set((scene.getObjectByName('char1') as SkinnedMesh).skeleton.bones.map((bone) => bone.name.replace(/^mixamorig/, '')))
  const seen = new Set<string>()
  for (const { file, mesh } of looks.flatMap((look) => plan(look).pieces)) {
    const id = file + ':' + mesh
    if (seen.has(id)) continue
    seen.add(id)
    const { scene: made } = await rigAsset(file), piece = made.getObjectByName(mesh) as Mesh | undefined, geometry = piece?.geometry, names = made.userData.joints as string[]
    assert.ok(geometry?.index && geometry.hasAttribute('uv') && geometry.hasAttribute('normal'), id)
    const { index, attributes: { position, normal, skinIndex, skinWeight } } = geometry
    for (let i = 0; i < skinWeight!.count; i++) {
      let sum = 0
      for (let k = 0; k < 4; k++) {
        const share = skinWeight!.getComponent(i, k)
        sum += share
        if (share > 0) assert.ok(joints.has(names[skinIndex!.getComponent(i, k)]!), id)
      }
      assert.ok(Math.abs(sum - 1) < 0.02, `${id} ${i}: ${sum}`)
    }
    made.updateMatrixWorld(true)
    // A corner without a direction is black in any light; a sliver of no breadth does not show.
    const at = [0, 1, 2].map(() => new Vector3()) as [Vector3, Vector3, Vector3], n = new Vector3()
    for (let t = 0; t < index!.count; t += 3) {
      at.forEach((p, k) => p.fromBufferAttribute(position!, index!.getX(t + k)).applyMatrix4(piece!.matrixWorld))
      const [a, b, c] = at, wide = b.sub(a).cross(c.sub(a)).length()
      if (wide > 2e-6) for (let k = 0; k < 3; k++) assert.ok(n.fromBufferAttribute(normal!, index!.getX(t + k)).length() > 0.5, `${id} ${t + k}`)
    }
  }
  const all: Growth[] = [...Object.values(hairstyles), ...Object.values(beards)]
  assert.equal([...seen].filter((id) => /^(hair|beard)-/.test(id)).length, all.filter(({ file }) => file).length)
})

test('his skin is told apart by where it is, whatever the order of its triangles', async () => {
  const [{ scene }, map] = await Promise.all([traveller(), rigAsset('garment-traveller')])
  map.scene.updateMatrixWorld(true)
  const { geometry } = scene.getObjectByName('char1') as SkinnedMesh, rest = geometry.getAttribute('position') as BufferAttribute
  const order = partsOf(geometry, rest, map.scene), count = (part: string) => order.filter((one) => one === part).length
  assert.equal(order.length, geometry.index!.count / 3)
  for (const part of ['head', 'crown', 'jaw', 'bib', 'top', 'collar', 'legs', 'cape', 'clasp']) {
    const source = map.scene.getObjectByName('own-' + part) as Mesh
    if (part === 'top') {
      // rig-hands splits the cuffs into smaller triangles. Compare their
      // coverage in bind space, independent of the new wrist tessellation.
      const area = (mesh: BufferGeometry, reference: boolean) => {
        const index = mesh.index!, p = mesh.getAttribute('position')
        const a = new Vector3(), b = new Vector3(), c = new Vector3()
        let sum = 0
        for (let t = 0; t < index.count; t += 3) {
          if (!reference && order[t / 3] !== part) continue
          a.fromBufferAttribute(p, index.getX(t))
          b.fromBufferAttribute(p, index.getX(t + 1))
          c.fromBufferAttribute(p, index.getX(t + 2))
          if (reference) for (const point of [a, b, c]) point.applyMatrix4(source.matrixWorld)
          sum += b.sub(a).cross(c.sub(a)).length() / 2
        }
        return sum
      }
      const expected = area(source.geometry, true)
      assert.ok(Math.abs(area(geometry, false) - expected) < expected * 0.001, 'tunic coverage')
      continue
    }
    const size = source.geometry.index!.count / 3
    assert.ok(Math.abs(count(part) - size) <= size * 0.02, `${part}: ${count(part)} of ${size}`)
  }
  const back: number[] = []
  for (let t = order.length - 1; t >= 0; t--) for (let k = 0; k < 3; k++) back.push(geometry.index!.getX(t * 3 + k))
  assert.deepEqual(partsOf(new BufferGeometry().setIndex(back), rest, map.scene).reverse(), order)
})

test('clothes and hair go on over his own skeleton, and he can have his own back', async () => {
  const { model, skin, wear } = await dressed(), whole = skin.geometry.index!.count
  assert.deepEqual(worn(model), [])
  await wear({ tunic: 'Mail', cloak: 'Voyager', hairstyle: 'Shaven', beard: 'Braided' })
  assert.deepEqual(worn(model), ['traveller:cloak', 'worn:beard', 'worn:jaw', 'worn:scalp', 'worn:skin', 'worn:thighs', 'worn:top', 'worn:yoke'])
  assert.ok(skin.geometry.index!.count < whole / 2)
  model.traverse((node) => { if (/^worn:/.test(node.name)) assert.equal((node as SkinnedMesh).skeleton, skin.skeleton) })
  await wear({ cloak: 'None' })
  assert.deepEqual(worn(model), ['worn:skin', 'worn:top'])
  await wear({})
  assert.deepEqual(worn(model), [])
  assert.equal(skin.geometry.index!.count, whole)
})

test('of two looks chosen at once he gets the last', async () => {
  const { model, apply, wear } = await dressed()
  apply({ ...original, tunic: 'Feast', trousers: 'Feast', cloak: 'None' })
  await wear({ hairstyle: 'Cropped' })
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.deepEqual(worn(model), ['worn:scalp'])
})

test('a broader man fills his clothes', async () => {
  const { model, wear } = await dressed({ tunic: 'Work', cloak: 'None' })
  const top = () => (model.getObjectByName('worn:top') as Mesh).geometry.getAttribute('position')
  const widest = () => { let most = 0; for (let i = 0; i < top().count; i++) if (top().getY(i) < 1.2) most = Math.max(most, top().getZ(i)); return most }
  const slim = widest()
  await wear({ tunic: 'Work', cloak: 'None', build: 'Stout' })
  assert.ok(widest() > slim + 0.01)
})

test('every garment takes the dyes it is offered in, and is as it was made without', () => {
  const red = (of: string, dye: Dye) => bath(of, dye).dye.value.r
  for (const [part, all] of [['top', tunics], ['legs', trousers]] as const) for (const { file } of Object.values<Garment>(all)) {
    if (!file) continue
    for (const dye of each(dyes)) assert.equal(red(file + ':' + part, dye) > 0, dye !== 'Made', `${file} ${dye}`)
  }
  assert.equal(red('mail:skin', 'Madder'), 0)
})

test('his beard goes with his hair until it has a colour of its own', () => {
  assert.equal(beardColour('Same', 'Raven'), hairColours.Raven)
  assert.equal(beardColour('Copper', 'Raven'), hairColours.Copper)
  // His own is a little darker than his hair.
  assert.ok(beardColour('Same', 'Flax') < hairColours.Flax)
})

test('a look saved before there were other clothes is still his', () => {
  const old = readAppearance('{"hair":"Umber","beard":"Long","build":"Stout","cloth":"Indigo","cloak":"Scout"}')
  assert.deepEqual(old, { ...original, hair: 'Umber', beard: 'Long', build: 'Stout', cloak: 'Scout' })
  const look = { ...original, hairstyle: 'Tail', beard: 'Forked', beardColour: 'Silver', complexion: 'Olive', eyes: 'Green', tunic: 'Jerkin', cloth: 'Linen', trousers: 'Woven', trouserDye: 'Moss', cloakDye: 'Woad' }
  assert.deepEqual(readAppearance(JSON.stringify(look)), look)
})

test('any hair goes in under his helmet, a high tail whole', async () => {
  const equipment = Equipment.from(registry, { 'head/0': { item: 'northbound:iron-helmet', count: 1 } })
  for (const hairstyle of ['Swept', 'Bobbed', 'Tail'] as const) {
    const { model, skin } = await dressed({ hairstyle, cloak: 'None' }), held = gear(model, rig)
    const hair = (model.getObjectByName('worn:hair') ?? skin) as SkinnedMesh, before = hair.geometry.getAttribute('position').array.slice()
    held.sync(equipment)
    const helmet = held.node('head')!, shell = helmet.userData.hairShell as HairShell, p = new Vector3()
    model.updateMatrixWorld(true)
    const { position, skinIndex, skinWeight } = hair.geometry.attributes, head = hair.skeleton.bones.findIndex(({ name }) => name === 'mixamorigHead')
    for (let i = 0; i < position!.count; i++) {
      let share = 0
      for (let k = 0; k < 4; k++) if (skinIndex!.getComponent(i, k) === head) share += skinWeight!.getComponent(i, k)
      if (share < 0.6) continue
      helmet.worldToLocal(hair.getVertexPosition(i, p).applyMatrix4(hair.matrixWorld))
      const { out, lower } = reach(p, shell), over = p.y - (shell.above - lower)
      if (hairstyle === 'Tail') assert.ok(over > -1e-4, 'the tail hangs out')
      if (over > 1e-4) assert.ok(out < 1.001, `${hairstyle} ${i}: ${out}`)
    }
    held.sync(new Equipment(registry))
    assert.deepEqual(hair.geometry.getAttribute('position').array, before)
  }
})
