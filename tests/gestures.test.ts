// What the traveller eats and drinks comes to the lips, and the arms that
// bring it there move as arms can.
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadMeshyTraveller } from '../src/character/meshy.ts'
import { lipsOf } from '../src/character/face.ts'
import { bite, bowlRim, hornMouth, spout } from '../src/character/field-shapes.ts'
import { grasp } from '../src/character/grasp.ts'
import type { Activity, Gesture } from '../src/character/field-actions.ts'
import { smoothStep } from '../src/character/traversal.ts'
import { traveller } from './fighter.ts'
import { heldAt } from './support/grip.ts'
import { hurry, limits, measure } from './natural.ts'
import type { Rest } from '../src/character/rest.ts'

/** As FieldActions brings a gesture in and out. */
const weightAt = (time: number, long: number) => smoothStep(time / 0.54) * smoothStep((long - time) / 0.5)

const ends = {
  horn: { ...hornMouth, long: 2.35 }, skin: { up: spout, radius: 0, long: 2.25 }, stew: { ...bowlRim, long: 3 },
  fish: { up: bite.fish, radius: 0, long: 2.2 }, meat: { up: bite.meat, radius: 0, long: 2.2 },
} satisfies Partial<Record<Gesture, { up: number; radius: number; long: number }>>

async function actor(t: { mock: { method: (on: object, name: string, by: unknown) => void } }) {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', traveller)
  const it = await loadMeshyTraveller()
  const pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, side: 0, forward: 0, vy: 0, grounded: true, turn: 0 }
  const lips = lipsOf(it.model, it.bones.head), hands = grasp(it.model)
  const step = (activity?: Activity) => {
    it.update(pose, 1 / 60, () => 0, undefined, undefined, undefined, activity)
    it.root.updateMatrixWorld(true)
    hands.update(1 / 60)
    it.root.updateMatrixWorld(true)
  }
  for (let i = 0; i < 40; i++) step()
  return { ...it, step, mouth: () => it.bones.head.localToWorld(lips.clone()) }
}

test('the lips are under the nose and in front of the bone of the head', async (t) => {
  const { model, bones } = await actor(t)
  const lips = lipsOf(model, bones.head).multiplyScalar(bones.head.getWorldScale(new Vector3()).x)
  assert.ok(lips.y > 0.03 && lips.y < 0.06, `${lips.y} m up`)
  assert.ok(lips.z > 0.06 && lips.z < 0.1, `${lips.z} m out`)
})

for (const [kind, end] of Object.entries(ends) as [keyof typeof ends, (typeof ends)['horn']][])
  test(`${kind}: its edge comes to the lips and the arms move as arms can`, async (t) => {
    const { root, model, step, mouth } = await actor(t), look = hurry(model)
    let near = Infinity, wrist = 0, wrung = 0, jump = 0
    for (let time = 0; time < end.long; time += 1 / 60) {
      step({ kind, time, weight: weightAt(time, end.long) })
      jump = Math.max(jump, look().most)
      const m = measure(root, model)
      const sides = kind === 'stew' ? [m.right, m.left] : [m.right]
      wrist = Math.max(wrist, ...sides.map((s) => s.bend))
      wrung = Math.max(wrung, ...sides.map((s) => Math.abs(s.twist)))
      const held = root.getObjectByName('traveller:' + kind)
      if (!held?.visible) continue
      // The place on the edge that is nearest to the lips.
      const lips = held.worldToLocal(mouth()), flat = Math.hypot(lips.x, lips.z) || 1
      near = Math.min(near, Math.hypot(lips.x * (1 - end.radius / flat), lips.y - end.up, lips.z * (1 - end.radius / flat)))
    }
    assert.ok(near < 0.022, `${kind} stays ${(near * 100).toFixed(1)} cm from the lips`)
    assert.ok(wrist <= limits.rightWrist[1], `wrist bent ${wrist.toFixed(0)} degrees`)
    assert.ok(wrung <= limits.rightForearm[1], `forearm wrung ${wrung.toFixed(0)} degrees`)
    assert.ok(jump <= 12, `a joint leaps ${jump.toFixed(0)} degrees in a frame`)
  })

test('water from a stream is drunk from two hands that make a cup', async (t) => {
  const { model, root, bones, step, mouth } = await actor(t), look = hurry(model)
  let wrist = 0, jump = 0
  for (let time = 0; time < 1.9; time += 1 / 60) {
    step({ kind: 'water', time, weight: weightAt(time, 3.05), target: { x: 0, y: 0, z: -0.6 } })
    jump = Math.max(jump, look().most)
    const m = measure(root, model)
    wrist = Math.max(wrist, m.right.bend, m.left.bend)
    if (Math.abs(time - 0.8) < 1 / 120) {
      // Down in the water the palms are up.
      for (const hand of [bones.rightHand, bones.leftHand]) assert.ok(new Vector3(0, 0, -1).transformDirection(hand.matrixWorld).y > 0.3, `${new Vector3(0, 0, -1).transformDirection(hand.matrixWorld).y}`)
    }
  }
  const lips = mouth()
  for (const hand of [bones.rightHand, bones.leftHand]) {
    const cup = heldAt(hand, 0.036, new Vector3(hand === bones.rightHand ? 1 : -1, 0, 0))
    assert.ok(cup.distanceTo(lips) < 0.1, `${cup.distanceTo(lips)} m from the lips`)
    assert.ok(new Vector3(0, 0, -1).transformDirection(hand.matrixWorld).z > 0.4, 'the palm is toward the face')
  }
  assert.ok(wrist <= limits.rightWrist[1], `wrist bent ${wrist.toFixed(0)} degrees`)
  assert.ok(jump <= 12, `a joint leaps ${jump.toFixed(0)} degrees in a frame`)
})

const seats = { bench: 0.4, ground: 0, fire: 0 } as const
const others: readonly [kind: Gesture, long: number, seat?: keyof typeof seats][] = [
  ['wipe', 1.5], ['cold', 3.5], ['inspect', 2.4], ['dress', 3.65], ['chisel', 3], ['angle', 2.5], ['sit', 2, 'bench'], ['sit', 2, 'ground'], ['sit', 2, 'fire'],
]
test('no arm is wrung, bent back or snaps in anything else he does by hand', async (t) => {
  const { model, root, step } = await actor(t)
  for (const [kind, long, on] of others) {
    for (let i = 0; i < 40; i++) step()
    const look = hurry(model), name = on ? `${kind} (${on})` : kind
    const seat: Rest | undefined = on && { kind: on, x: 0, y: seats[on], z: 0.1, yaw: 0 }
    for (let time = 0; time < long; time += 1 / 60) {
      step({ kind, time, weight: weightAt(time, long), seat, target: { x: 0, y: 0, z: -0.6 } })
      const { most, which } = look(), m = measure(root, model)
      assert.ok(most <= 12, `${name}: ${which} leaps ${most.toFixed(0)} degrees at ${time.toFixed(2)} s`)
      for (const side of [m.right, m.left]) {
        assert.ok(side.bend <= limits.rightWrist[1], `${name}: a wrist is bent ${side.bend.toFixed(0)} degrees at ${time.toFixed(2)} s`)
        assert.ok(Math.abs(side.twist) <= limits.leftForearm[1], `${name}: a forearm is wrung ${side.twist.toFixed(0)} degrees at ${time.toFixed(2)} s`)
      }
    }
  }
})
