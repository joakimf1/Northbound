import { haftPose } from './haft.ts'
import { twoHands, javelin, ravenbite } from '../items/armoury.ts'
import { applyFinish } from '../items/finishes.ts'
import { residentGrip } from './resident-grip.ts'
import { Euler, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { heldProps } from '../items/ravnhavn-set.ts'
import { registry } from '../items/kit.ts'
import { Equipment } from '../items/equipment.ts'
import { itemModel } from '../items/item-models.ts'
import { gear } from './gear.ts'
import { solveTwoBone, setWorldRotation } from './foot-ik.ts'
import { itemBoard, layShield, seatShield } from './shield-grip.ts'
import type { Strike } from './strike.ts'

const shieldId = 'northbound:round-shield'

// How a weapon lies in the fist at rest, in the hand's own frame.
const across = new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2, 'ZYX'))

/** From the fist to the end of what is held, in metres. */
export function reachOf(node?: Object3D): number {
  return node?.userData.blade?.[1] ?? heldProps.get(node?.name.slice(5) ?? '') ?? 0.88
}

/** What is in the right hand: an item that is held, or the seax. */
export const inHand = (hand: Object3D) => hand.children.find((node) =>
  node.visible && (node.name === 'gear:northbound:seax' || (node.name.startsWith('gear:') && heldProps.has(node.name.slice(5)))))

