import { Euler, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation, solveTwoBone } from './foot-ik.ts'
import type { Strike } from './strike.ts'

/**
 * How a weapon lies in the fist in a recorded swing, in the hand's own frame:
 * leaning toward the knuckles, as a hilt does in an outstretched hand.
 */
export const leaning = new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2 - 0.5, 'ZYX'))

const level = new Vector3()
const none = new Quaternion()

/**
 * The turn that keeps the end of a weapon out of the ground: `axis` points
 * along it (and is changed), the hand is `height` metres up and the end
 * `length` metres on. False when it is clear already. A weapon that turns over
 * on its way to another stroke (`swing` < 1) passes the ground as it comes:
 * held clear of it, the end would jump across as it passes the feet.
 */
export function offGround(axis: Vector3, height: number, length: number, out: Quaternion, swing = 1) {
  const least = Math.min(0.9, Math.max(-0.99, (0.1 - height) / length))
  if (axis.y >= least) return false
  level.set(axis.x, 0, axis.z)
  if (level.lengthSq() < 1e-4) return false
  level.normalize().multiplyScalar(Math.sqrt(1 - least * least)).setY(least)
  out.setFromUnitVectors(axis, level)
  const share = MathUtils.smoothstep(swing, 0.82, 1)
  if (share < 1) out.slerp(none, 1 - share)
  axis.applyQuaternion(out)
  return true
}

const from = new Vector3(), to = new Vector3()
const arc = new Quaternion(), twist = new Quaternion()

/**
 * Turns `held`, a weapon along its own y, `share` of the way to `next`. The
 * point takes the short way there and the shaft rolls in the hands on its
 * own; one turn for both can whip the point round the back.
 */
export function turnOver(held: Quaternion, next: Quaternion, share: number) {
  arc.setFromUnitVectors(from.set(0, 1, 0).applyQuaternion(held), to.set(0, 1, 0).applyQuaternion(next))
  twist.copy(arc).multiply(held).invert().multiply(next)
  const roll = 2 * Math.atan2(twist.y, twist.w)
  const angle = roll > Math.PI ? roll - 2 * Math.PI : roll < -Math.PI ? roll + 2 * Math.PI : roll
  held.premultiply(arc.slerp(none, 1 - share))
  return held.multiply(twist.setFromAxisAngle(to.set(0, 1, 0), angle * share))
}

type Arm = { arm: Object3D; fore: Object3D; hand: Object3D }
const smooth = MathUtils.smoothstep

