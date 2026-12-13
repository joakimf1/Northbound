import { drape } from '../src/character/cloaks.ts'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Bone, Skeleton, BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, SkinnedMesh } from 'three'
import { original, readAppearance, travellerAppearance } from '../src/character/appearance.ts'

test('a saved look accepts known choices and falls back for damaged fields', () => {
  assert.deepEqual(readAppearance(null), original)
  assert.deepEqual(readAppearance('{'), original)
  assert.deepEqual(readAppearance('{"hair":"Silver","build":"constructor","cloth":8}'),
    { ...original, hair: 'Silver' })
})

test('shape changes are reversible and leave shared geometry, hands and feet alone', () => {
  const source = new BufferGeometry()
  const data = new Float32Array(23877 * 3)
  data.set([.1, 1, .1, 0, 1.54, .1, .5, .95, .08, .1, .05, .1])
  source.setAttribute('position', new Float32BufferAttribute(data, 3))
  const actor = new SkinnedMesh(source, new MeshStandardMaterial())
  assert.equal(travellerAppearance(actor), undefined)
  actor.name = 'char1'
  const apply = travellerAppearance(actor)!
  const shape = actor.geometry.getAttribute('position')
  apply({ ...original, beard: 'Long', build: 'Stout' })
  assert.ok(shape.getX(0) > .11)
  assert.ok(shape.getY(1) < 1.5)
  assert.deepEqual(shape.array.slice(6, 12), data.slice(6, 12))
  assert.deepEqual(source.getAttribute('position').array, data)
  apply(original)
  assert.deepEqual(shape.array, data)
})

test('old looks keep fur and each new cloak persists independently of the dye', () => {
  assert.equal(readAppearance('{"cloth":"Ochre"}').cloak, 'Fur')
  for (const cloak of ['Leather','Scout','Voyager','Herald']) {
    const look = { ...original, cloak, cloth: 'Madder' }
    assert.deepEqual(readAppearance(JSON.stringify(look)), look)
  }
})

test('the three drapes have different hems and normalized skinning weights', () => {
  const body = new SkinnedMesh()
  body.bind(new Skeleton(['Hips','Spine','Spine1','Spine2'].map(name => {
    const bone = new Bone()
    bone.name = name
    return bone
  })))
  const lengths = new Set<number>()
  for (const style of ['Scout','Voyager','Herald'] as const) {
    const cape = drape(body, style, 0)!
    assert.equal(cape.skeleton, body.skeleton)
    const w = cape.geometry.getAttribute('skinWeight')
    for (let i=0; i<w.count; i++) assert.ok(Math.abs(w.getX(i)+w.getY(i)-1) < 1e-6)
    cape.geometry.computeBoundingBox()
    lengths.add(cape.geometry.boundingBox!.min.y)
  }
  assert.equal(lengths.size, 3)
})
