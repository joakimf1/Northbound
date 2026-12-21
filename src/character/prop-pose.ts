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
      const spear = id === 'northbound:spear' || id===javelin
      const axe = id===ravenbite || id==='northbound:bearded-axe' || id === 'northbound:broad-axe' || id === 'northbound:hand-axe'
      const scale = right.hand.getWorldScale(axis).x
      prop.position.set(0, .102, -.035).divideScalar(scale)
      // Hand local X spans the curled fingers. Local Y runs down the palm.
      prop.rotation.set(0, -Math.PI / 2, Math.PI / 2, 'ZYX')
      prop.userData.blade ??= [spear ? 1 : axe ? .32 : .1, heldProps.get(id)]
      if (twoHands(id)) {
        if (strike?.shortGrip && id === 'northbound:hunting-spear')
          prop.translateY(-.61 * strike.shortGrip / scale)
        haft(basis,id==='northbound:hunting-spear',strike,guard,ready)
        return
      }
      // Blend a follow-up directly out of and back to ready. Replaying
      // the opener underneath would push the hand forward on recovery.
      const t = strike?.playing && !strike.followUp && strike.chain!==2 && strike.kind!=='kick' ? strike.sample : 0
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
        const time = strike.sample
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
      if (strike?.playing && strike.chain === 2) {
        const time = strike.sample
        const [start, end] = strike.stroke.hit
        const swing = MathUtils.smoothstep(time, start, end)
        const blend =
          MathUtils.smoothstep(time, strike.stroke.from, start) *
          (1 - MathUtils.smoothstep(time, end, strike.stroke.commit))
        const drive = Math.sin(Math.PI * swing)
        // Return from the low side. A sword rises across the centreline,
        // a short axe hooks back across the ribs, a spear lifts from the hip.
        const side = spear ? 0.1 - 0.13 * drive : -0.43 + 0.82 * swing
        const high = spear ? -0.38 + 0.22 * drive : axe ? -0.13 + 0.07 * drive : -0.4 + 0.6 * swing
        const angle = spear
          ? -1.31 - 0.16 * drive
          : axe
            ? -1.65 + 0.24 * swing
            : -2.15 + 1.21 * swing
        x = MathUtils.lerp(x, side, blend)
        y = MathUtils.lerp(y, high, blend)
        z = MathUtils.lerp(z, -0.24 - 0.41 * drive, blend)
        tilt = MathUtils.lerp(tilt, angle, blend)
        yaw = MathUtils.lerp(yaw, spear ? 0.08 : 1.18 - 2.36 * swing, blend)
      }
      // Ripostes return across the opponent's open side. Heavy attacks
      // travel a longer arc and recover lower than buffered light cuts.
      if (strike?.playing && strike.kind==='counter') {
        const drive=Math.sin(Math.PI*MathUtils.smoothstep(t,.33,1.39))
        x += (spear ? -.08 : -.32)*drive
        y += (axe ? .16 : .085)*drive
        yaw += (spear ? .16 : .94)*drive
        tilt -= .27*drive
      }
      if (strike?.playing && strike.kind==='heavy') {
        const draw=Math.sin(Math.PI*MathUtils.smoothstep(strike.time,.15,.89))
        const drop=Math.sin(Math.PI*MathUtils.smoothstep(strike.time,.76,1.66))
        y += .14*draw-.13*drop
        tilt += .31*draw-.23*drop
      }
      if (!strike?.playing && !guard && !spear && strike) {
        // Let the hand drop beside the thigh and bring the point forward as
        // the weapon comes up. Keep it outboard of the leg during a stride.
        tilt -= (1-ready)*1.35
        x += (1-ready)*.04
        z += (1-ready)*.15
      }
      if (strike?.playing && strike.kind==='throw') {
        const raise=MathUtils.smoothstep(t,.15,.55)*(1-MathUtils.smoothstep(t,1.05,1.8))
        const cast=MathUtils.smoothstep(t,.57,.94)
        x=.21-.16*cast
        y=MathUtils.lerp(y,.21-.29*cast,raise)
        z=MathUtils.lerp(z,.15-.79*cast,raise)
        tilt=MathUtils.lerp(tilt,-1.37-.21*cast,raise)
        yaw=0
      } else if (strike?.playing && strike.kind==='bash') {
        x=.27; y=-.28; z=-.14; tilt=-.47; yaw=-.27
      } else if (!strike?.playing && guard>0 && !shield) {
        x-=.23*guard
        y+=.36*guard
        z-=.11*guard
        yaw+=1.29*guard+direction*.58
        tilt-=.5*guard
      }
      if (strike?.style && strike.playing) {
        const { link: carry, linkingThird: back, release, recoil } = strike
        // Let the wrist give at contact. On a block, abandon the rest
        // of the arc and draw the weapon back to its normal guard.
        x = MathUtils.lerp(x, 0.17, release) + 0.07 * recoil
        y = MathUtils.lerp(y, -0.37 + 0.075 * ready, release) + 0.055 * recoil
        z = MathUtils.lerp(z, -0.24 - 0.06 * ready, release) + 0.12 * recoil
        tilt = MathUtils.lerp(tilt, spear ? -0.14 : -0.52, release) + 0.21 * recoil
        yaw = MathUtils.lerp(yaw, -0.18, release) - 0.14 * recoil
        // Carry the hand into the queued wind-up, including across
        // the instant the underlying body clip loops.
        if (carry) {
          x = MathUtils.lerp(x, spear ? 0.19 : back ? -0.22 : 0.31, carry)
          y = MathUtils.lerp(y, back ? -0.26 : axe ? 0.18 : 0.06, carry)
          z = MathUtils.lerp(z, spear ? -0.13 : -0.27, carry)
          tilt = MathUtils.lerp(tilt, spear ? -1.18 : back ? -1.57 : axe ? 0.08 : -0.81, carry)
          yaw = MathUtils.lerp(yaw, spear ? 0.1 : back ? 0.84 : axe ? 0.05 : -0.88, carry)
        }
      }
      // Pull the elbow in so a short chop crosses the near shoulder.
      if (axe && strike?.shortGrip && !strike.followUp && !strike.chain) {
        x -= .23 * strike.shortGrip
        z += .15 * strike.shortGrip
      }
      if(spear && strike?.shortGrip){
        const grip=strike.shortGrip*(id===javelin?.6:1)
        prop.translateY(-.68*grip/scale)
        x-=.14*grip
        z+=.27*grip
      }
      if (strike?.finishing) {
        z -= .09 * strike.drive
        y -= (spear ? .07 : .14) * strike.drive
        tilt -= (axe ? .23 : .09) * strike.drive
      }
      const dip=strike?.dip ?? 0
      y-=.26*dip
      tilt-=.37*dip
      rotation.setFromEuler(angles.set(tilt, yaw, 0, 'YXZ'))
      rotation.multiply(palm)
      poseArm(0, x, y, z, rotation)
    }
    if (shield) {
      const scale = left.hand.getWorldScale(axis).x
      shield.position.set(0, -.018, -.012).divideScalar(scale)
      shield.rotation.set(0, -Math.PI / 2, 0)
      const bash = strike?.playing && strike.kind==='bash' ? MathUtils.smoothstep(strike.time,.15,.74)
        *(1-MathUtils.smoothstep(strike.time,1,1.7)) : 0
      const cover=Math.max(guard,bash)
      rotation.setFromEuler(angles.set(-1.1, -.24 - cover * 1.33 + direction*.51, .04, 'YXZ'))
      rotation.multiply(shieldFrame)
      poseArm(1, -.21 + cover * .13 + .19 * bash - .23*direction, -.34 + .21 * cover, -.19 - .31 * cover - .24 * bash, rotation)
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