// Solve a single rigid haft, then both wrists. The distance between the
// grips shrinks as the upper hand slides down the axe on the downswing. In a
// recorded swing the haft follows the clip's right hand and the left hand
// holds on wherever both arms can reach.
export function haftPose(arms: Arm[]) {
  const centre = new Vector3(),
    axis = new Vector3(),
    delta = new Vector3()
  const wrist = new Vector3(),
    swung = new Vector3(),
    lead = new Quaternion(),
    turned = new Quaternion()
  const frame = new Quaternion(),
    angles = new Euler()
  const reach = arms.map(({ arm, fore, hand }, i) => ({
    arm,
    fore,
    hand,
    shoulder: new Vector3(),
    offset: new Vector3(),
    wrist: new Vector3(),
    palm: new Quaternion().setFromEuler(
      new Euler(0, i ? -1.15 : Math.PI / 2, i ? Math.PI / 2 : -Math.PI / 2, 'YXZ'),
    ),
    rotation: new Quaternion(),
    pole: new Vector3(),
    radius: 0,
  }))
  return (
    basis: Quaternion,
    spear: boolean,
    strike: Strike | undefined,
    guard: number,
    ready: number,
    swing = 0,
    length = 1,
    floor = 0,
  ) => {
    // Keep the rear shaft below the jaw and load the axe outside the temple.
    const line = strike?.playing && strike.kind !== 'throw' ? strike.form.hand : 'clip'
    const t = strike && line !== 'clip' ? strike.sample : 0
    const rebound = strike?.recoil ?? 0
    const finish = strike?.finishing ? strike.drive : 0
    const load = smooth(t, 0.15, 0.56)
    const cut = smooth(t, 0.56, 1.2)
    const active = load * (1 - smooth(t, 1.2, 1.88)) * (1 - (strike?.release ?? 0))
    const drive = Math.sin(cut * Math.PI) * active
    const low = line === 'low',
      high = line === 'high'
    // Change levels between the thrusts, both wrists on one shaft.
    const withdraw = low ? 0.18 * smooth(cut, 0.49, 1) * active : 0
    const height = low ? -0.36 + 0.14 * drive : high ? 0.055 : -0.1
    const pitch = MathUtils.lerp(spear ? -0.92 : -0.56, low ? -1.27 - 0.18 * cut : -1.52 - (high ? 0.19 : 0), active)
    const yaw = MathUtils.lerp(spear ? 0.5 : 0.44, low ? 0.09 : 0.02, active)
    const raise = guard * (1 - active)
    const roll = -(0.43 + 0.42 * raise) * (1 - active * 0.68)
    const dip = (strike?.dip ?? 0) * (1 - swing)
    frame
      .setFromEuler(angles.set(pitch + 0.19 * rebound - .26*dip, yaw - 0.11 * rebound, roll, 'YXZ'))
      .premultiply(basis)
    // Where the clip has the right hand, before this moves it.
    if (swing > 0) {
      const { hand } = arms[0]!
      hand.getWorldPosition(wrist)
      turnOver(frame, hand.getWorldQuaternion(lead).multiply(leaning), swing)
    }
    axis.set(0, 1, 0).applyQuaternion(frame)
    const space = MathUtils.lerp(spear ? 0.42 - 0.14 * drive : 0.4 - 0.19 * drive, 0.3, swing)
    for (const grip of reach) {
      grip.arm.getWorldPosition(grip.shoulder)
      if (!grip.radius) {
        grip.fore.getWorldPosition(delta)
        grip.radius =
          delta.distanceTo(grip.shoulder) +
          delta.distanceTo(grip.hand.getWorldPosition(centre)) -
          0.005
      }
    }
    if (swing > 0 && offGround(axis, wrist.y - floor, length, turned, swing)) frame.premultiply(turned)
    centre.copy(reach[0]!.shoulder).lerp(reach[1]!.shoulder, 0.5)
    centre.add(
      delta
        .set(
          0.06 + 0.1 * active - 0.12 * drive,
          MathUtils.lerp(-0.34 + 0.08 * ready, height, active) - .19*dip +
            0.29 * raise +
            0.05 * rebound - .07 * finish,
          -0.32 -
            0.08 * ready -
            0.21 * drive -
            0.07 * raise +
            .12 * active +
            0.1 * rebound +
            withdraw - .08 * finish,
        )
        .applyQuaternion(basis),
    )
    reach.forEach((grip, i) => {
      grip.rotation.copy(frame).multiply(grip.palm)
      grip.offset
        .set(0, -0.102, 0.035)
        .applyQuaternion(grip.rotation)
        .addScaledVector(axis, (i - 0.5) * space)
    })
    if (swing > 0) {
      centre.lerp(swung.copy(wrist).sub(reach[0]!.offset), swing)
      // Let the left hand roll about the haft to where its arm comes from.
      const left = reach[1]!
      swung.copy(centre).addScaledVector(axis, space / 2)
      delta.copy(left.shoulder).sub(swung).projectOnPlane(axis)
      swung.copy(left.offset).projectOnPlane(axis)
      const angle = Math.atan2(swung.cross(delta).dot(axis), left.offset.dot(delta))
      turned.setFromAxisAngle(axis, angle * swing)
      left.rotation.premultiply(turned)
      left.offset.applyQuaternion(turned)
    }
    // Project the midpoint into both arms' reach, preserving grip spacing.
    for (let pass = 0; pass < 5 + 27 * swing; pass++)
      for (const g of reach) {
        delta.copy(centre).add(g.offset).sub(g.shoulder)
        const d = delta.length()
        if (d > g.radius) centre.addScaledVector(delta, g.radius / d - 1)
      }
    reach.forEach((g, i) => {
      g.wrist.copy(centre).add(g.offset)
      g.pole.set(i ? -1 : 1, 0, 0).applyQuaternion(basis)
      solveTwoBone(g.arm, g.fore, g.hand, g.wrist, g.pole)
      setWorldRotation(g.hand, g.rotation)
    })
  }
}
