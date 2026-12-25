// The shipped traveller with a weapon in hand, played without a browser: the
// production mixer, sockets, arm solving, strokes and footwork.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Sheath } from '../src/character/draw.ts'
import { gear } from '../src/character/gear.ts'
import { handleOf } from '../src/character/grasp.ts'
import { loadMeshyTraveller } from '../src/character/meshy.ts'
import { playerStrokes } from '../src/character/player-strokes.ts'
import { propPose, reachOf } from '../src/character/prop-pose.ts'
import { Strike } from '../src/character/strike.ts'
import { styleFor } from '../src/character/weapon-motion.ts'
import { sweepHit, type Capsule } from '../src/combat/sweep.ts'
import { Equipment } from '../src/items/equipment.ts'
import { itemModel, useItemAsset } from '../src/items/item-models.ts'
import { registry } from '../src/items/kit.ts'
import { warGear } from '../src/items/war-gear.ts'
import { heldAt } from './support/grip.ts'

/** A character file with only its image references removed. */
export const rigAsset = (name: string) => bare('characters/' + name)
async function bare(path: string) {
  const file = readFileSync('public/assets/' + path + '.glb')
  const size = file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8', 20, 20 + size))
  json.materials = json.materials.map(() => ({}))
  delete json.images
  delete json.textures
  const header = Buffer.from(JSON.stringify(json))
  assert.ok(header.length <= size)
  file.fill(32, 20, 20 + size)
  header.copy(file, 20)
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(file).buffer, '')
}
export const traveller = () => rigAsset('meshy-traveller-male')
/** The model of an item, in the same way. */
export const itemAsset = (name: string) => bare('items/' + name)

export const melee = ['seax', 'sword', 'hand-axe', 'broad-axe', 'bearded-axe', 'ravenbite', 'dane-axe', 'spear', 'hunting-spear', 'javelin'] as const

/** The game's own files. Without them the stand-ins would be measured. */
let arms: Promise<unknown> | undefined
export const loadArms = () => arms ??= Promise.all(['seax', 'sword', 'hand-axe', 'broad-axe', 'spear', 'round-shield'].map(async (name) =>
  useItemAsset('northbound:' + name, (await bare('items/' + name)).scene)))
/** Helmets, shields and guards. */
let more: Promise<unknown> | undefined
export const loadWarGear = () => more ??= bare('items/war-gear').then(({ scene }) => warGear.forEach(({ id }) => useItemAsset(id, scene)))

/** Needs `GLTFLoader.prototype.loadAsync` mocked with `traveller`. */
export async function fighter(weapon: string, shield: boolean | string = false) {
  await loadArms()
  if (typeof shield === 'string') await loadWarGear()
  const spec = registry.get('northbound:' + weapon).equip
  const actor = await loadMeshyTraveller()
  const held = gear(actor.model, actor.rigId!, itemModel, true)
  held.sync(Equipment.from(registry, {
    'mainHand/0': { item: 'northbound:' + weapon, count: 1 },
    ...(shield ? { 'offHand/0': { item: 'northbound:' + (shield === true ? 'round-shield' : shield), count: 1 } } : {}),
  }))
  held.stow('mainHand', false)
  const layer = propPose(actor.root), strokes = playerStrokes(actor.root, actor.model)
  const blade = new Sheath(), strike = new Strike()
  strike.length = reachOf(held.node('mainHand'))
  blade.ready(true)
  const base = new Vector3(), tip = new Vector3(), palm = new Vector3(), size = new Vector3()
  const pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, side: 0, forward: 0, vy: 0, grounded: true, turn: 0 }
  const prop = held.node('mainHand')!
  const alone = prop.clone(true)
  alone.position.set(0, 0, 0)
  alone.quaternion.identity()
  alone.scale.setScalar(1)
  alone.updateMatrixWorld(true)
  const length = new Box3().setFromObject(alone)
  return {
    actor, held, blade, strike, strokes, base, tip, pose, prop,
    /** The lower end of the weapon, along it from the fist. */
    rear: Math.min(0, length.min.y + 0.03),
    front: length.max.y,
    style: styleFor(spec),
    twoHanded: !!spec?.twoHanded,
    reset() {
      strokes.restore()
      layer.restore()
      strike.reset()
      actor.reset()
      pose.z = 0
    },
    /**
     * One frame. An opponent `target` metres ahead of where the fighter began
     * is approached by the stroke's own steps, as the motor does; true when
     * the edge meets one of `bodies` in it.
     */
    step(dt = 1 / 60, target?: number, bodies: readonly Capsule[] = [], guard = 0) {
      strokes.restore()
      layer.restore()
      blade.update(dt)
      strike.update(dt, blade)
      if (target !== undefined) {
        strike.targetDistance = target + pose.z
        if (strike.targetDistance > 0.8) pose.z -= strike.lunge * dt
      }
      actor.update(pose, dt, () => 0, blade, strike)
      actor.root.position.z = pose.z
      actor.root.updateMatrixWorld(true)
      layer.update(strike, guard, blade.guard)
      actor.root.updateMatrixWorld(true)
      strokes.update(dt, strike, () => 0, { ...actor.stance, guard: { weight: guard, angle: 0 } })
      actor.root.updateMatrixWorld(true)
      const a = base.toArray(), b = tip.toArray()
      // A sheathed weapon has no edge to hit with.
      assert.ok(held.bladeSegment('mainHand', base, tip) || !strike.playing)
      return strike.cutting && bodies.some((body) => !!sweepHit(a, b, base.toArray(), tip.toArray(), body))
    },
    /** How far the left palm is from the middle of the haft. */
    palmGap() {
      prop.worldToLocal(palm.copy(heldAt(actor.bones.leftHand, handleOf(prop).radius, size.set(0, 1, 0).transformDirection(prop.matrixWorld))))
      return Math.hypot(palm.x, palm.z) * prop.getWorldScale(size).x
    },
    /** How near the weapon comes to the middle of the head. */
    headRoom() {
      const head = actor.bones.head.getWorldPosition(palm)
      head.y += 0.1
      const along = size.copy(tip).sub(base)
      const t = Math.min(1, Math.max(0, head.clone().sub(base).dot(along) / along.lengthSq()))
      return head.distanceTo(along.multiplyScalar(t).add(base))
    },
  }
}
