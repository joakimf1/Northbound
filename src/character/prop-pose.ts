import { applyFinish } from '../items/finishes.ts'
import { residentGrip } from './resident-grip.ts'
import { Euler, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { heldProps } from '../items/ravnhavn-set.ts'
import { registry } from '../items/kit.ts'
import { Equipment } from '../items/equipment.ts'
import { itemModel } from '../items/item-models.ts'
import { gear } from './gear.ts'
import { solveTwoBone, setWorldRotation } from './foot-ik.ts'
import type { Strike } from './strike.ts'

const shieldId = 'northbound:round-shield'

// A layer over the clip. Preserve the mixer's rotations even on frames where
// a stationary clip does not rewrite them.
export function propPose(root: Object3D) {
  const rotation = new Quaternion()
  const target = new Vector3()
  const axis = new Vector3()
  const basis = new Quaternion()
  const animated = new Vector3()
  const angles = new Euler()
  const shieldFrame = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
  const palm = new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, -Math.PI / 2, 'YXZ'))
  const arms = ['Right', 'Left'].map((side) => {
    const joint = (part: string) => root.getObjectByName('mixamorig' + side + part)!
    return { arm: joint('Arm'), fore: joint('ForeArm'), hand: joint('Hand') }
  })
  const joints = arms.flatMap(({ arm, fore, hand }) => [arm, fore, hand])
  const saved = joints.map(() => new Quaternion())
  let applied = false
  const restore = () => {
    if (!applied) return
    joints.forEach((joint, i) => joint.quaternion.copy(saved[i]!))
    applied = false
  }
  function update(strike?: Strike, guard = 0, ready = 0) {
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
    function poseArm(
      side: number, x: number, y: number, z: number, orientation: Quaternion,
    ) {
      const { arm, fore, hand } = arms[side]!
      arm.getWorldPosition(target)
      axis.set(x, y, z).applyQuaternion(basis)
      target.add(axis)
      // Keep a share of the clip's arm swing, including the guard's shield push.
      hand.getWorldPosition(animated)
      const swing = side === 1 ? .36 : .2
      target.lerp(animated, MathUtils.lerp(swing, .06, strike?.weight ?? 0))
      axis.set(side === 0 ? 1 : -1, 0, 0).applyQuaternion(basis)
      solveTwoBone(arm, fore, hand, target, axis)
      setWorldRotation(hand, orientation.premultiply(basis))
    }

    if (prop) {
      const id = prop.name.slice(5)
      const spear = id === 'northbound:spear'
      const axe = id === 'northbound:broad-axe' || id === 'northbound:hand-axe'
      const scale = right.hand.getWorldScale(axis).x
      prop.position.set(0, .102, -.035).divideScalar(scale)
      // Hand local X spans the curled fingers. Local Y runs down the palm.
      prop.rotation.set(0, -Math.PI / 2, Math.PI / 2, 'ZYX')
      prop.userData.blade ??= [spear ? 1 : axe ? .32 : .1, heldProps.get(id)]
      // Blend a follow-up directly out of and back to ready. Replaying
      // the opener underneath would push the hand forward on recovery.
      const t = strike?.playing && !strike.followUp ? strike.time : 0
      const reach = MathUtils.smoothstep(t, .37, .83) * (1 - MathUtils.smoothstep(t, 1.03, 1.85))
      const lift = Math.sin(Math.PI * MathUtils.smoothstep(t, .15, .7))
      // The shared body clip gets a separate silhouette for each prop.
      const arc = axe ? .28 : spear ? .08 : .2
      let tilt = (spear ? -.14 : -.52) - (axe ? 1.27 : spear ? 1.38 : 1.05) * reach
        + lift * (spear ? .22 : .64)
      let yaw = -.18 + .2 * reach
      let x = .17 - reach * .13 + (axe ? .09 * lift : 0)
      let y = -.37 + .075 * ready + .32 * reach + lift * arc
      let z = -.24 - .06 * ready - .35 * reach
      if (strike?.followUp && strike.playing) {
        // The whole body still supplies the step and weight transfer. Build
        // the second stroke from shoulder-relative targets in metres, then
        // solve the arm once. Return to the same grip before another chain.
        const time = strike.time
        const [start, end] = strike.stroke.hit
        const draw = MathUtils.smoothstep(time, strike.stroke.from, start)
        const cut = MathUtils.smoothstep(time, start, end)
        const blend = draw * (1 - MathUtils.smoothstep(time, end, strike.stroke.commit))
        const through = Math.sin(Math.PI * cut)
        if (spear) {
          // High thrust from beside the ear, withdrawing along the shaft.
          x = MathUtils.lerp(x, .14 - .15 * through, blend)
          y = MathUtils.lerp(y, .14 - .13 * through, blend)
          z = MathUtils.lerp(z, -.13 - .55 * through, blend)
          tilt = MathUtils.lerp(tilt, -1.7 + .12 * through, blend)
          yaw = MathUtils.lerp(yaw, .14, blend)
        } else if (axe) {
          // Lift past the right shoulder, drive down and finish below the ribs.
          x = MathUtils.lerp(x, .23 - .33 * cut, blend)
          y = MathUtils.lerp(y, .43 - .86 * cut, blend)
          z = MathUtils.lerp(z, -.16 - .41 * through - .16 * cut, blend)
          tilt = MathUtils.lerp(tilt, .26 - 2.55 * cut, blend)
          yaw = MathUtils.lerp(yaw, .05 + .21 * cut, blend)
        } else {
          // Sword crosses the centreline on a descending diagonal.
          x = MathUtils.lerp(x, .42 - .82 * cut, blend)
          y = MathUtils.lerp(y, .19 - .44 * cut, blend)
          z = MathUtils.lerp(z, -.26 - .35 * through, blend)
          tilt = MathUtils.lerp(tilt, -.85 - 1.21 * cut, blend)
          yaw = MathUtils.lerp(yaw, -1.15 + 2.52 * cut, blend)
        }
      }
      rotation.setFromEuler(angles.set(tilt, yaw, 0, 'YXZ'))
      rotation.multiply(palm)
      poseArm(0, x, y, z, rotation)
    }
    if (shield) {
      const scale = left.hand.getWorldScale(axis).x
      shield.position.set(0, -.018, -.012).divideScalar(scale)
      shield.rotation.set(0, -Math.PI / 2, 0)
      rotation.setFromEuler(angles.set(-1.1, -.24 - guard * .95, .04, 'YXZ'))
      rotation.multiply(shieldFrame)
      poseArm(1, -.21 + guard * .13, -.34 + .21 * guard, -.19 - .31 * guard, rotation)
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
