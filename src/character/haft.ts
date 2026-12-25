import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation, solveTwoBone } from './foot-ik.ts'
import { fistOf } from './grasp.ts'

type Arm = { arm: Object3D; fore: Object3D; hand: Object3D }

// Carries a long haft in both hands and raises it to guard: a single rigid
// shaft is placed, then both wrists. The strokes are in fight-body.ts.
export function haftPose(arms: Arm[]) {
  const elbow = new Vector3(), along = new Vector3(), hold = new Matrix4()
  const centre = new Vector3(),
    axis = new Vector3(),
    delta = new Vector3()
  const frame = new Quaternion(),
    angles = new Euler()
  const reach = arms.map(({ arm, fore, hand }, i) => ({
    arm,
    fore,
    hand,
    shoulder: new Vector3(),
    /** Where the haft lies in the hand. */
    fist: new Vector3(),
    offset: new Vector3(),
    wrist: new Vector3(),
    palm: new Quaternion().setFromEuler(
      new Euler(0, i ? -1.15 : Math.PI / 2, i ? Math.PI / 2 : -Math.PI / 2, 'YXZ'),
    ),
    rotation: new Quaternion(),
    pole: new Vector3(),
    radius: 0,
  }))
  /** `thick` is the radius of the haft. */
  return (basis: Quaternion, spear: boolean, guard: number, ready: number, thick?: number) => {
    // Keep the rear shaft below the jaw. On the move it is held
    // steeply across him, its butt outside the right leg.
    frame
      .setFromEuler(angles.set(
        MathUtils.lerp(-0.34, spear ? -0.92 : -0.56, guard),
        MathUtils.lerp(0.12, spear ? 0.5 : 0.44, guard),
        MathUtils.lerp(0.5, -0.85, guard), 'YXZ'))
      .premultiply(basis)
    axis.set(0, 1, 0).applyQuaternion(frame)
    const space = spear ? 0.42 : 0.4
    for (const grip of reach) {
      grip.arm.getWorldPosition(grip.shoulder)
      fistOf(grip.hand, thick, grip.fist)
      if (!grip.radius) {
        grip.fore.getWorldPosition(delta)
        grip.radius =
          delta.distanceTo(grip.shoulder) +
          delta.distanceTo(grip.hand.getWorldPosition(centre)) -
          0.005
      }
    }
    centre.copy(reach[0]!.shoulder).lerp(reach[1]!.shoulder, 0.5)
    centre.add(delta.set(0.06, -0.34 + 0.08 * ready + 0.29 * guard, -0.32 - 0.08 * ready - 0.07 * guard).applyQuaternion(basis))
    reach.forEach((grip, i) => {
      grip.rotation.copy(frame).multiply(grip.palm)
      grip.offset
        .copy(grip.fist)
        .negate()
        .applyQuaternion(grip.rotation)
        .addScaledVector(axis, (i - 0.5) * space)
    })
    // Project the midpoint into both arms' reach, preserving grip spacing.
    for (let pass = 0; pass < 5; pass++)
      for (const g of reach) {
        delta.copy(centre).add(g.offset).sub(g.shoulder)
        const d = delta.length()
        if (d > g.radius) centre.addScaledVector(delta, g.radius / d - 1)
      }
    reach.forEach((g, i) => {
      g.wrist.copy(centre).add(g.offset)
      g.pole.set(i ? -1 : 1, 0, 0).applyQuaternion(basis)
      solveTwoBone(g.arm, g.fore, g.hand, g.wrist, g.pole)
      // The right hand turns the edge. The left lies round the haft as its
      // forearm comes to it, which moves the wrist in turn.
      if (i) for (let pass = 0; pass < 4; pass++) {
        g.fore.getWorldPosition(elbow)
        along.copy(g.hand.getWorldPosition(delta)).sub(elbow)
        along.addScaledVector(axis, -along.dot(axis)).normalize()
        g.rotation.setFromRotationMatrix(hold.makeBasis(axis, along, delta.crossVectors(axis, along)))
        g.wrist.copy(centre).addScaledVector(axis, 0.5 * space).sub(delta.copy(g.fist).applyQuaternion(g.rotation))
        solveTwoBone(g.arm, g.fore, g.hand, g.wrist, g.pole)
      }
      setWorldRotation(g.hand, g.rotation)
    })
  }
}
