import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { AnimationMixer, Group, SkinnedMesh, Vector3, type BufferAttribute, type BufferGeometry } from 'three'
import { fists, type Side } from '../src/character/fist.ts'
import { figures } from '../src/character/figures.ts'
import { groundWork, groundWorkTimes } from '../src/character/ground-work.ts'
import { outfits, wardrobe, type Figure } from '../src/character/outfits.ts'
import { palmOf, stances } from '../src/character/stances.ts'
import { visitors } from '../src/world/fair-folk.ts'
import { locals } from '../src/world/outpost-roster.ts'
import { anvil, hammerHead, malletHead, shaft, worn } from '../src/world/workpieces.ts'
import { bodyOf } from './support/bodies.ts'

test('everyone at the outposts and the market has a body, clothes and the clips for their day', async () => {
  const wearing = new Set<string>(), people = [...locals, ...visitors]
  for (const { resident, person, bench } of people) {
    const [id, outfit] = person.split('/') as [Figure, string]
    assert.ok(outfit in outfits[id], person)
    assert.ok(id in wardrobe && figures[id].file === resident.file, person)
    wearing.add(person)
    const clips = new Set((await bodyOf(resident.file)).animations.map((c) => c.name))
    for (const step of resident.stops.flatMap((s) => s.routine ?? []))
      if (step.clip === 'Hammer') assert.ok(bench, resident.name + ' has nothing to hammer at')
      else assert.ok(clips.has(step.clip === 'Talk' ? 'Talk_Argue' : step.clip), `${resident.name} ${step.clip}`)
  }
  assert.equal(wearing.size, people.length, 'no two are dressed alike')
})

test('nobody is torn: neighbouring points of a body follow neighbouring bones', async () => {
  const limb = (bone: string) => /(Left|Right)(ForeArm|Hand)/.test(bone) ? bone.slice(8) : /(UpLeg|Leg|Foot|Toe|Hips)/.test(bone) ? 'below' : ''
  for (const { file } of Object.values(figures)) {
    const { scene, animations } = await bodyOf(file)
    scene.updateMatrixWorld(true)
    const skin = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
    const { position, skinIndex, skinWeight } = skin.geometry.attributes as Record<string, BufferAttribute>
    const main = Array.from({ length: position!.count }, (_, i) => {
      const k = [0, 1, 2, 3].find((c) => skinWeight!.getComponent(i, c) > 0.7)
      return k === undefined ? '' : limb(skin.skeleton.bones[skinIndex!.getComponent(i, k)]!.name)
    })
    const place = () => main.map((_, i) => skin.getVertexPosition(i, new Vector3()).applyMatrix4(skin.matrixWorld))
    const rest = place(), mixer = new AnimationMixer(scene)
    mixer.clipAction(animations.find((a) => a.name === 'Walking')!).play()
    mixer.setTime(0.3)
    scene.updateMatrixWorld(true)
    const step = place(), index = skin.geometry.index!
    for (let i = 0; i < index.count; i++) {
      const a = index.getX(i), b = index.getX(i % 3 === 2 ? i - 2 : i + 1)
      assert.ok(!main[a] || !main[b] || (main[a] === 'below') === (main[b] === 'below'), `${file}: a hand hangs in the skirt at ${rest[a]!.toArray().map((v) => v.toFixed(2))}`)
      const long = step[a]!.distanceTo(step[b]!)
      assert.ok(long < 0.09 || long < 3 * rest[a]!.distanceTo(rest[b]!), `${file}: torn at ${rest[a]!.toArray().map((v) => v.toFixed(2))}`)
    }
  }
})

const kneelers = [...new Set(locals.filter((l) => l.resident.stops.some((s) => s.routine?.some((r) => r.clip === 'Kneel'))).map((l) => l.resident.file))]
for (const file of kneelers)
  test(file + ' goes down on one knee, works there and stands up again', async () => {
    const { scene, animations } = await bodyOf(file)
    const root = new Group()
    scene.rotation.y = Math.PI
    root.add(scene)
    root.updateMatrixWorld(true)
    const at = (n: string) => root.getObjectByName('mixamorig' + n)!.getWorldPosition(new Vector3())
    const clip = groundWork(scene, animations.find((a) => a.name === 'Kneel')!, stances(scene)!.get('ease')!)!
    assert.ok(clip.validate())
    const mixer = new AnimationMixer(scene)
    mixer.clipAction(clip).play()
    const pose = (t: number) => {
      mixer.setTime(t)
      root.updateMatrixWorld(true)
      return { head: at('Head'), foot: at('LeftFoot'), knee: at('RightLeg'), toes: [at('LeftToeBase'), at('RightToeBase')], hands: [at('LeftHand'), at('RightHand')] }
    }
    const { down, work } = groundWorkTimes
    const start = pose(0), end = pose(clip.duration - 1e-4), low = pose(down + 0.1)
    assert.ok(start.head.distanceTo(end.head) < 0.02, 'it loops')
    assert.ok(low.head.y < start.head.y - 0.35)
    let last = start.head, reach = 0
    for (let t = 0; t < clip.duration; t += 0.05) {
      const now = pose(t)
      assert.ok(now.head.distanceTo(last) < 0.09, `jerks at ${t.toFixed(2)}`)
      last = now.head
      for (const toe of now.toes) assert.ok(toe.y > -0.02, `toes in the ground at ${t.toFixed(2)}`)
      if (t < down || t > down + work) continue
      assert.ok(now.foot.distanceTo(low.foot) < 0.02, 'the foot under them stays')
      assert.ok(now.knee.y > 0 && now.knee.y < 0.16, `knee at ${now.knee.y}`)
      reach = Math.max(reach, now.hands[0]!.distanceTo(low.hands[0]!), now.hands[1]!.distanceTo(low.hands[1]!))
    }
    assert.ok(reach > 0.1, 'the hands work')
  })

