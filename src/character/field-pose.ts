import { Object3D, Vector3, Quaternion } from 'three'
import { fistReach, limbReach, palmReach } from './limb-reach.ts'
import { fistOf, grasp, handleOf } from './grasp.ts'
import { setWorldRotation, type Leg, type Floor } from './foot-ik.ts'
import { fieldProps, rodTip } from './field-props.ts'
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
    holds = (['Left', 'Right'] as const).map((side) => fistReach(model, side)),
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
    temp = new Vector3(),
    grip = new Vector3(),
    stands = new Vector3(),
    cut = new Vector3(),
    place = new Vector3()
  /** How the prop lies in the right hand. */
  const inHand = new Vector3(), turned = new Quaternion()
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
    const angling = kind === 'angle', chopping = kind === 'chisel'
    const kneel = kind === 'inspect' || kind === 'dress' || kind === 'water' || angling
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
    // A stroke with the chisel: up slowly, down hard, and a short rest in the ice.
    const beat = (t / 0.86) % 1
    const raised = chopping ? smoothStep(beat / 0.56) * (1 - smoothStep((beat - 0.58) / 0.16)) : 0
    // A cod on the line takes the rod down in jerks; until then it is jigged.
    const pull = a.pull ?? 0
    const jig = angling ? (pull ? -0.055 + 0.035 * Math.sin(t * 23) * Math.sin(t * 5.3) : 0.03 * Math.max(0, Math.sin(t * 2.1)) ** 3) : 0
    const prop =
      meal || drink || (chopping && t > 0.2) || (angling && w > 0.3) || (kind === 'dress' && t > 0.51 && t < 3.08)
        ? show(kind)
        : undefined
    limbs.forEach((b, i) => before[i]!.copy(b.quaternion))
    position.copy(model.position)
    hips.getWorldPosition(hip)
    desired.copy(hip)
    if (chopping && a.target) {
      // The cut widens as the edge walks round it.
      const round = Math.floor(t / 0.86) * 2.4
      cut.set(a.target.x + 0.13 * Math.cos(round), a.target.y - 0.05, a.target.z + 0.13 * Math.sin(round))
    }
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
    const lean = angling
      ? 0.5 + 0.02 * wave + 0.05 * pull
      : chopping
      ? 0.42 - 0.2 * raised
      : kneel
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
      angling
        ? 0.1
        : chopping
        ? 0.12
        : kneel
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
        local(bowl ? 0 : 0.24, 0.16, 0.28)
        tip
          .copy(mouth)
          .addScaledVector(right, bowl ? 0 : 0.046)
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
      } else if (chopping) {
        // Both hands on the pole: the right high, the left a forearm below.
        local(0.13, 0.3 + 0.27 * raised, 0.36)
        stands.copy(up)
        if (a.target) stands.subVectors(target, tip.copy(cut).addScaledVector(up, 0.27 * raised)).normalize()
        if (i === 0) target.addScaledVector(stands, -0.38)
      } else if (angling) {
        // The left hand rests on the raised knee, the right holds the rod.
        if (i === 0) local(-0.17, 0.1, 0.3)
        else {
          local(0.13, 0.14 + jig, 0.36)
          pitch = -1.02 - 2.4 * jig - 0.16 * pull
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
      if (!prop || (i === 0 && !chopping && kind !== 'stew')) {
        hold(arm, target, pole)
        continue
      }
      // `target` is the middle of what is held, and the hands go round its handle.
      const { at, radius } = handleOf(prop)
      if (!chopping) {
        stands.copy(up).multiplyScalar(Math.cos(pitch)).addScaledVector(forward, -Math.sin(pitch))
        target.addScaledVector(stands, at.y)
      }
      fistOf(arm.hand, radius, place)
      holds[i]!(target, stands, place, pole)
      if (i === 0) continue
      const { hand } = arm
      root.getWorldQuaternion(q)
      if (chopping) q.setFromUnitVectors(up, stands)
      else q.multiply(r.setFromAxisAngle(along.set(1, 0, 0), pitch))
      hand.getWorldQuaternion(r).invert()
      turned.copy(r).multiply(q)
      inHand.copy(place).sub(along.copy(at).applyQuaternion(turned))
    }
    if (w < 1) {
      model.position.lerp(position, 1 - w)
      limbs.forEach((b, i) => b.quaternion.slerp(before[i]!, 1 - w))
      model.updateMatrixWorld(true)
    }
    if (prop) {
      // It stays in the hand also while the arms come from and go back to the gait.
      const { hand } = arms[1]!, { along: way, at, radius } = handleOf(prop), hands = grasp(model)
      hand.getWorldQuaternion(q)
      prop.position.copy(root.worldToLocal(temp.copy(inHand).applyQuaternion(q).add(hand.getWorldPosition(grip))))
      prop.quaternion.copy(root.getWorldQuaternion(r)).invert().multiply(q).multiply(turned)
      prop.updateMatrixWorld(true)
      stands.copy(way).transformDirection(prop.matrixWorld)
      prop.localToWorld(grip.copy(at))
      hands.take('Right', grip, stands, radius, w)
      if (chopping || kind === 'stew') hands.take('Left', grip, stands, radius, w)
      if (angling) {
        const drop = prop.getObjectByName('line')
        if (drop && a.target) {
          tip.set(a.target.x, a.target.y - 0.04, a.target.z)
          prop.worldToLocal(tip)
          along.set(0, rodTip, 0)
          tip.sub(along)
          drop.position.copy(along)
          drop.scale.set(1, tip.length(), 1)
          drop.quaternion.setFromUnitVectors(up, tip.normalize())
        }
      }
    }
  }
}
