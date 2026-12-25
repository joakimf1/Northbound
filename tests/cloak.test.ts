// The traveller's cloaks: one cloth from his shoulders to the hem, which falls
// over whatever he has on and stays outside it as he moves.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { AnimationMixer, BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Vector3, type AnimationClip, type Object3D, type SkinnedMesh } from 'three'
import type { Appearance } from '../src/character/appearance.ts'
import { build, girth } from '../src/character/builds.ts'
import { falling } from '../src/character/cloak-fall.ts'
import { beside, passes } from '../src/character/cloak-held.ts'
import { cuts } from '../src/character/cloaks.ts'
import { moveCloth, slope } from '../src/character/cloth-motion.ts'
import { feeler } from '../src/character/under-cloak.ts'
import { follow } from '../src/character/yoke.ts'
import { dressed } from './dressed.ts'
import { rigAsset } from './fighter.ts'

const still = { yaw: 0, side: 0, forward: 0, vy: 0, turn: 0 }
const styles = ['Leather', 'Scout', 'Voyager', 'Herald'] as const
const cols = 72, rows = 52, stride = cols + 1
const cloakOf = (model: Object3D) => model.getObjectByName('traveller:cloak') as SkinnedMesh
/** All he has on but the cloak itself. */
const clothes = (model: Object3D) => { const all: SkinnedMesh[] = []; model.traverse((node) => { if (/^(char1|worn:(top|skin|legs|thighs))$/.test(node.name)) all.push(node as SkinnedMesh) }); return all }
/** Every third corner of what shows of `mesh`, and whether his arms carry it. */
const corners = (mesh: SkinnedMesh) => [...new Set(mesh.geometry.index!.array)].filter((_, n) => n % 3 === 0).map((corner) => {
  const { skinIndex, skinWeight } = mesh.geometry.attributes
  return { corner, arm: [0, 1, 2, 3].some((k) => skinWeight!.getComponent(corner, k) > 0.2 && /Arm|Hand/.test(mesh.skeleton.bones[skinIndex!.getComponent(corner, k)]!.name)) }
})
/** How many metres what he has on is out through the back of `sheet`, as he is now: for every place that has that behind it. */
function through(model: Object3D, sheet: SkinnedMesh, arms: boolean) {
  const size = 0.03, cells = new Map<string, number[]>(), index = sheet.geometry.index!, cell = (v: number) => Math.floor(v / size), out: number[] = []
  const place = (mesh: SkinnedMesh, i: number) => mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld), at = Array.from({ length: sheet.geometry.attributes.position!.count }, (_, i) => place(sheet, i))
  const triangle = (t: number) => [0, 1, 2].map((k) => at[index.getX(t + k)]!) as [Vector3, Vector3, Vector3]
  for (let t = 0; t < index.count; t += 3) {
    const [a, b, c] = triangle(t)
    for (let x = cell(Math.min(a.x, b.x, c.x)); x <= cell(Math.max(a.x, b.x, c.x)); x++) for (let y = cell(Math.min(a.y, b.y, c.y)); y <= cell(Math.max(a.y, b.y, c.y)); y++) {
      const key = x + ',' + y
      cells.set(key, [...(cells.get(key) ?? []), t])
    }
  }
  for (const mesh of clothes(model)) for (const { corner, arm } of corners(mesh)) {
    if (arm && !arms) continue
    const p = place(mesh, corner)
    let far = -Infinity
    for (const t of cells.get(cell(p.x) + ',' + cell(p.y)) ?? []) {
      const [a, b, c] = triangle(t), whole = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
      const u = ((p.x - a.x) * (c.y - a.y) - (p.y - a.y) * (c.x - a.x)) / whole, v = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / whole
      if (u >= 0 && v >= 0 && u + v <= 1) far = Math.max(far, -(a.z + u * (b.z - a.z) + v * (c.z - a.z)))
    }
    if (far > -Infinity) out.push(-p.z - far)
  }
  assert.ok(out.length > 100, 'there is something under it')
  return out.reduce((a, b) => Math.max(a, b))
}

test('a cloth goes straight from one thing it rests on to the next, and plumb from the last', () => {
  const down = [0, 1, 2, 3, 4, 5, 6], over = [0, 0.2, 1, 0.4, 1.5, 0.3, 0.1], hung = falling(over, down)
  assert.deepEqual([...hung].map((z) => +z.toFixed(3)), [0, 0.5, 1, 1.25, 1.5, 1.5, 1.5])
  // Straight down where nothing is in its way.
  assert.deepEqual([...falling([0.3, 0.1, 0.2, 0], [0, 1, 2, 3])], [0.3, 0.3, 0.3, 0.3])
})