for (const file of ['npc-smith.glb', 'npc-shipwright.glb', 'npc-fisherman.glb', 'npc-settler-smith.glb', 'npc-settler-woodsman.glb'])
  test(file + ' closes the hand round a shaft', async () => {
    const { scene } = await bodyOf(file)
    const root = new Group()
    root.add(scene)
    root.updateMatrixWorld(true)
    const skin = root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
    // Where the thumbs are, found another way: at rest the palms face the thighs.
    const thumbs = { Right: 1, Left: -1 }, toThumb = (side: Side) =>
      new Vector3(thumbs[side], 0, 0).applyQuaternion(palmOf(skin, root.getObjectByName(`mixamorig${side}Hand`)!, thumbs[side], new Vector3(-1, 0, 0)))
    const radius = 0.016, { holds, closed } = fists(root, { Right: radius, Left: radius })
    const mesh = root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh, open = mesh.geometry
    closed(true)
    assert.notEqual(mesh.geometry, open)
    const point = new Vector3()
    for (const side of ['Right', 'Left'] as Side[]) {
      const { centre, along, ahead } = holds[side]!, bone = mesh.skeleton.bones.findIndex((b) => b.name === `mixamorig${side}Hand`)
      assert.ok(Math.abs(along.dot(ahead)) < 1e-6 && Math.abs(along.length() - 1) < 1e-6)
      assert.ok(along.dot(toThumb(side)) > 0.7, `${side}: the shaft comes out by the thumb, ${along.dot(toThumb(side)).toFixed(2)}`)
      const size = mesh.skeleton.bones[bone]!.getWorldScale(new Vector3()).x, across = along.clone().cross(ahead)
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes, round = new Set<number>()
      let inside = 0, near = 0
      for (let i = 0; i < position!.count; i++) {
        if (skinIndex!.getX(i) !== bone || skinWeight!.getX(i) < 0.9) continue
        point.fromBufferAttribute(position!, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[bone]!).multiplyScalar(size).sub(centre)
        assert.ok(point.length() < 0.22, 'nothing is flung out')
        if (Math.abs(point.dot(along)) > 0.035) continue
        const [x, y] = [point.dot(ahead), point.dot(across)], far = Math.hypot(x, y)
        if (far > radius + 0.03) continue
        near++
        if (far < radius * 0.6) inside++
        round.add(Math.floor(((Math.atan2(y, x) / Math.PI + 1) * 4) % 8))
      }
      assert.ok(round.size >= 7, `${side}: flesh on ${round.size} of 8 sides`)
      // What sinks into the wood is hidden by it; most of the hand must not.
      assert.ok(inside < near * 0.15, `${side}: ${inside} of ${near} points in the shaft`)
    }
    closed(false)
    assert.equal(mesh.geometry, open)
  })

test('tools and anvil are closed, smooth and turned outward', () => {
  const volume = (g: BufferGeometry) => {
    const p = g.attributes.position!, index = g.index?.array ?? Array.from({ length: p.count }, (_, i) => i)
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
    let sum = 0
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(p, index[i]!), b.fromBufferAttribute(p, index[i + 1]!), c.fromBufferAttribute(p, index[i + 2]!)
      sum += a.dot(b.cross(c)) / 6
    }
    return sum
  }
  const [body, waist] = anvil()
  for (const [name, g, least, most] of [['anvil', body, 0.008, 0.014], ['waist', waist, 0.01, 0.02], ['hammer', hammerHead(), 0.0002, 0.0004],
    ['mallet', malletHead(), 0.001, 0.002], ['shaft', shaft(0.4), 0.0002, 0.0006], ['board', worn(1, 0.2, 0.05), 0.0095, 0.0101]] as const) {
    const v = volume(g)
    assert.ok(v > least && v < most, `${name} ${v}`)
    assert.ok((g.attributes.normal!.array as Float32Array).every(Number.isFinite), name)
  }
})
