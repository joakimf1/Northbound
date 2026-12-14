import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation } from './foot-ik.ts'
import type { Rig } from './rig.ts'
import { oarGrip } from './oar-grip.ts'
import type { skiffView } from '../seafaring/skiff-view.ts'
import { seatHeight } from '../seafaring/clinker-hull.ts'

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
  const closed = oarGrip(model)
  const frames = limbs.map(({ hand }, index) => closed?.boneFrame(index, hand))
  const joints = [chest, ...limbs.flatMap((limb) => Object.values(limb))]
  const original = joints.map(() => new Quaternion())
  const anatomy = new Matrix4()
  const breadth = new Vector3(),
    fingers = new Vector3(),
    palm = new Vector3()
  const palmWorld = new Quaternion(),
    wrist = new Vector3()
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
  const tipRotation = new Quaternion()
  const base = new Vector3(),
    middle = new Vector3(),
    tip = new Vector3()
  const axis = new Vector3(),
    bendAt = new Vector3(),
    end = new Vector3()
  const current = new Vector3(),
    desired = new Vector3()
  const turn = new Quaternion(),
    world = new Quaternion()
  function aim(joint: Object3D, from: Vector3, to: Vector3) {
    turn.setFromUnitVectors(from.normalize(), to.normalize())
    joint.getWorldQuaternion(world)
    setWorldRotation(joint, world.premultiply(turn))
  }
  function reach(
    proximal: Object3D,
    distal: Object3D,
    extremity: Object3D,
    target: Vector3,
    pole: Vector3,
  ) {
    proximal.getWorldPosition(base)
    distal.getWorldPosition(middle)
    extremity.getWorldPosition(tip)
    const upper = base.distanceTo(middle)
    const lower = middle.distanceTo(tip)
    axis.subVectors(target, base)
    const distance = Math.min(
      upper + lower - 0.002,
      Math.max(Math.abs(upper - lower) + 0.002, axis.length()),
    )
    axis.normalize()
    const along =
      (upper * upper - lower * lower + distance * distance) / (2 * distance)
    // Project the preferred bend direction onto the circle of possible joint positions.
    bendAt.copy(pole).addScaledVector(axis, -pole.dot(axis))
    if (bendAt.lengthSq() < 1e-8) bendAt.crossVectors(axis, Math.abs(axis.y) < .9 ? up : forward)
    bendAt.normalize()
    bendAt
      .multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along)))
      .addScaledVector(axis, along)
      .add(base)
    end.copy(base).addScaledVector(axis, distance)
    extremity.getWorldQuaternion(tipRotation)
    aim(
      proximal,
      current.subVectors(middle, base),
      desired.subVectors(bendAt, base),
    )
    extremity.getWorldPosition(tip)
    distal.getWorldPosition(middle)
    aim(
      distal,
      current.subVectors(tip, middle),
      desired.subVectors(end, middle),
    )
    setWorldRotation(extremity, tipRotation)
  }
  return (
    view: Pick<
      ReturnType<typeof skiffView>,
      'rider' | 'feet' | 'right' | 'footRotation' | 'handTargets' | 'shaftAxes' |
      'onOars' | 'pull'
    > & { readonly lineGrip?: number },
    seated: number,
    gripWeight: number,
    rightGrip = 0,
    leftGrip = 0,
  ) => {
    const grasp = gripWeight * view.onOars
    const line = gripWeight * (view.lineGrip ?? 0) * (1 - grasp)
    closed?.weight(Math.max(rightGrip, grasp), Math.max(leftGrip, grasp + .78 * line))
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
      const frame = frames[i]
      const grip = view.handTargets[1 - i]!
      const hold = grasp + (i === 0 ? line : 0)
      if (frame && hold > .001) {
        // The skiff line starts at the left palm. As the oar is laid down,
        // turn the wrist toward the line without snapping the fingers open.
        breadth.copy(view.shaftAxes[1 - i]!).lerp(view.right, 1 - grasp).normalize()
        fingers.copy(forward).multiplyScalar(.72).addScaledVector(up, -.6)
        fingers.addScaledVector(breadth, -fingers.dot(breadth)).normalize()
        palm.crossVectors(breadth, fingers).normalize()
        anatomy.makeBasis(breadth, fingers, palm)
        wrist.copy(grip).addScaledVector(fingers, -.123 * hold)
          .addScaledVector(palm, .04 * hold)
        reach(arm, fore, hand, wrist, bend)
        hand.getWorldQuaternion(foot)
        palmWorld.setFromRotationMatrix(anatomy).multiply(frame)
        setWorldRotation(hand, foot.slerp(palmWorld, hold))
      } else reach(arm, fore, hand, grip, bend)
    }
    if (seated < 1) {
      joints.forEach((joint, i) =>
        joint.quaternion.slerp(original[i]!, 1 - seated),
      )
      body.updateMatrixWorld(true)
    }
  }
}
