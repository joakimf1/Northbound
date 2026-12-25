import { fistReach, limbReach } from './limb-reach.ts'
import { Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation } from './foot-ik.ts'
import { fistOf, grasp } from './grasp.ts'
import type { Rig } from './rig.ts'
import { oarRadius } from '../seafaring/oar.ts'
import type { skiffView } from '../seafaring/skiff-view.ts'
import { seatHeight } from '../seafaring/clinker-hull.ts'

/** Half the thickness of the fishing line where it is held. */
export const lineRadius = 0.004

/** Temporary seated pose for both traveller rigs. The oars supply the grips. */
export function rowingPose(body: Object3D, rig: Rig, model?: Object3D) {
  function joint(name: string) {
    const bone = model?.getObjectByName('mixamorig' + name)
    if (!bone) throw new Error('Missing rowing joint: ' + name)
    return bone
  }
  const hips = model ? joint('Hips') : rig.hips
  const chest = model ? joint('Spine1') : rig.chest
  const limbs = (
    [
      ['Left', rig.left],
      ['Right', rig.right],
    ] as const
  ).map(([name, fallback]) =>
    model
      ? {
          arm: joint(name + 'Arm'),
          fore: joint(name + 'ForeArm'),
          hand: joint(name + 'Hand'),
          thigh: joint(name + 'UpLeg'),
          shin: joint(name + 'Leg'),
          foot: joint(name + 'Foot'),
        }
      : fallback,
  )
  const holds = model && (['Left', 'Right'] as const).map((side) => ({ side, take: fistReach(model, side) }))
  const joints = [chest, ...limbs.flatMap((limb) => Object.values(limb))]
  const original = joints.map(() => new Quaternion())
  const breadth = new Vector3(),
    place = new Vector3()
  const hip = new Vector3()
  const bend = new Vector3()
  const up = new Vector3(0, 1, 0)
  const footOffset = limbs.map(({ foot }) =>
    foot.getWorldQuaternion(new Quaternion()),
  )
  const foot = new Quaternion()
  const forward = new Vector3(),
    tilt = new Quaternion(),
    torso = new Quaternion()
  const base=new Vector3(),tip=new Vector3(),current=new Vector3(),desired=new Vector3()
  const turn=new Quaternion()
  const reach=limbReach()
  return (
    view: Pick<
      ReturnType<typeof skiffView>,
      'rider' | 'feet' | 'right' | 'footRotation' | 'handTargets' | 'shaftAxes' |
      'onOars' | 'pull'
    > & { readonly lineGrip?: number },
    seated: number,
    gripWeight: number,
  ) => {
    const onOars = gripWeight * view.onOars
    const line = gripWeight * (view.lineGrip ?? 0) * (1 - onOars)
    if (seated <= 0) return
    if (seated < 1)
      joints.forEach((joint, i) => original[i]!.copy(joint.quaternion))

    body.updateMatrixWorld(true)
    hips.getWorldPosition(hip)
    body.position.y += seated * (view.rider.y + seatHeight + 0.065 - hip.y)
    body.updateMatrixWorld(true)
    forward.set(0, 0, -1).applyQuaternion(view.footRotation)
    chest.getWorldQuaternion(torso)
    // Remove the standing idle clip's sideways scan from the seated
    // shoulders. Otherwise one arm runs out of reach halfway through it.
    limbs[0]!.arm.getWorldPosition(base)
    limbs[1]!.arm.getWorldPosition(tip)
    current.subVectors(tip, base).setY(0).normalize()
    desired.copy(view.right).setY(0).normalize()
    turn.setFromUnitVectors(current, desired)
    torso.premultiply(turn)
    tilt.setFromAxisAngle(view.right, -.13 - .28 * view.pull)
    setWorldRotation(chest, torso.premultiply(tilt))
    for (const [
      i,
      { arm, fore, hand, thigh, shin, foot: shoe },
    ] of limbs.entries()) {
      reach(thigh, shin, shoe, view.feet[1 - i]!, forward)
      setWorldRotation(
        shoe,
        foot.copy(view.footRotation).multiply(footOffset[i]!),
      )
      // Elbows stay below and outside the ribs through the entire pull.
      bend.copy(up).negate().addScaledVector(view.right, i === 0 ? -.55 : .55)
        .addScaledVector(forward, -.35)
      const grip = view.handTargets[1 - i]!
      const hold = onOars + (i === 0 ? line : 0)
      reach(arm, fore, hand, grip, bend)
      if (!holds || hold <= .001) continue
      // The thumbs are toward each other. The skiff line starts in the left
      // fist: as the oar is laid down, the hand turns to the line.
      const { side, take } = holds[i]!, radius = onOars >= line ? oarRadius : lineRadius
      breadth.copy(view.shaftAxes[1 - i]!).lerp(view.right, 1 - onOars).normalize()
      if (i) breadth.negate()
      take(grip, breadth, fistOf(hand, radius, place), bend, hold)
      grasp(model!).take(side, grip, breadth, radius, hold)
    }
    if (seated < 1) {
      joints.forEach((joint, i) =>
        joint.quaternion.slerp(original[i]!, 1 - seated),
      )
      body.updateMatrixWorld(true)
    }
  }
}
