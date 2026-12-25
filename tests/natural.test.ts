// Every stroke of the player and of every opponent, looked at frame by frame
// for what a person could not do: a broken wrist, a forearm turned round,
// crossed or hopping feet, a joint that jumps, a weapon or a shield that goes
// through its owner. See tests/natural.ts for the measures.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Box3, Vector3, type Mesh, type SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { brigands, type Brigand } from '../src/character/brigands.ts'
import { forms, weapons, type FormId } from '../src/character/forms.ts'
import { foeAttacks, type FoeAttack } from '../src/combat/foe-attacks.ts'
import type { Manner } from '../src/combat/manners.ts'
import { roadBands } from '../src/npc/raiders.ts'
import { fighter, loadArms, melee, traveller } from './fighter.ts'
import { itemModel } from '../src/items/item-models.ts'
import { registry } from '../src/items/kit.ts'
import { boardOf, flaps, frostfangHands, watch, type Held } from './natural.ts'
import type { Fighting } from '../src/character/foe-body.ts'
import type { Blow } from '../src/character/reactions.ts'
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
    const all = [...new Set<FormId>([...light, ...heavy, ...Object.values(way), counter, ...(shield ? ['bash'] as const : [])])]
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
    for (const kinds of [[...light, 'light'].map(() => 'light' as const), ['light', 'heavy', 'light'] as const, ['heavy', 'light'] as const, ...(shield ? [['light', 'bash', 'light'] as const] : [])]) {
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
      wrong.push(...eye.faults().map((fault) => `${kinds.join(', ')}: ${fault}`))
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

// Struck with a weapon out: standing, twice, in the middle of a stroke, on guard and on the move.
for (const name of melee) for (const shield of [false, true]) {
  if (shield && ['dane-axe', 'hunting-spear'].includes(name)) continue
  test(`the ${name}${shield ? ' and a shield' : ''}: takes a blow as a body can`, async (t) => {
    t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
    const f = await fighter(name, shield)
    const eye = watch(f.actor.root, f.actor.model), end = (y: number) => f.prop.localToWorld(new Vector3(0, y, 0))
    const wrong: string[] = []
    const blows = [['body', 0.1], ['head', 0.1], ['body', 0.1, 0.5], ['head', 0.1, 0.4], ['body', 0.25, 0.7], ['head', 0.3]] as const
    for (const doing of ['standing', 'striking', 'on guard', 'walking', 'running'] as const) for (const [zone, ...at] of blows) {
      f.reset()
      const speed = doing === 'walking' ? 1.5 : doing === 'running' ? 4.2 : 0
      Object.assign(f.pose, { speed, forward: speed })
      const step = (guard = 0) => {
        f.pose.z -= speed / 60
        f.step(1 / 60, undefined, [], guard)
      }
      for (let i = 0; i < 50; i++) step()
      const see = (when: string, more = {}) => {
        const board = f.actor.bones.leftHand.children.find((node) => node.name === 'gear:northbound:round-shield')
        eye.see({ haft: [end(f.rear), end(f.front)], shield: board && boardOf(board) }, when, more)
      }
      see('rest', { jumps: false })
      if (doing === 'striking') f.strike.press(f.blade, 'light', 1, f.style)
      for (let i = 0; i < 100; i++) {
        if (at.some((when) => Math.round(when * 60) === i)) f.actor.flinch(zone)
        // Raised as fast as src/character/guard.ts does.
        step(doing === 'on guard' ? Math.min(1, (i + 1) / 60 / 0.16) : 0)
        see((i / 60).toFixed(2))
      }
      wrong.push(...eye.faults().map((fault) => `${doing}, struck in the ${zone} at ${at.join(' and ')}: ${fault}`))
    }
    assert.deepEqual(wrong, [])
  })
}

/** What each of them strikes with, by how he fights (src/combat/manners.ts). */
const strikesWith = {
  axe: ['chop', 'cut', 'reap', 'combo'], spear: ['jab', 'jabs', 'drive', 'staff'], shield: ['cut', 'reap', 'shove'], knife: ['stab', 'slash'],
} as const satisfies Record<Manner, readonly FoeAttack[]>
const armed = new Map<string, [Brigand | undefined, Manner]>([['Brand', [undefined, 'axe']]])
for (const id of Object.keys(brigands) as Brigand[]) armed.set(id, [id, 'axe'])
for (const { person, manner } of Object.values(roadBands).flat(2)) {
  const id = person.split('/')[0] as Brigand
  armed.set(manner === 'axe' ? id : `${id} with ${manner === 'spear' ? 'a spear' : manner === 'shield' ? 'a shield' : 'a knife'}`, [id, manner])
}
for (const [name, [id, manner]] of armed) {
  test(`${name}: every attack is one a body can do`, async () => {
    const who = await opponent(id, manner)
    // Brand's shield is strapped to his arm.
    // The rim passes the blade as the board comes up between two blows.
    const own = !id ? { elbow: [-0.02, Infinity], forearm: [-Infinity, Infinity] } as const : manner === 'shield' ? { board: [-0.07, Infinity] } as const : {}
    const eye = watch(who.root, who.scene, id ? undefined : frostfangHands, own)
    const wrong: string[] = []
    let count = 0
    // Behind his shield whenever he does not strike.
    const waits = { blocks: manner === 'shield' }
    for (const attack of strikesWith[manner]) for (const ahead of [false, true]) {
      const { hits, length } = foeAttacks[attack]
      count++
      who.root.position.set(0, 0, 0)
      for (let i = 0; i < 60; i++) who.step(undefined, undefined, 1, waits)
      eye.see(who.held(), 'rest', { jumps: false })
      for (let t = 0; t < length; t += 1 / 60) {
        if (ahead && who.root.position.z > -0.6 && hits.some(([from]) => t >= from - 0.21 && t <= from + 0.14)) who.root.position.z -= 1 / 60
        who.step(attack, t, count)
        eye.see(who.held(), t.toFixed(2))
      }
      // And back in his guard.
      for (let i = 0; i < 30; i++) {
        who.step(undefined, undefined, 1, waits)
        eye.see(who.held(), `${(i / 60).toFixed(2)} after`)
      }
      wrong.push(...eye.faults().map((fault) => `${attack}${ahead ? ' stepping in' : ''}: ${fault}`))
    }
    assert.deepEqual(wrong, [])
  })
}

for (const [name, [id, manner]] of armed) {
  test(`${name}: takes a blow and covers himself as a body can`, async () => {
    const who = await opponent(id, manner)
    const eye = watch(who.root, who.scene, id ? undefined : frostfangHands, id ? {} : { elbow: [-0.02, Infinity], forearm: [-Infinity, Infinity] })
    const wrong: string[] = []
    let count = 0
    /** Blows at these times, the way he is thrown by them, or his shield up. */
    const play = (name: string, seconds: number, at: readonly (readonly [number, Blow])[], doing: (t: number) => Partial<Fighting> = () => ({})) => {
      who.root.position.set(0, 0, 0)
      for (let i = 0; i < 60; i++) who.step()
      eye.see(who.held(), 'rest', { jumps: false })
      let blow: Fighting['blow'], since = 0
      for (let t = 0; t < seconds; t += 1 / 60) {
        const hit = at.find(([when]) => t >= when && t < when + 1 / 60)
        if (hit) {
          blow = { id: hit[1], count: ++count }
          since = 0
        }
        since += 1 / 60
        if (since > (blow?.id === 'reeled' ? 1.5 : 0.95)) blow = undefined
        if (blow && since < 0.2) who.root.position.z += 2.2 / 60
        const { attack, time, ...more } = doing(t)
        who.step(blow ? undefined : attack, time, 1, { ...more, blow })
        eye.see(who.held(), t.toFixed(2))
      }
      wrong.push(...eye.faults().map((fault) => `${name}: ${fault}`))
    }
    for (const id of ['doubled', 'rocked', 'reeled'] as const) {
      play(id, 1.9, [[0.1, id]])
      play(id + ' twice', 2.3, [[0.1, id], [0.45, id]])
      // Stopped in the middle of an attack.
      for (const when of [0.2, 0.5, 0.75]) play(`${id} in a chop at ${when}`, 2.4, [[when, id]], (t) => (t < when ? { attack: 'chop', time: t } : {}))
    }
    play('struck here and there', 2.4, [[0.1, 'doubled'], [0.4, 'rocked'], [0.7, 'doubled'], [1, 'rocked']])
    play('covering', 1.6, [], (t) => ({ blocks: t > 0.1 && t < 0.9 }))
    play('covering after a blow', 1.8, [[0.1, 'rocked']], (t) => ({ blocks: t > 0.5 && t < 1.2 }))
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

test('every weapon has its edge where the strokes look for it', async () => {
  await loadArms()
  for (const id of melee) {
    const model = itemModel(registry.get('northbound:' + id))!, head = new Box3(), at = new Vector3()
    model.updateMatrixWorld(true)
    const { max } = new Box3().setFromObject(model, true)
    model.traverse((node) => {
      const place = (node as Mesh).geometry?.getAttribute('position')
      for (let i = 0; i < (place?.count ?? 0); i++) {
        at.fromBufferAttribute(place!, i).applyMatrix4(node.matrixWorld)
        if (at.y > max.y * 0.6) head.expandByPoint(at)
      }
    })
    const { x, z } = head.getSize(at)
    assert.ok(z > x, `${id}: ${x.toFixed(3)} m across the edge and ${z.toFixed(3)} m along it`)
  }
})
