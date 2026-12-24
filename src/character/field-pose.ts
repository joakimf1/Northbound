import { Object3D, Vector3, Quaternion } from 'three'
import { fistReach, limbReach, palmReach } from './limb-reach.ts'
import { fistOf, grasp, handleOf } from './grasp.ts'
import { setWorldRotation, type Leg, type Floor } from './foot-ik.ts'
import { fieldProps, rodTip } from './field-props.ts'
import { bite, bowlRim, hornMouth, spout } from './field-shapes.ts'
import { lipsOf } from './face.ts'
import { smoothStep } from './traversal.ts'
import type { Activity } from './field-actions.ts'

type Arm = { upper: Object3D; lower: Object3D; hand: Object3D }
const up = new Vector3(0, 1, 0)
/** An arm slows down over so many metres before it is straight. */
const eased = 0.07
/** Hands that make a cup: how round they lie, and how far each is from the middle. */
const cupped = 0.036, scoop = 0.036
/** How round a face is, for the hand that wipes it, and how a hand bends that lies on a leg. */
const face = 0.085, flat = 0.13
/**
 * What goes to the mouth: how high its end is over its middle, how wide that
 * is where the lips take the edge of it, and how far it is tipped.
 */
const toMouth = {
  horn: { ...hornMouth, tips: 1.3 },
  skin: { up: spout, radius: 0, tips: 1.85 },
  stew: { ...bowlRim, tips: 0.72 },
  fish: { up: bite.fish, radius: 0, tips: 1.05 },
  meat: { up: bite.meat, radius: 0, tips: 1.1 },
}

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
    hold = palmReach(eased),
    holds = (['Left', 'Right'] as const).map((side) => fistReach(model, side, eased)),
    show = fieldProps(root),
    lips = lipsOf(model, head)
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
  /** What each empty hand lies round: water, or the top of a leg. The axis runs the way of the thumb. */
  const rounds = [0, 1].map(() => ({ at: new Vector3(), along: new Vector3(), radius: 0 }))
  /** The joints of an arm before its hand has closed in on a tool. */
  const loose = [new Quaternion(), new Quaternion(), new Quaternion()]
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
    const sure =
      kind === 'dress'
        ? smoothStep((t - 0.51) / 0.3) * (1 - smoothStep((t - 2.78) / 0.3))
        : chopping ? smoothStep((t - 0.2) / 0.35) : 1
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
    head.updateWorldMatrix(true, false)
    head.localToWorld(mouth.copy(lips))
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
      rounds[i]!.radius = 0
      const local = (x: number, y: number, z: number) =>
        target
          .copy(desired)
          .addScaledVector(right, x)
          .addScaledVector(up, y)
          .addScaledVector(forward, z)
      let pitch = 0
      /** On his own thigh, so far from the hip to the knee. */
      let thigh = 0
      if (kind === 'sit') {
        if (seat?.kind === 'fire')
          local(
            s * (0.145 + 0.03 * wave),
            0.43 + 0.033 * Math.sin(t * 3 + i),
            0.55 + 0.05 * s * wave,
          )
        else thigh = low ? 0.78 : 0.66
      } else if (kind === 'cold') {
        local(
          -s * 0.12,
          0.34 + 0.053 * Math.sin(t * 8 + i) + 0.06 * s,
          0.185 + 0.014 * Math.cos(t * 33),
        )
      } else if (kind === 'wipe') {
        if (i === 0) continue
        // The palm goes round the face from the one cheek to the other.
        target
          .copy(mouth)
          .addScaledVector(up, 0.03)
          .addScaledVector(forward, 0.012 - face)
          .addScaledVector(right, 0.055 - 0.15 * smoothStep((t - 0.36) / 0.81))
      } else if (kind === 'horn' || kind === 'skin' || kind === 'stew' || kind === 'fish' || kind === 'meat') {
        if (i === 0 && kind !== 'stew') continue
        const end = toMouth[kind], bowl = kind === 'stew'
        pitch = end.tips * lift
        local(bowl ? 0 : 0.24, 0.16, 0.28)
        // The edge that is nearest lies on the lower lip.
        tip
          .copy(mouth)
          .addScaledVector(up, end.radius * Math.sin(end.tips) - 0.006)
          .addScaledVector(forward, end.radius * Math.cos(end.tips) + 0.008)
          .addScaledVector(up, -end.up * Math.cos(end.tips))
          .addScaledVector(forward, end.up * Math.sin(end.tips))
        target.lerp(tip, lift)
      } else if (kind === 'water') {
        // The hands make a cup: palms up in the stream and to the face when he drinks.
        local(s * scoop, -0.4, 0.55)
        target.y = (a.target?.y ?? root.position.y) + 0.04
        target.lerp(tip.copy(mouth).addScaledVector(right, s * scoop).addScaledVector(up, -0.052).addScaledVector(forward, 0.05), lift)
      } else if (kind === 'inspect') {
        if (i === 0) thigh = 0.95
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
        if (i === 0) thigh = 0.95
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
      if (kind === 'wipe') pole.addScaledVector(forward, 0.7)
      // Elbows out, so that the hands come round the bowl from the sides.
      if (kind === 'stew') pole.addScaledVector(right, 0.5 * s).addScaledVector(up, 0.55).addScaledVector(forward, 0.3)
      if (kind === 'wipe') {
        holds[i]!(target, up, fistOf(arm.hand, face, place), pole)
        continue
      }
      /** Lays the hand on `target` with its palm to `faces`, whichever way the forearm comes. */
      const lay = (faces: Vector3, seated: () => Vector3) => {
        hold(arm, target, pole)
        for (let n = 0; n < 2; n++) {
          arm.hand.getWorldPosition(along).sub(arm.lower.getWorldPosition(grip))
          stands.crossVectors(along, faces).multiplyScalar(s).normalize()
          holds[i]!(target, stands, seated(), pole)
        }
      }
      if (kind === 'water') {
        // Palms up, and to the face as they come there.
        lay(temp.copy(up).multiplyScalar(1 - 0.7 * lift).addScaledVector(forward, -lift), () => fistOf(arm.hand, cupped, place))
        rounds[i]!.at.copy(target)
        rounds[i]!.along.copy(stands)
        rounds[i]!.radius = cupped
        continue
      }
      if (thigh || kind === 'sit') {
        const { upper, lower } = legs[i]!
        if (thigh) {
          // On top of the leg and a little to the outside, square to the bone; on a raised knee it comes from the side.
          upper.getWorldPosition(temp)
          lower.getWorldPosition(along)
          target.lerpVectors(temp, along, thigh)
          along.sub(temp).normalize()
          temp.copy(up).addScaledVector(right, (kneel ? 1 : 0.36) * s)
          temp.addScaledVector(along, -temp.dot(along)).normalize()
          target.addScaledVector(temp, 0.1 - 0.025 * thigh)
        } else temp.copy(up)
        lay(temp.negate(), () => place.set(0, 0.075, -0.018))
        if (thigh) {
          rounds[i]!.at.copy(target).addScaledVector(temp, flat)
          rounds[i]!.along.copy(stands)
          rounds[i]!.radius = flat
        }
        continue
      }
      if (!prop || (i === 0 && !chopping && kind !== 'stew')) {
        hold(arm, target, pole)
        continue
      }
      // Tools are taken up and put down in the middle of it: the hand closes in on them.
      const joints = [arm.upper, arm.lower, arm.hand]
      if (sure < 1) {
        hold(arm, target, pole)
        joints.forEach((joint, k) => loose[k]!.copy(joint.quaternion))
      }
      const settle = () => {
        if (sure === 1) return
        joints.forEach((joint, k) => joint.quaternion.slerp(loose[k]!, 1 - sure))
        arm.upper.updateMatrixWorld(true)
      }
      // `target` is the middle of what is held, and the hands go round its handle.
      const { at, radius } = handleOf(prop)
      if (!chopping) {
        stands.copy(up).multiplyScalar(Math.cos(pitch)).addScaledVector(forward, -Math.sin(pitch))
        target.addScaledVector(stands, at.y)
      }
      fistOf(arm.hand, radius, place)
      holds[i]!(target, stands, place, pole)
      if (i === 0) {
        settle()
        continue
      }
      const { hand } = arm
      root.getWorldQuaternion(q)
      if (chopping) q.setFromUnitVectors(up, stands)
      else q.multiply(r.setFromAxisAngle(along.set(1, 0, 0), pitch))
      hand.getWorldQuaternion(r).invert()
      turned.copy(r).multiply(q)
      inHand.copy(place).sub(along.copy(at).applyQuaternion(turned))
      settle()
    }
    if (w < 1) {
      model.position.lerp(position, 1 - w)
      limbs.forEach((b, i) => b.quaternion.slerp(before[i]!, 1 - w))
      model.updateMatrixWorld(true)
    }
    for (const [i, side] of (['Left', 'Right'] as const).entries()) {
      const { at, along, radius } = rounds[i]!
      if (radius) grasp(model).take(side, at, along, radius, w)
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
