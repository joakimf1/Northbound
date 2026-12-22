import { haftPose, leaning, offGround, turnOver } from './haft.ts'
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

// How a weapon lies in the fist at rest, in the hand's own frame.
const across = new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2, 'ZYX'))

/** From the fist to the end of what is held, in metres. */
export function reachOf(node?: Object3D): number {
  const { edge, blade } = node?.userData ?? {}
  return (edge ?? blade)?.[1] ?? heldProps.get(node?.name.slice(5) ?? '') ?? 0.88
}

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
  const solved = new Quaternion()
  const mount = new Quaternion()
  let applied = false
  let seat: Quaternion | undefined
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
    const swing = strike?.swing ?? 0
    // The seax keeps the grip it was drawn with, except in a recorded swing.
    const seax = prop ? undefined : right.hand.children.find((node) => node.visible && node.name === 'gear:northbound:seax')
    if (seax) {
      seat ??= seax.quaternion.clone()
      seax.quaternion.slerpQuaternions(seat, leaning, strike?.slash ?? 0)
    }
    if (!prop && !shield) return
    joints.forEach((joint, i) => saved[i]!.copy(joint.quaternion))
    applied = true
    root.getWorldQuaternion(basis)
    function poseArm(
      side: number, x: number, y: number, z: number, orientation: Quaternion, clip = 0,
    ) {
      const { arm, fore, hand } = arms[side]!
      arm.getWorldPosition(target)
      axis.set(x, y, z).applyQuaternion(basis)
      target.add(axis)
      // Keep a share of the clip's arm swing, including the guard's shield push.
      hand.getWorldPosition(animated)
      const sway = side === 1 ? .36 : .2
      target.lerp(animated, MathUtils.lerp(sway, side === 1 && strike?.form.hand === 'clip' ? .3 : .06, strike?.weight ?? 0))
      target.lerp(animated, clip)
      axis.set(side === 0 ? 1 : -1, 0, 0).applyQuaternion(basis)
      orientation.premultiply(basis)
      if (clip) {
        // Between a recorded swing and this pose the weapon turns over in
        // the hand; the fist goes along with it.
        orientation.multiply(across)
        turnOver(orientation, hand.getWorldQuaternion(solved).multiply(leaning), clip)
        orientation.multiply(mount.slerpQuaternions(across, leaning, clip).invert())
      }
      solveTwoBone(arm, fore, hand, target, axis)
      setWorldRotation(hand, orientation)
    }

    if (prop) {
      const id = prop.name.slice(5)
      const spear = id === 'northbound:spear' || id===javelin
      const axe = id===ravenbite || id==='northbound:bearded-axe' || id === 'northbound:broad-axe' || id === 'northbound:hand-axe'
      const scale = right.hand.getWorldScale(axis).x
      prop.position.set(0, .102, -.035).divideScalar(scale)
      prop.quaternion.copy(across)
      if (!twoHands(id)) prop.quaternion.slerp(leaning, swing)
      // A spear swung like a staff also strikes with its shaft.
      const staff = swing > .5 && (spear || id === 'northbound:hunting-spear')
      prop.userData.edge ??= prop.userData.blade ?? [spear ? 1 : axe ? .32 : .1, heldProps.get(id)]
      prop.userData.blade = staff ? [.35, prop.userData.edge[1]] : prop.userData.edge
      if (twoHands(id)) {
        if (strike?.shortGrip && id === 'northbound:hunting-spear')
          prop.translateY(-.61 * strike.shortGrip / scale)
        haft(basis,id==='northbound:hunting-spear',strike,guard,ready,swing,
          prop.userData.edge[1]+.05, root.getWorldPosition(axis).y)
        return
      }
      // A recorded swing moves the arm itself. The thrusts are solved here.
      const line = strike?.playing && strike.kind !== 'throw' ? strike.form.hand : undefined
      const t = strike?.playing && (strike.kind === 'throw' || line === 'mid') ? strike.sample : 0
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
      if (strike && (line === 'high' || line === 'low')) {
        // The whole body still supplies the step and weight transfer. Build
        // the thrust from shoulder-relative targets in metres, then solve the
        // arm once.
        const time = strike.sample
        const [start, end] = strike.form.hit
        const draw = MathUtils.smoothstep(time, strike.form.from, start)
        const cut = MathUtils.smoothstep(time, start, end)
        const blend = draw * (1 - MathUtils.smoothstep(time, end, strike.form.commit))
        const through = Math.sin(Math.PI * cut)
        const high = line === 'high'
        // From beside the ear and back along the shaft, or up from the hip.
        x = MathUtils.lerp(x, high ? .14 - .15 * through : .1 - .13 * through, blend)
        y = MathUtils.lerp(y, high ? .14 - .13 * through : -.38 + .22 * through, blend)
        z = MathUtils.lerp(z, high ? -.13 - .55 * through : -.24 - .41 * through, blend)
        tilt = MathUtils.lerp(tilt, high ? -1.7 + .12 * through : -1.31 - .16 * through, blend)
        yaw = MathUtils.lerp(yaw, high ? .14 : .08, blend)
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
      } else if (!strike?.playing && guard>0 && !shield) {
        x-=.23*guard
        y+=.36*guard
        z-=.11*guard
        yaw+=1.29*guard+direction*.58
        tilt-=.5*guard
      }
      if (strike?.style && strike.playing) {
        const { release, recoil } = strike
        // Let the wrist give at contact. On a block, abandon the rest
        // of the arc and draw the weapon back to its normal guard.
        x = MathUtils.lerp(x, 0.17, release) + 0.07 * recoil
        y = MathUtils.lerp(y, -0.37 + 0.075 * ready, release) + 0.055 * recoil
        z = MathUtils.lerp(z, -0.24 - 0.06 * ready, release) + 0.12 * recoil
        tilt = MathUtils.lerp(tilt, spear ? -0.14 : -0.52, release) + 0.21 * recoil
        yaw = MathUtils.lerp(yaw, -0.18, release) - 0.14 * recoil
      }
      if(spear && strike?.shortGrip){
        const grip=strike.shortGrip*(id===javelin?.6:1)
        prop.translateY(-.68*grip/scale)
        x-=.14*grip
        z+=.27*grip
      }
      if (strike?.finishing) {
        z -= .09 * strike.drive
        y -= .07 * strike.drive
        tilt -= .09 * strike.drive
      }
      const dip=(strike?.dip ?? 0)*(1-swing)
      y-=.26*dip
      tilt-=.37*dip
      rotation.setFromEuler(angles.set(tilt, yaw, 0, 'YXZ'))
      rotation.multiply(palm)
      if (swing < 1) poseArm(0, x, y, z, rotation, swing)
      if (swing > .5) {
        const floor = root.getWorldPosition(axis).y
        right.hand.getWorldPosition(animated)
        axis.set(0, 1, 0).applyQuaternion(prop.getWorldQuaternion(solved))
        if (offGround(axis, animated.y - floor, prop.userData.edge[1], solved, swing))
          setWorldRotation(right.hand, solved.multiply(right.hand.getWorldQuaternion(rotation)))
      }
    }
    if (shield) {
      const scale = left.hand.getWorldScale(axis).x
      shield.position.set(0, -.018, -.012).divideScalar(scale)
      shield.rotation.set(0, -Math.PI / 2, 0)
      const [brace, met] = strike?.form.hit ?? [0, 0]
      const bash = strike?.playing && strike.kind==='bash' ? MathUtils.smoothstep(strike.time,brace-.42,brace+.08)
        *(1-MathUtils.smoothstep(strike.time,met,met+.45)) : 0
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