// How weapons and shields are carried and held in guard: a layer over the
// clip. The strokes themselves are in fight-body.ts. Preserve the mixer's
// rotations even on frames where a stationary clip does not rewrite them.
export function propPose(root: Object3D) {
  const rotation = new Quaternion()
  const target = new Vector3()
  const axis = new Vector3()
  const basis = new Quaternion()
  const animated = new Vector3()
  const angles = new Euler()
  const faces = new Vector3(), local = new Vector3()
  const palm = new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, -Math.PI / 2, 'YXZ'))
  const arms = ['Right', 'Left'].map((side) => {
    const joint = (part: string) => root.getObjectByName('mixamorig' + side + part)!
    return { arm: joint('Arm'), fore: joint('ForeArm'), hand: joint('Hand') }
  })
  const haft = haftPose(arms)
  const joints = arms.flatMap(({ arm, fore, hand }) => [arm, fore, hand])
  const saved = joints.map(() => new Quaternion())
  let applied = false
  const restore = () => {
    if (!applied) return
    joints.forEach((joint, i) => joint.quaternion.copy(saved[i]!))
    applied = false
  }
  function update(strike?: Strike, guard = 0, ready = 0, direction = 0) {
    const right = arms[0]!
    const left = arms[1]!
    if (joints.some((joint) => !joint)) return
    const prop = right.hand.children.find((node) =>
      node.visible && node.name.startsWith('gear:') && heldProps.has(node.name.slice(5)))
    const shield = left.hand.children.find((node) => node.visible && node.name === 'gear:' + shieldId)
    if (!prop && !shield) return
    joints.forEach((joint, i) => saved[i]!.copy(joint.quaternion))
    applied = true
    root.getWorldQuaternion(basis)
    // Recorded strokes, the kick and the shove, move the arms themselves.
    const clip = strike?.recorded ?? 0
    function poseArm(side: number, x: number, y: number, z: number, orientation?: Quaternion) {
      const { arm, fore, hand } = arms[side]!
      arm.getWorldPosition(target)
      axis.set(x, y, z).applyQuaternion(basis)
      target.add(axis)
      // Keep a share of the clip's arm swing, including the guard's shield push.
      hand.getWorldPosition(animated)
      const sway = side === 1 ? .36 : .2
      target.lerp(animated, MathUtils.lerp(sway, side === 1 && strike?.form.clip ? .3 : .06, strike?.weight ?? 0))
      axis.set(side === 0 ? 1 : -1, 0, 0).applyQuaternion(basis)
      solveTwoBone(arm, fore, hand, target, axis)
      if (orientation) setWorldRotation(hand, orientation.premultiply(basis))
    }

    if (prop) {
      const id = prop.name.slice(5)
      const spear = id === 'northbound:spear' || id===javelin
      const axe = id===ravenbite || id==='northbound:bearded-axe' || id === 'northbound:broad-axe' || id === 'northbound:hand-axe'
      const scale = right.hand.getWorldScale(axis).x
      prop.position.set(0, .102, -.035).divideScalar(scale)
      prop.quaternion.copy(across)
      prop.userData.blade ??= [spear ? 1 : axe ? .32 : .1, heldProps.get(id)]
      if (twoHands(id)) {
        haft(basis,id==='northbound:hunting-spear',guard,ready)
        return
      }
      let tilt = spear ? -.14 : -.52
      let yaw = -.18
      let x = .17
      let y = -.37 + .075 * ready
      let z = -.24 - .06 * ready
      if (!strike?.playing && !guard && !spear && strike) {
        // Let the hand drop beside the thigh and bring the point forward as
        // the weapon comes up. Keep it outboard of the leg during a stride.
        tilt -= (1-ready)*1.35
        x += (1-ready)*.04
        z += (1-ready)*.15
      }
      if (!strike?.playing && guard>0 && !shield) {
        x-=.23*guard
        y+=.36*guard
        z-=.11*guard
        yaw+=1.29*guard+direction*.58
        tilt-=.5*guard
      }
      // Kicking, the weapon arm swings back for balance.
      x += .1 * clip
      z += .12 * clip
      rotation.setFromEuler(angles.set(tilt, yaw, 0, 'YXZ'))
      rotation.multiply(palm)
      poseArm(0, x, y, z, rotation)
    }
    if (shield) {
      const [brace, met] = strike?.form.hit ?? [0, 0]
      const bash = strike?.playing && strike.kind==='bash' ? MathUtils.smoothstep(strike.time,brace-.42,brace+.08)
        *(1-MathUtils.smoothstep(strike.time,met,met+.45)) : 0
      const cover=Math.max(guard,bash)
      rotation.setFromEuler(angles.set(-1.1, -.24 - cover * 1.33 + direction*.51, .04, 'YXZ'))
      faces.set(-1, 0, 0).applyQuaternion(rotation).applyQuaternion(basis)
      poseArm(1, -.21 + cover * .13 + .19 * bash - .23*direction, -.34 + .21 * cover, -.19 - .31 * cover - .24 * bash)
      // The knuckles behind the boss and the wrist in line with the arm.
      left.hand.getWorldPosition(target).sub(left.fore.getWorldPosition(axis)).normalize()
      layShield(itemBoard, target, faces, rotation, local)
      setWorldRotation(left.hand, rotation)
      seatShield(shield, local)
    }
  }
  return { restore, update }
}

const outfits = [
  ['guard', 'sword', true],
  ['hunter', 'spear', false],
  ['chieftain', 'broad-axe', false],
] as const

export function residentProps(group: Object3D) {
  const actors = outfits.flatMap(([role, item, shield]) => {
    const root = group.getObjectByName('ravnhavn:npc/' + role)
    if (!root) return []
    residentGrip(root, shield)
    const equipment = Equipment.from(registry, {
      'mainHand/0': { item: 'northbound:' + item, count: 1 },
      ...(shield && { 'offHand/0': { item: shieldId, count: 1 } }),
    })
    gear(root, 'meshy-humanoid-v1', definition => {
      const model = itemModel(definition)
      if (model) applyFinish(model, role === 'guard' ? 'Fjord' : 'Pine')
      return model
    }).sync(equipment)
    return [{ root, pose: propPose(root) }]
  })
  return {
    restore() { for (const actor of actors) actor.pose.restore() },
    update() { for (const actor of actors) if (actor.root.visible) actor.pose.update() },
  }
}
