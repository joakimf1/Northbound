import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Node, page } from './page-stand-in.ts'
import { createLand } from '../src/world/cove.ts'
import { iron, sites, vik } from '../src/world/hrafnfjord.ts'
import { henKind, sheepKind } from '../src/world/herd.ts'
import { perches } from '../src/world/ravens.ts'
import { regionHeight } from '../src/world/region.ts'
import { bautaStone } from '../src/world/routes.ts'

// The behaviour itself is tested in animals.test.ts; this is what is drawn
// and heard of it.
const { farmAnimals } = await import('../src/world/animals.ts')
const land = createLand()
const noon = 12 * 3600, midnight = 24 * 3600
const ear = { x: 0, y: 2, z: 0, yaw: 0 }

function setting(hour = noon) {
  const scene = new T.Scene(), animals = farmAnimals(scene, land.height)
  const drawn = animals.group.children as [T.Group, T.Group, ...T.Object3D[]]
  let clock = hour
  const go = (at: { x: number; z: number }, seconds = 1, omen = false) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      clock += 1 / 30
      animals.update(1 / 30, clock, { ...at, y: 2, speed: 0 }, { ...ear, ...at }, omen)
    }
  }
  /** Where the instances of a batch are: 0 is a bird's body in both. */
  const batch = (root: T.Group, part = 0) => {
    const mesh = root.children[part] as T.InstancedMesh, m = new T.Matrix4()
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, m)
      assert.ok(m.elements.every(Number.isFinite))
      return new T.Vector3().setFromMatrixPosition(m)
    })
  }
  return {
    scene, animals, go,
    skip: (to: number) => void (clock = to),
    sheep: () => drawn.slice(2).filter((o) => o.visible).map((o) => o.position),
    hens: () => [...batch(drawn[0]), ...batch(drawn[0], 3)],
    ravens: () => batch(drawn[1]),
  }
}
const within = (area: readonly (readonly [number, number])[], p: T.Vector3, room = 0.5) =>
  p.x > Math.min(...area.map((a) => a[0])) - room && p.x < Math.max(...area.map((a) => a[0])) + room &&
  p.z > Math.min(...area.map((a) => a[1])) - room && p.z < Math.max(...area.map((a) => a[1])) + room

const holding = { x: -5, z: 60 }
const fold = sites.find((s) => s.id === 'sheep')!

test('each yard has its own flock, on its own ground, and only when one is near', () => {
  const { go, sheep, hens } = setting()
  for (const [at, ewes, birds] of [[holding, 7, 7], [vik, 0, 5], [iron, 5, 0], [fold, 4, 0], [{ x: 350, z: 600 }, 0, 0], [holding, 7, 7]] as const) {
    go(at)
    assert.deepEqual([sheep().length, hens().length], [ewes, birds], `at ${at.x}, ${at.z}`)
    for (const p of [...sheep(), ...hens()]) {
      const ground = at === holding ? land.height(p.x, p.z) : regionHeight(p.x, p.z)
      assert.ok(Math.hypot(p.x - at.x, p.z - at.z) < 40, `${p.x}, ${p.z} is far from ${at.x}, ${at.z}`)
      assert.ok(p.y - ground > -0.01 && p.y - ground < 0.4, `${(p.y - ground).toFixed(2)} m over the ground`)
    }
  }
  assert.ok(sheep().every((p) => within(sheepKind.area, p)) && hens().every((p) => within(henKind.area, p)))
})

test('the hens go in at night and are out again in the morning, however time passes', () => {
  const { animals, go, skip, sheep, hens } = setting()
  go(holding)
  assert.equal(hens().length, 7)
  // Slept: the clock leaps.
  skip(midnight)
  go(holding, 0.1)
  assert.deepEqual([hens().length, sheep().length], [0, 7])
  skip(midnight + 10 * 3600)
  go(holding, 0.1)
  assert.equal(hens().length, 7)
  // Loaded a game: main.ts says so.
  animals.seek(midnight)
  skip(midnight)
  go(holding, 0.1)
  assert.equal(hens().length, 0)
})

