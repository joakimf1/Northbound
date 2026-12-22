// Every stroke of the player and of every opponent, looked at frame by frame
// for what a person could not do: a broken wrist, a forearm turned round,
// crossed or hopping feet, a joint that jumps, a weapon or a shield that goes
// through its owner. See tests/natural.ts for the measures.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Vector3, type SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { brigands, type Brigand } from '../src/character/brigands.ts'
import { forms, weapons, type FormId } from '../src/character/forms.ts'
import { foeAttacks } from '../src/combat/foe-attacks.ts'
import { fighter, melee, traveller } from './fighter.ts'
import { boardOf, flaps, frostfangHands, watch, type Held } from './natural.ts'
import { load, opponent } from './opponent.ts'

const arms = melee.filter((name) => !['broad-axe', 'javelin', 'ravenbite'].includes(name))
for (const name of arms) for (const shield of [false, true]) {
  if (shield && ['dane-axe', 'hunting-spear'].includes(name)) continue
  test(`the ${name}${shield ? ' and a shield' : ''}: every stroke is one a body can do`, async (t) => {
    t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
    const f = await fighter(name, shield)
    const { light, heavy, way, counter } = weapons[f.style ?? 'seax']
    const board = () => f.actor.bones.leftHand.children.find((node) => node.name === 'gear:northbound:round-shield')!
    const held = (): Held => ({ haft: [f.prop.localToWorld(f.base.clone().set(0, f.rear, 0)), f.tip.clone()], shield: shield ? boardOf(board()) : undefined })
    const eye = watch(f.actor.root, f.actor.model)
    const wrong: string[] = []
    const all = [...new Set<FormId>([...light, ...heavy, ...Object.values(way), counter])]
    for (const id of all) for (const distance of [1, 1.9]) {
      f.reset()
      for (let i = 0; i < 50; i++) f.step()
      eye.see(held(), 'rest', { jumps: false })
      f.strike.press(f.blade, 'light', 1, f.style)
      f.strike.update(0, f.blade)
      f.strike.id = id
      f.strike.form = forms[id]
      f.strike.time = 0
      while (f.strike.playing) {
        f.step(1 / 60, distance)
        eye.see(held(), f.strike.time.toFixed(2))
      }
      wrong.push(...eye.faults().map((fault) => `${id} from ${distance} m: ${fault}`))
    }
    // One stroke into the next, and the heavy ones after them.
    for (const kinds of [[...light, 'light'].map(() => 'light' as const), ['light', 'heavy', 'light'] as const, ['heavy', 'light'] as const]) {
      f.reset()
      for (let i = 0; i < 50; i++) f.step()
      eye.see(held(), 'rest', { jumps: false })
      f.strike.count = 0
      f.strike.press(f.blade, kinds[0], 1, f.style)
      for (let i = 0; i < 700 && (f.strike.playing || i < 2); i++) {
        if (f.strike.cutting && !f.strike.queued && f.strike.count < kinds.length) f.strike.press(f.blade, kinds[f.strike.count], 1, f.style)
        f.step(1 / 60, 1.4)
        eye.see(held(), `${f.strike.id} ${f.strike.time.toFixed(2)}`)
      }
      wrong.push(...eye.faults().map((fault) => `string of ${kinds.length} ${kinds[0]}: ${fault}`))
    }
    assert.deepEqual(wrong, [])
  })
}

// Between the fights: what he carries as he stands, walks, runs and guards.
for (const name of melee) for (const shield of [false, true]) {
  if (shield && ['dane-axe', 'hunting-spear'].includes(name)) continue
  test(`the ${name}${shield ? ' and a shield' : ''}: carried as a body can`, async (t) => {
    t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
    const f = await fighter(name, shield)
    const eye = watch(f.actor.root, f.actor.model), end = (y: number) => f.prop.localToWorld(new Vector3(0, y, 0))
    const wrong: string[] = []
    for (const stowed of [true, false]) for (const [gait, speed, guard] of [['standing', 0, 0], ['walking', 1.5, 0], ['running', 4.2, 0], ['on guard', 0, 1]] as const) {
      if (stowed && guard) continue
      f.reset()
      if (stowed) f.blade.reset()
      else f.blade.ready(true)
      f.held.stow('mainHand', stowed)
      Object.assign(f.pose, { speed, forward: speed })
      for (let i = 0; i < 50; i++) f.step(1 / 60, undefined, [], guard)
      for (let i = 0; i < 100; i++) {
        f.step(1 / 60, undefined, [], guard)
        const long = [end(f.rear), end(f.front)] as const
        const board = f.actor.bones.leftHand.children.find((node) => node.name === 'gear:northbound:round-shield')
        eye.see({ [stowed ? 'hung' : 'haft']: long, shield: board && boardOf(board) }, String(i), { jumps: i > 0 })
      }
      wrong.push(...eye.faults().map((fault) => `${stowed ? 'sheathed' : 'in hand'}, ${gait}: ${fault}`))
    }
    assert.deepEqual(wrong, [])
  })
}

for (const id of [...(Object.keys(brigands) as Brigand[]), undefined]) {
  test(`${id ?? 'Brand'}: every attack is one a body can do`, async () => {
    const who = await opponent(id)
    // Brand's shield is strapped to his arm.
    const eye = watch(who.root, who.scene, id ? undefined : frostfangHands, id ? {} : { elbow: [-0.02, Infinity], forearm: [-Infinity, Infinity] })
    const wrong: string[] = []
    let count = 0
    const attacks = ['chop', 'cut', 'reap', 'combo'] as const
    for (const attack of attacks) for (const ahead of [false, true]) {
      const { hits, length } = foeAttacks[attack]
      count++
      who.root.position.set(0, 0, 0)
      for (let i = 0; i < 60; i++) who.step()
      eye.see(who.held(), 'rest', { jumps: false })
      for (let t = 0; t < length; t += 1 / 60) {
        if (ahead && who.root.position.z > -0.6 && hits.some(([from]) => t >= from - 0.21 && t <= from + 0.14)) who.root.position.z -= 1 / 60
        who.step(attack, t, count)
        eye.see(who.held(), t.toFixed(2))
      }
      // And back in his guard.
      for (let i = 0; i < 30; i++) {
        who.step()
        eye.see(who.held(), `${(i / 60).toFixed(2)} after`)
      }
      wrong.push(...eye.faults().map((fault) => `${attack}${ahead ? ' stepping in' : ''}: ${fault}`))
    }
    assert.deepEqual(wrong, [])
  })
}

// A reduced mesh can have triangles from the shoulder to the wrist, which cut
// through the arm when it bends; tools/split-long-triangles.mjs mends them.
test('no opponent has skin that tears open when he strikes', async () => {
  for (const id of [...(Object.keys(brigands) as Brigand[]), undefined]) {
    const who = await opponent(id)
    const skins: SkinnedMesh[] = []
    who.scene.traverse((node) => { if ((node as SkinnedMesh).isSkinnedMesh) skins.push(node as SkinnedMesh) })
    for (const attack of ['chop', 'cut', 'reap'] as const) {
      for (let i = 0; i < 30; i++) who.step()
      let torn = 0
      for (let i = 0; i < 90; i++) {
        who.step(attack, i / 60)
        if (i % 15 === 0) torn = Math.max(torn, skins.reduce((sum, skin) => sum + flaps(skin, 0.18, 0.25), 0))
      }
      assert.equal(torn, 0, `${id ?? 'Brand'} ${attack}: ${torn} long edges`)
    }
  }
})
