import { MathUtils, Matrix4, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three'
import { setWorldRotation } from './foot-ik.ts'
import type { Side } from './fingers.ts'
import { sink } from './fingers.ts'
import { asideOf, round, tips } from './grasp.ts'

/**
 * Shared analytic joint solver for oars, seated poses and hand targets. A limb
 * that reaches for something too far away snaps straight at the last moment;
 * with `soft` it slows down over so many metres instead.
 */
export function limbReach(soft = 0) {
  const up = new Vector3(0, 1, 0),
    forward = new Vector3(0, 0, -1)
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
    const long = upper + lower - 0.002, far = axis.length()
    const distance = soft && far > long - soft
      ? long - soft * Math.exp((long - soft - far) / soft)
      : Math.min(long, Math.max(Math.abs(upper - lower) + 0.002, far))
    axis.normalize()
    const along =
      (upper * upper - lower * lower + distance * distance) / (2 * distance)
    // Project the preferred bend direction onto the circle of possible joint positions.
    bendAt.copy(pole).addScaledVector(axis, -pole.dot(axis))
    if (bendAt.lengthSq() < 1e-8)
      bendAt.crossVectors(axis, Math.abs(axis.y) < 0.9 ? up : forward)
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
  return reach
}

/** The middle of the palm, in metres from the wrist. */
const palm = new Vector3(0, 0.087, 0)

/**
 * An arm that brings its palm, or another `place` in the hand, to a goal. The
 * hand goes on straight from the forearm, also when it is at the face.
 */
export function palmReach(soft = 0) {
  const reach = limbReach(soft)
  const wrist = new Vector3(),
    along = new Vector3(),
    from = new Vector3(),
    axis = new Vector3()
  const own = new Quaternion(),
    q = new Quaternion(),
    turn = new Quaternion()
  return (
    arm: { upper: Object3D; lower: Object3D; hand: Object3D },
    goal: Vector3,
    pole: Vector3,
    weight = 1,
    place = palm,
  ) => {
    arm.hand.getWorldQuaternion(own)
    axis.set(0, 1, 0).applyQuaternion(own)
    along.subVectors(goal, arm.upper.getWorldPosition(from)).normalize()
    // How the hand lies says where the wrist goes, and that moves the forearm.
    for (let i = 0; i < 4; i++) {
      q.copy(turn.setFromUnitVectors(axis, along)).multiply(own)
      wrist.copy(goal).sub(from.copy(place).applyQuaternion(q))
      reach(arm.upper, arm.lower, arm.hand, wrist, pole)
      arm.hand.getWorldPosition(along).sub(arm.lower.getWorldPosition(from)).normalize()
    }
    setWorldRotation(arm.hand, own.slerp(q, weight))
    return along
  }
}

/** How a bone was turned when the skin was bound to it. */
export function boundTurn(root: Object3D, name: string) {
  let found: Quaternion | undefined
  root.traverse((node) => {
    if (found || !(node instanceof SkinnedMesh)) return
    const i = node.skeleton.bones.findIndex((bone) => bone.name === name)
    if (i >= 0) found = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(node.skeleton.boneInverses[i]!.clone().invert()))
  })
  return found
}

/**
 * An arm that brings the place in its hand where a haft lies to that haft.
 * The hand lies round it as the forearm comes in, and the forearm takes its
 * share of the turn, so that the wrist is neither bent nor wrung.
 */
export function fistReach(root: Object3D, which: Side, soft = 0) {
  const [upper, lower, hand] = ['Arm', 'ForeArm', 'Hand'].map((part) => root.getObjectByName('mixamorig' + which + part)) as [Object3D, Object3D, Object3D]
  const straight = boundTurn(root, lower.name)!.invert().multiply(boundTurn(root, hand.name)!)
  const reach = limbReach(soft)
  const joints = [upper, lower, hand], were = joints.map(() => new Quaternion())
  const wrist = new Vector3(), fore = new Vector3(), from = new Vector3()
  const turn = new Quaternion(), own = new Quaternion(), roll = new Quaternion()
  const level = new Vector3()
  /**
   * `goal` is on the haft, which runs along `thumb` the way the thumb is.
   * `place` is where it lies in the hand when it runs level across the palm,
   * and comes back as where it lies now that it slants. A string lies in the
   * fingers alone, and does not go down to the heel of the hand: `string`.
   */
  return (goal: Vector3, thumb: Vector3, place: Vector3, pole: Vector3, weight = 1, slants = tips as { least: number; most: number }, string = false) => {
    const aside = string ? 0 : asideOf(hand)
    level.copy(place)
    joints.forEach((joint, i) => were[i]!.copy(joint.quaternion))
    fore.copy(goal).sub(upper.getWorldPosition(from)).normalize()
    for (let i = 0; i < 4; i++) {
      const slant = round(which, thumb, fore, turn, slants)
      sink(place.copy(level), aside, slant)
      wrist.copy(goal).sub(from.copy(place).applyQuaternion(turn))
      reach(upper, lower, hand, wrist, pole)
      hand.getWorldPosition(fore).sub(lower.getWorldPosition(from)).normalize()
    }
    lower.getWorldQuaternion(own)
    roll.copy(own).multiply(straight).invert().premultiply(turn)
    const wrung = 2 * Math.atan2(roll.x * fore.x + roll.y * fore.y + roll.z * fore.z, roll.w)
    const share = 0.55 * Math.atan2(Math.sin(wrung), Math.cos(wrung))
    setWorldRotation(lower, own.premultiply(roll.setFromAxisAngle(fore, share)))
    setWorldRotation(hand, turn)
    if (weight < 1) {
      joints.forEach((joint, i) => joint.quaternion.copy(roll.copy(were[i]!).slerp(joint.quaternion, MathUtils.clamp(weight, 0, 1))))
      upper.updateMatrixWorld(true)
    }
  }
}
