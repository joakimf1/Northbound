// The strides of a raider who keeps his face toward the player
// (src/character/foe-legs.ts): which way he steps, how fast, and from where.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AnimationMixer, Group, Vector3 } from 'three'
import { carried, foeLegs, gaitClips, gaitFor, paces, setsOff, type Gait } from '../src/character/foe-legs.ts'
import { stance } from '../src/character/fight-body.ts'
import { load } from './opponent.ts'

const dt = 1 / 60

test('he steps the way he goes, and stands while he only shifts his feet', () => {
  assert.equal(gaitFor(0.2, 0), undefined)
  assert.equal(gaitFor(1.2, 0)?.gait, 'ahead')
  assert.equal(gaitFor(3, 0.2)?.gait, 'run')
  assert.equal(gaitFor(-1, 0.2)?.gait, 'back')
  assert.equal(gaitFor(0.2, 1.6)?.gait, 'right')
  assert.equal(gaitFor(0.2, -1.6)?.gait, 'left')
  // Nobody crosses his legs in a fight who does not have to.
  assert.equal(gaitFor(0, 0.8), undefined)
  // A blow is struck from planted feet, unless he runs in with it.
  assert.equal(gaitFor(1.2, 0, undefined, true), undefined)
  assert.equal(gaitFor(3.4, 0, undefined, true)?.gait, 'run')
})

test('the hips turn into a slanting way, and the stride is kept until another fits better', () => {
  const slant = gaitFor(1.5, 0.9)!
  assert.equal(slant.gait, 'ahead')
  assert.ok(slant.veer < -0.4 && slant.veer >= -0.6, 'to the right is a negative yaw')
  for (const [ahead, right] of [[1.1, 1.15], [1.1, 1.05]] as const) {
    assert.equal(gaitFor(ahead, right, 'ahead')!.gait, 'ahead')
    assert.equal(gaitFor(ahead, right, 'right')!.gait, 'right')
  }
  assert.equal(gaitFor(0.36, 0, 'ahead')?.gait, 'ahead')
})

/** A raider's own clips and the traveller's fitted to him, as road-actor.ts puts them together. */
async function legs() {
  const { scene, animations } = await load('npc-raider-hooded.glb')
  const { scene: theirs, animations: more } = await load('meshy-traveller-male.glb')
  const root = new Group()
  scene.rotation.y = Math.PI
  root.add(scene)
  const { size, clips } = carried(more, theirs, scene)
  const own = animations.map((clip) => {
    const copy = clip.clone()
    if (clip.name === 'Walking') copy.name = 'Stride'
    return copy
  })
  return { root, scene, size, all: [...own, ...clips] }
}

test('the clips carry him as fast as he is moved', async () => {
  const { root, scene, size, all } = await legs()
  assert.ok(size > 0.9 && size < 1.15)
  const natural = paces(all, size, 1.41, 2.5)
  assert.deepEqual(Object.keys(natural).sort(), ['ahead', 'back', 'left', 'right', 'run'])
  const own = foeLegs(root, scene, natural)
  own.follow(dt)
  // Forward is −z.
  let told
  for (let i = 0; i < 60; i++) {
    root.position.z -= 1.4 * dt
    told = own.follow(dt)
  }
  assert.equal(told!.clip, gaitClips.ahead)
  assert.ok(Math.abs(told!.rate - 1.4 / natural.ahead!) < 0.05)
  assert.equal(own.strides, 1)
  // Struck he is stopped, and put somewhere else he does not run there.
  assert.equal(own.follow(dt, false, true), undefined)
  for (let i = 0; i < 30; i++) own.follow(dt)
  assert.equal(own.strides, 0)
  root.position.set(40, 0, 3)
  assert.equal(own.follow(dt), undefined)
})

test('a stride begins where a guard has the feet', async () => {
  const { root, scene, all } = await legs()
  const starts = setsOff(scene, all)
  const at = new Vector3(), hips = new Vector3()
  for (const [gait, from] of Object.entries(starts) as [Gait, number][]) {
    const clip = all.find((c) => c.name === gaitClips[gait])!
    const mixer = new AnimationMixer(scene)
    mixer.clipAction(clip).play()
    const off = (time: number) => {
      mixer.setTime(time)
      root.updateMatrixWorld(true)
      scene.getObjectByName('mixamorigHips')!.getWorldPosition(hips)
      return (['Left', 'Right'] as const).reduce((sum, side) => {
        const [x, z] = side === 'Left' ? [-stance.lead[0], stance.lead[1]] : [stance.rear[0], stance.rear[1]]
        scene.getObjectByName(`mixamorig${side}Foot`)!.getWorldPosition(at).sub(hips)
        return sum + Math.hypot(at.x - x, -at.z - z)
      }, 0)
    }
    const best = off(from)
    for (const u of [0.1, 0.35, 0.6, 0.85]) assert.ok(best <= off(clip.duration * u) + 0.06, `${gait} from ${from.toFixed(2)}`)
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
  }
  assert.equal(Object.keys(starts).length, 5)
})