test('ravens sit on the ground until there is a roof under them, then on its ridge', () => {
  const { scene, go, ravens } = setting()
  const far = { x: 0, z: -60 }
  const on = (height: (x: number, z: number) => number) =>
    ravens().filter((r) => perches.some((p) => Math.hypot(p.x - r.x, p.z - r.z) < 0.01 && Math.abs(r.y - height(p.x, p.z)) < 0.3)).length
  go(far)
  assert.equal(on(land.height), 3)
  // The buildings arrive late, as their models load. The stone has no roof.
  for (const p of perches) {
    if (p.id === 'memorial-stone') continue
    const roof = new T.Mesh(new T.BoxGeometry(3, 0.2, 3), new T.MeshBasicMaterial())
    roof.position.set(p.x, land.height(p.x, p.z) + 5, p.z)
    scene.add(roof)
  }
  scene.updateMatrixWorld(true)
  go(far, 2.5)
  const raised = on((x, z) => land.height(x, z) + 5.1), low = on(land.height)
  assert.equal(raised + low, 3)
  assert.ok(raised >= 2, `${raised} on a roof`)
})

test('two ravens circle the memorial stone at an omen, for a while', () => {
  const { go, ravens } = setting()
  const by = { x: bautaStone.x + 12, z: bautaStone.z + 5 }
  const circling = () => ravens().filter((r) => Math.abs(Math.hypot(r.x - bautaStone.x, r.z - bautaStone.z) - 4) < 0.1)
  go(by, 0.5)
  assert.equal(circling().length, 0)
  go(by, 0.5, true)
  const [a, b] = circling()
  assert.ok(a && b && circling().length === 2)
  assert.ok(a.distanceTo(b) > 7, 'on either side of the stone')
  // They climb away when it is over, and nobody away from the stone sees them.
  go(by, 2)
  assert.ok(circling()[0]!.y > a.y)
  go(by, 3)
  assert.equal(circling().length, 0)
  go(holding, 0.5, true)
  assert.equal(circling().length, 0)
})

test('animals are heard from the side they are on, fainter the farther off', () => {
  const played: { pan: number; gain: number }[] = []
  const wire = { connect: <A>(to: A) => to }
  class Speaker {
    state = 'running'
    sampleRate = 8000
    destination = wire
    createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
    createBufferSource = () => ({ ...wire, buffer: undefined, playbackRate: { value: 1 }, start() {} })
    createGain = () => {
      played.push({ pan: 0, gain: 0 })
      const of = played.at(-1)!
      return { ...wire, gain: { set value(v: number) { of.gain = v } } }
    }
    createStereoPanner = () => {
      const of = played.at(-1)!
      return { ...wire, pan: { set value(v: number) { of.pan = v } } }
    }
  }
  Object.assign(window, { AudioContext: Speaker })
  Object.assign(globalThis, { AudioContext: Speaker })
  const sound = Object.assign(new Node('input'), { checked: true })
  page.has.set('#sound', sound)
  const { animals } = setting()
  const heard = (x: number, z: number, yaw = 0, size = 1) => {
    played.length = 0
    animals.splash(x, z, size, { x: 0, y: 0, z: 0, yaw })
    return played[0]
  }
  // No sound before the first key or tap: the browser would not allow it.
  assert.equal(heard(5, 0), undefined)
  page.send('pointerdown')
  // Looking along -z: +x is to the right.
  assert.ok(heard(5, 0)!.pan > 0.7)
  assert.ok(heard(-5, 0)!.pan < -0.7)
  assert.ok(Math.abs(heard(0, -5)!.pan) < 1e-9)
  // Turned to look along -x: -z is to the right.
  assert.ok(heard(0, -5, Math.PI / 2)!.pan > 0.7)
  assert.ok(heard(0, 0)!.gain > heard(6, 0)!.gain && heard(6, 0)!.gain > heard(20, 0)!.gain)
  assert.ok(heard(6, 0, 0, 0.3)!.gain < heard(6, 0)!.gain)
  assert.equal(heard(200, 0), undefined)
  sound.checked = false
  assert.equal(heard(5, 0), undefined)
})
