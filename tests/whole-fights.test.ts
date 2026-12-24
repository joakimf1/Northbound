// Whole fights with the figures the roads use: every manner of raider, put
// through a fight by the rules and moved by src/character/road-actor.ts, and
// looked at frame by frame. Single strokes are looked at in natural.test.ts;
// here it is one thing taking over from another that is watched.
import { strict as assert } from 'node:assert'
import { test, type TestContext } from 'node:test'
import { Box3, Vector3, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Person } from '../src/character/brigands.ts'
import { roadActor } from '../src/character/road-actor.ts'
import type { Defence, Quarry } from '../src/combat/ambush.ts'
import type { Manner } from '../src/combat/manners.ts'
import { RoadBand } from '../src/combat/road-band.ts'
import { roadBands } from '../src/npc/raiders.ts'
import { loadArms, rigAsset } from './fighter.ts'
import { boardOf, watch } from './natural.ts'

const dt = 1 / 60
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** What the player does all along. */
const plays = {
  stands: {}, 'comes close': { walks: 3 }, 'backs away': { walks: -1.6 }, circles: { round: 1.4 },
  guards: { defence: 'up' }, parries: { defence: 'parry' }, hammers: { blows: 'plain' }, 'kicks him open': { blows: 'kick' },
} satisfies Record<string, { walks?: number; round?: number; defence?: Defence; blows?: 'plain' | 'kick' }>

/**
 * On the move a body is allowed more than in a stroke: a step to the side
 * goes over the other foot, a man who breaks into a run leans out over his
 * feet, and his legs are quick.
 */
const moving = {
  feetApart: [-0.36, Infinity], shins: [0.02, Infinity], thighs: [0.1, Infinity], legs: [0.005, Infinity],
  balance: [0, 0.45], waist: [0, 55], jump: [0, 60], board: [-0.07, Infinity], rightForearm: [-105, 105],
} as const

async function fighter(t: TestContext, person: Person, manner: Manner) {
  // Where in a breath he begins is left to chance in the game. Here every run
  // is the same; SEED=2 and so on try others.
  t.mock.method(Math, 'random', seeded(Number(process.env.SEED ?? 1) * 104729))
  t.mock.method(GLTFLoader.prototype, 'loadAsync', (url: string) => rigAsset(decodeURIComponent(url).split('/').at(-1)!.replace(/\.glb.*$/, '')))
  await loadArms()
  const actor = roadActor(person, manner)
  actor.show(0, 'Alert')
  for (let i = 0; i < 400 && !actor.ready; i++) await new Promise((done) => setTimeout(done, 10))
  assert.ok(actor.ready, person)
  const model = actor.root.children[0]!
  const held = (side: string) => model.getObjectByName(`mixamorig${side}Hand`)!.children.find((node) => !('isBone' in node))
  const weapon = held('Right')!, shield = held('Left')
  const alone = weapon.clone(true)
  alone.position.set(0, 0, 0)
  alone.quaternion.identity()
  alone.scale.setScalar(1)
  alone.updateMatrixWorld(true)
  const { min, max } = new Box3().setFromObject(alone)
  const end = (y: number) => weapon.localToWorld(new Vector3(0, y, 0))
  return { actor, model, holds: () => ({ haft: [end(Math.min(0, min.y + 0.03)), end(max.y)] as const, shield: shield && boardOf(shield) }) }
}

// One figure for each manner: the rules are the same for every face.
const each = new Map(Object.values(roadBands).flat(2).map((r) => [r.manner, r.person]))
for (const [manner, person] of each) {
  test(`${person} fights with ${manner} as a body can`, async (t) => {
    const { actor, model, holds } = await fighter(t, person, manner)
    const eye = watch(actor.root, model as Object3D, undefined, moving)
    const wrong: string[] = []
    const seen = new Set<string>()
    for (const [name, play] of Object.entries(plays) as [string, { walks?: number; round?: number; defence?: Defence; blows?: 'plain' | 'kick' }][]) {
      const band = new RoadBand({ x: 0, z: -8 }, [manner], { random: seeded(7919) }), m = band.members[0]!
      const at: Quarry = { x: 0, z: 0, yaw: 0, swings: false, mighty: false }
      const place = () => {
        actor.root.position.set(m.at.x, 0, m.at.z)
        actor.root.rotation.y = m.facing
      }
      const show = () => {
        actor.show(dt, m.clip, {
          rate: m.clip === 'Walking' ? 1.28 : 1, floor: () => 0, blows: m.blows, tempo: m.tempo, wary: m.wary, covers: m.covers, caught: m.caught, crowded: m.inside,
        })
        actor.root.updateMatrixWorld(true)
      }
      // He sees the player before anything is looked at.
      band.step(at, undefined, 'none', 0.001, 0)
      place()
      for (let i = 0; i < 90; i++) actor.show(dt, 'Alert', { floor: () => 0 })
      actor.root.updateMatrixWorld(true)
      eye.see(holds(), 'rest', { jumps: false })
      for (let i = 0; i < 600; i++) {
        const angle = Math.atan2(at.x - m.at.x, at.z - m.at.z), d = Math.hypot(m.at.x - at.x, m.at.z - at.z)
        const off = Math.atan2(Math.sin(angle - at.yaw!), Math.cos(angle - at.yaw!))
        at.yaw! += Math.max(-3.4 * dt, Math.min(3.4 * dt, off))
        const go = play.walks && (play.walks < 0 || d > 1.1) ? -play.walks : 0
        at.x += (Math.sin(angle) * go + Math.cos(angle) * (play.round ?? 0)) * dt
        at.z += (Math.cos(angle) * go - Math.sin(angle) * (play.round ?? 0)) * dt
        if (play.blows && d < 2.6 && i > 120 && i % 37 === 0) {
          m.health = m.max
          band.strike(0, i % 2 ? 'body' : 'head', 0.6, 1, { from: at, opens: play.blows === 'kick' })
        }
        band.step(at, undefined, play.defence ?? 'none', dt, at.yaw)
        band.hits = 0
        seen.add(m.clip)
        place()
        show()
        eye.see(holds(), `${(i / 60).toFixed(2)} s, ${m.clip}`)
      }
      wrong.push(...eye.faults().map((fault) => `${name}: ${fault}`))
    }
    assert.deepEqual(wrong, [])
    assert.ok(seen.has('Walking') && seen.has('Reeled') && seen.has('Hit_React'), [...seen].join())
  })
}
