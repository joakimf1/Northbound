// What hangs at the traveller's belt and on his back lies on whatever he wears.
import { strict as assert } from 'node:assert'
import { before, test } from 'node:test'
import { BufferAttribute, Matrix4, Vector3, type InstancedMesh, type Mesh, type Object3D, type SkinnedMesh } from 'three'
import type { Appearance } from '../src/character/appearance.ts'
import { lay, taut } from '../src/character/baldric.ts'
import { gathered, over } from '../src/character/cloak-held.ts'
import { moveCloth } from '../src/character/cloth-motion.ts'
import { gear } from '../src/character/gear.ts'
import { hipsAndThighs, outside, trunk, type Outside } from '../src/character/outside.ts'
import { fillQuiver } from '../src/character/quiver.ts'
import { holsters, sockets } from '../src/character/sockets.ts'
import { arrow } from '../src/items/arrow.ts'
import { Equipment } from '../src/items/equipment.ts'
import { itemModel, useItemAsset } from '../src/items/item-models.ts'
import { registry } from '../src/items/kit.ts'
import { dressed, rig } from './dressed.ts'
import { itemAsset, loadArms } from './fighter.ts'

const quiverFull = { 'quiver/0': { item: 'northbound:arrow', count: 20 } }
const armed = (weapon: string) => Equipment.from(registry, { 'mainHand/0': { item: 'northbound:' + weapon, count: 1 } })
const still = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, side: 0, forward: 0, vy: 0, grounded: true, turn: 0 }

before(async () => {
  await loadArms()
  useItemAsset('northbound:quiver', (await itemAsset('quiver')).scene)
})

/** Every third corner of what is in `node`, in metres in the frame of `bone` at rest. */
function corners(node: Object3D, bone: Object3D, takes: (mesh: Mesh) => boolean = () => true) {
  const all: Vector3[] = [], size = bone.getWorldScale(new Vector3()).x
  node.updateWorldMatrix(true, true)
  node.traverse((mesh) => {
    if (!(mesh as Mesh).isMesh || (mesh as InstancedMesh).isInstancedMesh || !takes(mesh as Mesh)) return
    const at = (mesh as Mesh).geometry.getAttribute('position')
    for (let i = 0; i < at.count; i += 3) all.push(bone.worldToLocal(new Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld)).multiplyScalar(size))
  })
  return all
}
/** The same of a strap, which is skinned. */
function strapped(strap: SkinnedMesh, { made }: Outside) {
  const at = strap.geometry.getAttribute('position'), back = new Matrix4().copy(made).invert()
  return Array.from({ length: Math.ceil(at.count / 3) }, (_, i) => new Vector3().fromBufferAttribute(at, i * 3).applyMatrix4(back))
}
/** A strap may cut through a fold, or go in behind what else hangs at his belt, but as good as all of it is no more than `most` metres in his clothes. */
function snug(deep: number[], most: number, name: string) {
  const nearly = deep.sort((a, b) => b - a)[Math.floor(deep.length * 0.02)]!
  assert.ok(nearly < most, `${name}: one place in fifty on a strap is ${(nearly * 1000).toFixed(1)} mm in`)
}
const count = (model: Object3D, name: string) => { let n = 0; model.traverse((node) => { n += +(node.name === name) }); return n }

test('a scabbard, an axe and a seax lie against whatever he wears, however broad he is', async () => {
  const { model, wear, bone } = await dressed(), held = gear(model, rig, itemModel, true)
  const looks: Partial<Appearance>[] = [{}, { tunic: 'Mail', build: 'Stout' }, { tunic: 'Jerkin', build: 'Lean', cloak: 'None' }, { tunic: 'Winter', trousers: 'Feast', cloak: 'Voyager' }, { tunic: 'Feast', build: 'Broad' }]
  for (const look of looks) {
    await wear(look)
    const body = outside(model, bone('Hips'), hipsAndThighs)
    for (const [weapon, family] of [['sword', 'sword'], ['hand-axe', 'axe'], ['seax', 'seax']] as const) {
      held.sync(armed(weapon))
      const all = `${weapon} on ${JSON.stringify(look)}`, sheath = family === 'seax' ? held.node('mainHand')!.userData.sheath as Object3D : model.getObjectByName('carry:' + family)!
      // The way it is away from him, wherever he has clothes on.
      const out = new Vector3(...holsters[rig]![family]!.out!), gaps = corners(sheath, bone('Hips')).flatMap((p) => {
        const far = p.dot(out), cloth = body.reach(p.addScaledVector(out, -far), out)
        // The shoulder cloth of a feast tunic hangs down on his left, over the end of a seax.
        return cloth === undefined || (look.tunic === 'Feast' && family === 'seax' && p.x > 0) ? [] : [far - cloth]
      })
      assert.ok(gaps.length > 20, all)
      gaps.sort((a, b) => a - b)
      const [least, nearly] = [gaps[0]!, gaps[Math.floor(gaps.length * 0.01)]!].map((far) => +(far * 1000).toFixed(1)) as [number, number]
      // A stud may be in a fold, and a wide tunic hangs out over the belt, where a seax is.
      assert.ok(least > -15 && nearly > (family === 'seax' ? -14 : -4) && least < 20, `${all} is ${least} mm out from his clothes, and but for one place in a hundred ${nearly}`)
      if (family === 'seax') continue
      // It hangs from his belt in straps, which are on his clothes too.
      const straps = model.getObjectByName('gear:straps') as SkinnedMesh
      assert.equal(count(model, 'gear:straps'), 1, all)
      snug(strapped(straps, body).map((p) => {
        const far = Math.hypot(p.x, p.z), cloth = body.reach(new Vector3(0, p.y, 0), new Vector3(p.x, 0, p.z).normalize())
        return cloth === undefined ? 0 : cloth - far
      }), 0.011, all)
    }
  }
  held.sync(new Equipment(registry))
  assert.equal(count(model, 'gear:straps'), 0)
})