test('every cloak has its own hem, hangs on his own bones, and goes on from what is over his shoulders', async () => {
  const { model, skin, wear } = await dressed(), hems = new Set<string>()
  for (const cloak of styles) {
    await wear({ cloak })
    const panel = cloakOf(model), { position, skinWeight, normal } = panel.geometry.attributes, shoulders = model.getObjectByName('worn:yoke') as SkinnedMesh
    assert.equal(panel.skeleton, skin.skeleton)
    for (let i = 0; i < position!.count; i++) {
      const sum = [0, 1, 2, 3].reduce((all, k) => all + skinWeight!.getComponent(i, k), 0)
      assert.ok(Math.abs(sum - 1) < 1e-5, `${cloak} ${i}: ${sum}`)
    }
    const hem = Array.from({ length: stride }, (_, i) => position!.getY(rows * stride + i))
    hem.forEach((y, i) => assert.ok(Math.abs(y - cuts[cloak]!.hem((2 * i) / cols - 1)) < 0.03, `${cloak} ${i}: ${y}`))
    hems.add(hem.map((y) => y.toFixed(2)).join())
    // No gap and no crease along the seam: it begins on that cloth, with its light.
    const over = Array.from({ length: shoulders.geometry.attributes.position!.count }, (_, i) => new Vector3().fromBufferAttribute(shoulders.geometry.attributes.position!, i))
    for (let i = 0; i <= cols; i++) {
      const at = new Vector3().fromBufferAttribute(position!, i), near = over.reduce((least, p) => Math.min(least, p.distanceTo(at)), 1)
      assert.ok(near < 0.012, `${cloak}: ${near} from his shoulders at ${i}`)
      if (i) assert.ok(new Vector3().fromBufferAttribute(normal!, i).dot(new Vector3().fromBufferAttribute(normal!, i - 1)) > 0.9)
    }
  }
  assert.equal(hems.size, styles.length)
})

test('it does not stand out like a shelf, whatever he has on', async () => {
  const { model, wear } = await dressed()
  for (const look of [{ cloak: 'Voyager' }, { tunic: 'Winter', cloak: 'Leather' }, { tunic: 'Mail', trousers: 'Feast', cloak: 'Voyager', build: 'Stout' }, { tunic: 'Feast', cloak: 'Herald', build: 'Broad' }] as Partial<Appearance>[]) {
    await wear(look)
    const at = cloakOf(model).geometry.attributes.position!, name = JSON.stringify(look)
    let steepest = 0
    for (let i = 0; i <= cols; i++) for (let j = 4; j <= rows; j++) {
      const v = j * stride + i, before = v - 4 * stride, down = at.getY(before) - at.getY(v)
      steepest = Math.max(steepest, (at.getZ(before) - at.getZ(v)) / down)
    }
    assert.ok(steepest < 0.95, `${name}: it goes out ${steepest.toFixed(2)} metres for every one down`)
  }
  assert.ok(slope(0) < 0.35 && slope(1) <= 0.9)
})

test('his clothes go in under what is over his shoulders, but the hood of a hunter lies on it', async () => {
  const { model, wear } = await dressed()
  for (const tunic of ['Travelling', 'Work', 'Jerkin', 'Hunter', 'Winter', 'Mail', 'Feast'] as const) {
    await wear({ tunic, cloak: 'Herald' })
    const out = through(model, model.getObjectByName('worn:yoke') as SkinnedMesh, true) * 1000
    if (tunic === 'Hunter') assert.ok(out > 60 && out < 150, `${out.toFixed(0)} mm`)
    // The tips of a fur collar may stand over its edge.
    else assert.ok(out < 8, `${tunic} is ${out.toFixed(0)} mm out through it`)
  }
})

test('what he has on stays under it as he walks and runs, all but his arms', async () => {
  const { model, wear } = await dressed(), { animations } = await rigAsset('meshy-traveller-male')
  for (const [look, moves, forward] of [[{ tunic: 'Work', cloak: 'Voyager' }, 'Walking', 1.6], [{ tunic: 'Mail', cloak: 'Leather' }, 'Running', 5], [{ tunic: 'Winter', trousers: 'Feast', cloak: 'Voyager' }, 'Running', 5]] as const) {
    await wear(look)
    const mixer = new AnimationMixer(model), name = `${JSON.stringify(look)} ${moves}`
    mixer.clipAction(animations.find((one: AnimationClip) => one.name === moves)!).play()
    for (let frame = 0; frame < 90; frame++) {
      mixer.update(1 / 60)
      model.updateMatrixWorld(true)
      moveCloth(model, 1 / 60, { ...still, forward }, 0, 0)
      if (frame < 30 || frame % 6) continue
      const out = through(model, cloakOf(model), false) * 1000
      assert.ok(out < 0, `${name}, frame ${frame}: ${out.toFixed(0)} mm out through it`)
    }
    mixer.stopAllAction()
  }
})

