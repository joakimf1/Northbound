import { Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation } from './foot-ik.ts'

// Shared analytic joint solver for oars, seated poses and hand targets.
export function limbReach() {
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
    const distance = Math.min(
      upper + lower - 0.002,
      Math.max(Math.abs(upper - lower) + 0.002, axis.length()),
    )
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

// Wrist joints sit behind the grip. Re-evaluate the offset after bending
// the elbow so the wrist follows the forearm even when the hand is at the face.
export function palmReach() {
  const reach = limbReach()
  const wrist = new Vector3(),
    along = new Vector3(),
    from = new Vector3(),
    axis = new Vector3()
  const q = new Quaternion(),
    turn = new Quaternion()
  return (
    arm: { upper: Object3D; lower: Object3D; hand: Object3D },
    goal: Vector3,
    pole: Vector3,
    weight = 1,
  ) => {
    arm.upper.getWorldPosition(from)
    along.subVectors(goal, from).normalize()
    for (let i = 0; i < 3; i++) {
      wrist.copy(goal).addScaledVector(along, -0.087)
      reach(arm.upper, arm.lower, arm.hand, wrist, pole)
      arm.lower.getWorldPosition(from)
      along.subVectors(goal, from).normalize()
    }
    arm.hand.getWorldQuaternion(q)
    axis.set(0, 1, 0).applyQuaternion(q)
    turn.setFromUnitVectors(axis, along)
    q.slerp(turn.multiply(q), weight)
    setWorldRotation(arm.hand, q)
    return along
  }
}
