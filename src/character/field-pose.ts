import { Object3D, Vector3, Quaternion } from 'three'
import { limbReach, palmReach } from './limb-reach.ts'
import { setWorldRotation, type Leg, type Floor } from './foot-ik.ts'
import { fieldProps } from './field-props.ts'
import { smoothStep } from './traversal.ts'
import type { Activity } from './field-actions.ts'

type Arm = { upper: Object3D; lower: Object3D; hand: Object3D }
const up = new Vector3(0, 1, 0)

export function fieldPose(
  root: Object3D,
  model: Object3D,
  hips: Object3D,
  chest: Object3D,
  head: Object3D,
  legs: Leg[],
  arms: Arm[],
) {
  const reach = limbReach(),
    hold = palmReach(),
    show = fieldProps(root)
  const q = new Quaternion(),
    r = new Quaternion(),
    rot = new Quaternion()
  const hip = new Vector3(),
    desired = new Vector3(),
    target = new Vector3(),
    pole = new Vector3(),
    mouth = new Vector3()
  const along = new Vector3(),
    tip = new Vector3(),
    temp = new Vector3()
  const feet = legs.map((l) => l.foot.getWorldQuaternion(new Quaternion()))
  const limbs = [
    ...legs.flatMap((l) => [l.upper, l.lower, l.foot]),
    ...arms.flatMap((a) => [a.upper, a.lower, a.hand]),
    chest,
    head,
  ]
  const before = limbs.map(() => new Quaternion())
  const position = new Vector3()
  function tilt(node: Object3D, axis: Vector3, angle: number) {
    node.getWorldQuaternion(q)
    setWorldRotation(node, q.premultiply(r.setFromAxisAngle(axis, angle)))
  }
  return (
    a: Activity | undefined,
    floor: Floor | undefined,
    right: Vector3,
    forward: Vector3,
  ) => {
    show()
    if (!a || !floor || a.weight < 0.001) return
    const { kind, time: t, seat, weight: w } = a
    const kneel = kind === 'inspect' || kind === 'dress' || kind === 'water'
    const low = seat?.kind === 'ground' || seat?.kind === 'fire'
    const drink = kind === 'skin' || kind === 'horn'
    const meal = kind === 'stew' || kind === 'fish' || kind === 'meat'
    const rub = kind === 'cold'
    const wave = Math.sin(t * 5)
    const lift =
      kind === 'water'
        ? smoothStep((t - 1.02) / 0.68) * (1 - smoothStep((t - 2.15) / 0.51))
        : smoothStep((t - 0.45) / 0.58) *
          (1 - smoothStep((t - (kind === 'stew' ? 2.14 : 1.53)) / 0.5))
    const cutting =
      smoothStep((t - 0.65) / 0.48) * (1 - smoothStep((t - 2.7) / 0.46))
    const prop =
      meal || drink || (kind === 'dress' && t > 0.51 && t < 3.08)
        ? show(kind)
        : undefined
    limbs.forEach((b, i) => before[i]!.copy(b.quaternion))
    position.copy(model.position)
    hips.getWorldPosition(hip)
    desired.copy(hip)
    if (seat) {
      desired.set(seat.x, seat.y + (low ? 0.17 : 0.086), seat.z)
    } else if (kneel) {
      desired.copy(root.position).addScaledVector(forward, -0.075)
      desired.y += 0.42
    }
    // Solve a full contact pose and then blend the chain back to the gait.
    model.position.add(
      temp
        .subVectors(desired, hip)
        .applyQuaternion(rot.copy(root.quaternion).invert()),
    )
    model.updateMatrixWorld(true)
    const lean = kneel
      ? 1.16 - (kind === 'water' ? 0.92 * lift : 0) + 0.05 * wave
      : low
        ? 0.31
        : seat
          ? 0.095
          : rub
            ? 0.24 + 0.024 * Math.sin(t * 31)
            : drink
              ? -0.15 * lift
              : 0.04
    tilt(chest, right, -lean)
    tilt(
      head,
      right,
      kneel
        ? -0.14 + (kind === 'water' ? 0.24 * lift : 0)
        : meal
          ? -0.19
          : drink
            ? 0.18 * lift
            : rub
              ? -0.21
              : seat
                ? -0.08
                : 0,
    )
    head.getWorldPosition(mouth)
    mouth.addScaledVector(forward, 0.104).addScaledVector(up, -0.034)
    for (const [i, l] of legs.entries()) {
      const standing = !seat && !kneel
      const s = i === 0 ? -1 : 1
      const back = kneel && i === 1
      const distance = standing
        ? -0.04 * s
        : back
          ? -0.51
          : kneel
            ? 0.32
            : low
              ? i === 0
                ? 0.61
                : 0.43
              : 0.5
      target
        .copy(standing ? root.position : desired)
        .addScaledVector(forward, distance)
        .addScaledVector(right, s * (low ? 0.26 : 0.16))
      target.y =
        floor(target.x, root.position.y + 0.015, target.z) +
        (back ? 0.153 : 0.116)
      pole.copy(forward).addScaledVector(right, s * (low ? 0.66 : 0.22))
      if (back) pole.set(0, -1, 0).addScaledVector(forward, 0.1)
      reach(l.upper, l.lower, l.foot, target, pole)
      q.copy(root.quaternion).multiply(feet[i]!)
      if (back) q.premultiply(r.setFromAxisAngle(right, -0.95))
      setWorldRotation(l.foot, q)
    }
    for (const [i, arm] of arms.entries()) {
      const s = i === 0 ? -1 : 1
      const local = (x: number, y: number, z: number) =>
        target
          .copy(desired)
          .addScaledVector(right, x)
          .addScaledVector(up, y)
          .addScaledVector(forward, z)
      let pitch = 0
      if (kind === 'sit') {
        if (seat?.kind === 'fire')
          local(
            s * (0.145 + 0.03 * wave),
            0.43 + 0.033 * Math.sin(t * 3 + i),
            0.55 + 0.05 * s * wave,
          )
        else local(s * 0.23, 0.15 + (low ? 0.18 : 0), 0.32)
      } else if (kind === 'cold') {
        local(
          -s * 0.12,
          0.34 + 0.053 * Math.sin(t * 8 + i) + 0.06 * s,
          0.185 + 0.014 * Math.cos(t * 33),
        )
      } else if (kind === 'wipe') {
        if (i === 0) continue
        target
          .copy(mouth)
          .addScaledVector(up, 0.072)
          .addScaledVector(right, 0.21 - 0.39 * smoothStep((t - 0.36) / 0.81))
      } else if (drink || meal) {
        if (i === 0 && kind !== 'stew') continue
        const bowl = kind === 'stew'
        pitch = drink ? 1.65 * lift : bowl ? 0.44 * lift : 0.48 * lift
        local(bowl ? s * 0.112 : 0.24, 0.16, 0.28)
        tip
          .copy(mouth)
          .addScaledVector(right, bowl ? s * 0.111 : 0.046)
          .addScaledVector(forward, 0.02)
        const rim = drink
          ? kind === 'horn'
            ? 0.11
            : 0.136
          : kind === 'fish'
            ? 0.112
            : kind === 'meat'
              ? 0.067
              : 0.051
        tip
          .addScaledVector(up, -rim * Math.cos(pitch))
          .addScaledVector(forward, rim * Math.sin(pitch) + (bowl ? 0.116 : 0))
        target.lerp(tip, lift)
      } else if (kind === 'water') {
        local(s * 0.057, -0.4, 0.55)
        target.y = (a.target?.y ?? root.position.y) + 0.04
        target.lerp(tip.copy(mouth).addScaledVector(right, s * 0.052), lift)
      } else if (kind === 'inspect') {
        if (i === 0) local(-0.18, 0.12, 0.2)
        else {
          local(0.056 + 0.11 * wave, -0.41, 0.55)
          if (a.target)
            target.lerp(temp.copy(a.target).addScaledVector(up, 0.06), 0.54)
        }
      } else {
        if (i === 0) local(-0.16, -0.15, 0.53)
        else {
          // Unsheathe at the hip, then draw short strokes across the hide.
          local(0.21, 0.05, 0.01)
          tip
            .copy(desired)
            .addScaledVector(right, 0.066 + 0.072 * wave)
            .addScaledVector(forward, 0.58 + 0.084 * Math.sin(t * 8))
          tip.y =
            (a.target?.y ?? root.position.y) + 0.13 + 0.026 * Math.cos(t * 16)
          target.lerp(tip, cutting)
          pitch = -1.4 - 1.03 * cutting
        }
      }
      pole
        .copy(right)
        .multiplyScalar(0.64 * s)
        .sub(up)
        .addScaledVector(forward, -0.36)
      if (kind === 'wipe') pole.addScaledVector(right, 0.94)
      hold(arm, target, pole)
      if (prop && i === 1) prop.rotation.set(pitch, 0, 0)
    }
    if (w < 1) {
      model.position.lerp(position, 1 - w)
      limbs.forEach((b, i) => b.quaternion.slerp(before[i]!, 1 - w))
      model.updateMatrixWorld(true)
    }
    if (prop) {
      // Use the final blended palm, including the first and last frames.
      const hand = arms[1]!.hand
      hand.getWorldQuaternion(q)
      along.copy(up).applyQuaternion(q)
      hand.getWorldPosition(temp).addScaledVector(along, 0.087)
      if (kind === 'stew') temp.addScaledVector(right, -0.112)
      prop.position.copy(root.worldToLocal(temp))
    }
  }
}