test('what a cloak falls over is felt where he has it, and where he moves it', async () => {
  const { model, wear, bone } = await dressed()
  await wear({ tunic: 'Work', cloak: 'Voyager' })
  const felt = feeler(clothes(model)), leg = [0.13, 0.55] as const
  felt.stand()
  const back = felt.depth(0, 1.1), behind = felt.depth(...leg)
  assert.ok(back > 0.06 && back < 0.2, `${back}`)
  assert.ok(felt.depth(-0.45, 1.2) < back, 'and less to the sides of him')
  felt.move(1)
  assert.ok(Math.abs(felt.depth(0, 1.1) - back) < 0.01 && Math.abs(felt.depth(...leg) - behind) < 0.01, 'the same as he stands')
  bone('LeftUpLeg').rotateX(0.7)
  model.updateMatrixWorld(true)
  felt.move(1)
  const far = felt.depth(...leg)
  assert.ok(far > behind + 0.1, `${far} with his leg back`)
  // And when that goes forward the cloth falls in again, but not at once.
  bone('LeftUpLeg').rotateX(-0.7)
  model.updateMatrixWorld(true)
  felt.move(1 / 60)
  const falls = far - felt.depth(...leg)
  assert.ok(falls > 0.01 && falls < 0.04, `${falls}`)
  felt.move(1)
  assert.ok(Math.abs(felt.depth(...leg) - behind) < 0.01)
})

test('it hangs inside a scabbard that goes back past it, and over what is across his back', () => {
  const past = [new Vector3(-0.24, 0.95, 0.1), new Vector3(-0.3, 0.4, -0.45)], across = [new Vector3(-0.1, 1, -0.2), new Vector3(0.1, 0.8, -0.22)]
  assert.ok(passes(past) && !passes(across) && !passes([]))
  const free = new Float32Array(11 * 13 * 3)
  for (let j = 0; j <= 10; j++) for (let i = 0; i <= 12; i++) free.set([(i / 6 - 1) * 0.3, 1.3 - j * 0.09, -0.2], (j * 13 + i) * 3)
  const shape = beside(free, 10, 12, past), at = (j: number, i: number) => shape[(j * 13 + i) * 3]!
  for (let j = 0; j <= 10; j++) {
    for (let i = 1; i <= 12; i++) assert.ok(at(j, i) > at(j, i - 1) - 1e-6, 'it does not fold over itself')
    // Only the side that is passed.
    assert.ok(Math.abs(at(j, 12) - 0.3) < 1e-6)
    const y = 1.3 - j * 0.09, t = (y - 0.95) / (0.4 - 0.95)
    if (t > 0.6 && t < 1) assert.ok(at(j, 0) > -0.24 - 0.06 * t, `${at(j, 0)} at ${y}`)
  }
  assert.ok(Math.abs(at(1, 0) + 0.3) < 0.01)
})

test('cloth under a yoke moves as that does, and no other', () => {
  const flat = (y: number, bone: number) => {
    const made = new BufferGeometry()
    made.setAttribute('position', new Float32BufferAttribute([-0.1, y, 0, 0.1, y, 0, 0, y, 0.1, 0, y - 0.5, 0], 3))
    made.setAttribute('skinIndex', new Uint16BufferAttribute(Array(4).fill([bone, 0, 0, 0]).flat(), 4))
    made.setAttribute('skinWeight', new Float32BufferAttribute(Array(4).fill([1, 0, 0, 0]).flat(), 4))
    made.setIndex([0, 1, 2])
    return made
  }
  const cloth = flat(1.4, 3), yoke = flat(1.41, 5)
  follow(cloth, yoke)
  const { skinIndex, skinWeight } = cloth.attributes
  for (const [corner, bone] of [[0, 5], [1, 5], [2, 5], [3, 3]] as const) {
    assert.equal(skinIndex!.getX(corner), bone)
    assert.ok(Math.abs(skinWeight!.getX(corner) - 1) < 1e-6)
  }
})

test('a broad man is wide over the shoulders, a stout one round the middle, and both keep their hands and neck', () => {
  assert.ok(girth(build.Broad, 0.15, 1.4) > 3 * girth(build.Broad, 0.1, 1))
  assert.ok(girth(build.Stout, 0.1, 1) > 1.5 * girth(build.Stout, 0.15, 1.4))
  for (const shape of Object.values(build)) for (const [x, y] of [[0.49, 0.96], [0, 1.56], [0.2, 0.3]] as const) assert.equal(girth(shape, x, y) + 0, 0)
  assert.equal(girth(build.Regular, 0.1, 1) + 0, 0)
})