test('his quiver lies on his back in a strap, over any cloak, and leaves nothing behind', async () => {
  const { model, wear, bone } = await dressed(), held = gear(model, rig, itemModel, true), back = new Vector3(0, 0, -1)
  const looks: Partial<Appearance>[] = [{}, { cloak: 'None' }, { tunic: 'Mail', cloak: 'Voyager', build: 'Stout' }, { tunic: 'Hunter', cloak: 'Herald', build: 'Lean' }, { tunic: 'Winter', cloak: 'Scout', hairstyle: 'Tied' }]
  held.sync(Equipment.from(registry, quiverFull))
  for (const look of looks) {
    await wear(look)
    held.refit()
    model.updateMatrixWorld(true)
    const name = JSON.stringify(look), spine = bone('Spine2'), body = outside(model, spine, trunk), quiver = held.node('quiver')!
    assert.equal(quiver.parent, spine)
    const gaps = corners(quiver, spine).flatMap((p) => { const cloth = body.reach(new Vector3(p.x, p.y, 0), back); return cloth === undefined ? [] : [{ along: quiver.worldToLocal(spine.localToWorld(p.clone().divideScalar(0.01))).y, far: -p.z - cloth }] })
    const least = gaps.reduce((a, { far }) => Math.min(a, far), 1)
    assert.ok(least > -0.012 && least < 0.02, `${name}: ${(least * 1000).toFixed(1)} mm`)
    // Not on one point: it rests high and low.
    for (const [from, to] of [[0, 0.25], [0.25, 0.55]] as const) assert.ok(gaps.some(({ along, far }) => along >= from && along < to && far < 0.035), `${name}: free of him from ${from} to ${to}`)
    assert.equal(count(model, 'gear:baldric'), 1, name)
    // Seen from the middle of him, the strap is outside his clothes all round.
    const { shoulder, side } = sockets[rig]!.quiver!, from = new Vector3((shoulder[0] + side[0]) / 2, (shoulder[1] + side[1]) / 2, -0.02)
    snug(strapped(model.getObjectByName('gear:baldric') as SkinnedMesh, body).map((p) => {
      const way = p.clone().sub(from), far = way.length(), cloth = body.reach(from, way.normalize())
      return cloth === undefined ? 0 : cloth - far
    }), 0.005, name)
  }
  const cloak = () => (model.getObjectByName('traveller:cloak') as SkinnedMesh).geometry.getAttribute('position').array.slice()
  await wear({ cloak: 'Voyager' })
  held.refit()
  moveCloth(model, 0.1, still, 0, 0)
  const under = cloak()
  held.sync(new Equipment(registry))
  assert.equal(count(model, 'gear:baldric'), 0)
  assert.equal(count(model, 'gear:northbound:arrow'), 0)
  moveCloth(model, 0.1, still, 0, 0)
  const free = cloak()
  // It was held in to him, and hangs free again.
  let most = 0
  for (let i = 2; i < free.length; i += 3) most = Math.max(most, under[i]! - free[i]!)
  assert.ok(most > 0.03, `${most}`)
})

