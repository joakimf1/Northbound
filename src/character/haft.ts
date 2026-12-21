import { Euler, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation, solveTwoBone } from './foot-ik.ts'
import type { Strike } from './strike.ts'

type Arm = { arm: Object3D; fore: Object3D; hand: Object3D }
const smooth = MathUtils.smoothstep

// Solve a single rigid haft, then both wrists. The distance between the
// grips shrinks as the upper hand slides down the axe on the downswing.
export function haftPose(arms: Arm[]) {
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
  ) => {
    // Keep the rear shaft below the jaw and load the axe outside the temple.
    const t = strike?.playing && strike.kind !== 'kick' ? strike.sample : 0
    const heavy = strike?.kind === 'heavy'
    const second = !!strike?.followUp
    const third = strike?.chain === 2
    const rebound = strike?.recoil ?? 0
    const finish = strike?.finishing ? strike.drive : 0
    const carry = strike?.link ?? 0
    const back = strike?.linkingThird
    const load = smooth(t, 0.15, 0.56)
    const cut = smooth(t, 0.56, 1.2)
    const active = load * (1 - smooth(t, 1.2, 1.88)) * (1 - (strike?.release ?? 0))
    const drive = Math.sin(cut * Math.PI) * active
    const withdraw = third && spear ? 0.18 * smooth(cut, 0.49, 1) * active : 0
    const counter = strike?.kind === 'counter'
    const sweep = second && !heavy
    // Change levels for the third thrust. The long axe travels back
    // from the low left with a rising diagonal, both wrists on one shaft.
    let height: number, pitch: number, yaw: number
    if (third) {
      height = spear ? -0.36 + 0.14 * drive : -0.33 + 0.52 * cut
      const tilt = spear ? -1.27 - 0.18 * cut : -2.03 + 1.06 * cut
      pitch = MathUtils.lerp(spear ? -0.92 : -0.56, tilt, active)
      yaw = MathUtils.lerp(spear ? 0.5 : 0.44, spear ? 0.09 : 1.18 - 2.36 * cut, active)
    } else if (spear) {
      height = heavy ? 0.055 - 0.205 * cut : second ? 0.055 : -0.1
      pitch = MathUtils.lerp(-0.92, -1.52 - (second ? 0.19 : 0), active)
      yaw = 0.5 - (counter ? 0.7 : 0.48) * active
    } else {
      height = sweep ? 0.09 - 0.15 * cut : heavy ? 0.44 - 0.91 * cut : 0.28 - 0.64 * cut
      pitch = MathUtils.lerp(-0.56, sweep ? -1.5 : 0.32 - 2.64 * cut, active)
      const traverse = counter ? (0.48 - cut) * 2.1 - 0.44 : sweep ? (cut - 0.5) * 2.65 - 0.44 : -0.4
      yaw = 0.44 + traverse * active
    }
    const raise = guard * (1 - active)
    const roll = -(0.43 + 0.42 * raise) * (1 - active * 0.68)
    const tilt = MathUtils.lerp(pitch, spear ? -1.18 : back ? -1.82 : -1.29, carry)
    const across = MathUtils.lerp(yaw, spear ? 0.14 : back ? 0.87 : -0.82, carry)
    frame
      .setFromEuler(angles.set(tilt + 0.19 * rebound - .26*(strike?.dip ?? 0), across - 0.11 * rebound, roll, 'YXZ'))
      .premultiply(basis)
    axis.set(0, 1, 0).applyQuaternion(frame)
    const space = spear ? 0.42 - 0.14 * drive : 0.4 - 0.19 * drive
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
    centre.copy(reach[0]!.shoulder).lerp(reach[1]!.shoulder, 0.5)
    centre.add(
      delta
        .set(
          0.06 + 0.1 * active - 0.12 * drive + (heavy ? .11 * active * (1 - cut) : 0) + (back ? -0.16 : 0.1) * carry,
          MathUtils.lerp(-0.34 + 0.08 * ready, height, active) - .19*(strike?.dip ?? 0) +
            0.29 * raise +
            (back ? -0.04 : 0.24) * carry +
            0.05 * rebound - .07 * finish,
          -0.32 -
            0.08 * ready -
            0.21 * drive -
            0.07 * raise +
            (heavy && !spear ? .025 : .12) * active +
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
      setWorldRotation(g.hand, g.rotation)
    })
  }
}