test('it leans until it lies on what is under it in two places', () => {
  const carried = sockets[rig]!.quiver!
  // His back slants, and there is a fold in his cloak.
  const slant = { reach: ({ y }: Vector3) => 0.1 + 0.2 * y + (Math.abs(y) < 0.02 ? 0.01 : 0) } as unknown as Outside
  const at = lay({ ...carried, rotation: [0, 0, 0], touches: [[0, 0.03, 0.02], [0.2, 0.03, 0.02], [0.4, 0.03, 0.02]] }, slant)
  const lean = Math.tan((at.rotation[0] * Math.PI) / 180), gaps = [0, 0.2, 0.4].map((along) => -at.position[2] - lean * along - (0.12 + 0.2 * (carried.position[1] + along)))
  assert.ok(gaps.every((gap) => gap > -1e-3))
  assert.ok(gaps.filter((gap) => gap < 2e-3).length >= 2, gaps.join())
  // Where he has nothing there it goes where it is drawn.
  const { position, rotation } = lay(carried, { reach: () => undefined } as unknown as Outside)
  assert.deepEqual([position, rotation], [carried.position, carried.rotation])
})

test('a strap goes straight over a hollow, and round what bulges', () => {
  const angle = (i: number) => (i / 20) * Math.PI, round = Array.from({ length: 21 }, () => 0.2)
  taut(round, angle).forEach((far) => assert.ok(Math.abs(far - 0.2) < 1e-9))
  const hollow = round.map((r, i) => (i > 7 && i < 13 ? r - 0.05 : r)), tight = taut(hollow, angle)
  tight.forEach((far, i) => assert.ok(far >= hollow[i]! - 1e-9 && far <= 0.2 + 1e-9))
  assert.ok(tight[10]! > 0.175)
  const bulge = round.map((r, i) => (i === 10 ? 0.26 : r))
  assert.ok(taut(bulge, angle)[9]! > 0.21)
  // Where there is nothing it is drawn from one side to the other.
  assert.ok(taut(round.map((r, i) => (i > 7 && i < 13 ? undefined : r)), angle)[10]! > 0.175)
})

test('a cloak is held in where the strap is, and nowhere pushed out', () => {
  const at = Array.from({ length: 11 * 11 }, (_, i) => [((i % 11) - 5) * 0.06, 1.4 - Math.floor(i / 11) * 0.08, -0.25]).flat()
  const free = new BufferAttribute(new Float32Array(at), 3), { shape, fast } = gathered(free, [{ x: 0, y: 1.16, to: new Vector3(0, 1.16, -0.16) }])
  const middle = 3 * 11 + 5
  assert.ok(Math.abs(shape[middle * 3 + 2]! + 0.16) < 1e-6)
  assert.equal(fast[middle], 1)
  for (let i = 0; i < free.count; i++) {
    assert.ok(shape[i * 3 + 2]! >= free.getZ(i) - 1e-6)
    if (Math.abs(free.getX(i)) > 0.125) assert.deepEqual([...shape.slice(i * 3, i * 3 + 3)], [...at.slice(i * 3, i * 3 + 3)].map(Math.fround))
  }
})

test('a cloak falls over a scabbard and comes down beside it', () => {
  const line = [new Vector3(-0.2, 1, -0.05), new Vector3(-0.2, 0.4, -0.35)], on = over(line, -0.2, 0.6, -0.15)
  assert.ok(on < -0.25 - 0.02)
  assert.ok(over(line, -0.12, 0.6, -0.15) > on)
  assert.equal(over(line, 0.1, 0.6, -0.15), -0.15)
  // Nor is it drawn in where it hangs further out than that.
  assert.equal(over(line, -0.2, 0.9, -0.3), -0.3)
})

test('the quiver shows as many arrows as he has, and an arrow is as long as it flies', () => {
  const quiver = itemModel(registry.get('northbound:arrow'))!, parts = () => quiver.children.filter((node): node is InstancedMesh => (node as InstancedMesh).isInstancedMesh)
  for (const [has, shows] of [[7, 7], [0, 0], [400, 40]] as const) {
    fillQuiver(quiver, has)
    assert.deepEqual(parts().map((part) => part.count), [shows, shows])
  }
  // Their nocks stand out of the mouth, within its width.
  const place = new Matrix4(), nock = new Vector3()
  for (let i = 0; i < 40; i++) {
    parts()[0]!.getMatrixAt(i, place)
    nock.setFromMatrixPosition(place)
    assert.ok(nock.y > 0.68 && nock.y < 0.8 && Math.abs(nock.x) < 0.1 && Math.abs(nock.z) < 0.06, nock.toArray().join())
  }
  let low = 1, high = 0
  arrow().traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh) return
    mesh.updateMatrix()
    const box = mesh.geometry.clone().applyMatrix4(mesh.matrix)
    box.computeBoundingBox()
    low = Math.min(low, box.boundingBox!.min.y)
    high = Math.max(high, box.boundingBox!.max.y)
  })
  assert.ok(Math.abs(low) < 0.001 && Math.abs(high - 0.7) < 0.001, `${low} ${high}`)
})
