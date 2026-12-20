import { Quaternion, Vector3, type Object3D } from 'three'
import {
  setWorldRotation,
  solveTwoBone,
  type Leg,
  type Floor,
} from './foot-ik.ts'
import type { Pose } from './motor.ts'
import { smoothStep, saturate } from './traversal.ts'

type Arm = { upper: Object3D; lower: Object3D; hand: Object3D }
const up = new Vector3(0, 1, 0),
  identity = new Quaternion()

// Layer over the mixed gait after foot planting. Targets use the traveller's
// heading and the surface at each contact, even when facing across a slope.
export function travelPose(
  model: Object3D,
  spine: Object3D[],
  head: Object3D,
  legs: Leg[],
  arms: Arm[],
) {
  const origin = new Vector3(),
    target = new Vector3(),
    from = new Vector3(),
    axis = new Vector3()
  const hand = new Vector3(),
    foot = new Vector3(),
    shoulder = new Vector3()
  const q = new Quaternion(),
    delta = new Quaternion(),
    keep = new Quaternion()
  const contacts = legs.map(() => new Vector3())
  function tilt(bone: Object3D, around: Vector3, radians: number) {
    bone.getWorldQuaternion(q)
    setWorldRotation(
      bone,
      q.premultiply(delta.setFromAxisAngle(around, radians)),
    )
  }
  // A crawl needs a consistent knee plane even on clips with a straight leg.
  function pole(
    upper: Object3D,
    lower: Object3D,
    end: Object3D,
    direction: Vector3,
    weight: number,
  ) {
    upper.getWorldPosition(from)
    lower.getWorldPosition(shoulder).sub(from)
    end.getWorldPosition(axis).sub(from).normalize()
    shoulder.addScaledVector(axis, -axis.dot(shoulder)).normalize()
    target
      .copy(direction)
      .addScaledVector(axis, -axis.dot(direction))
      .normalize()
    const cosine = shoulder.dot(target)
    const sine = axis.dot(shoulder.cross(target))
    tilt(upper, axis, Math.atan2(sine, cosine) * weight)
  }
  const bend = new Vector3()
  return (
    p: Pose,
    floor: Floor,
    right: Vector3,
    ahead: Vector3,
    phase: number,
    free: number,
  ) => {
    const t = p.travel
    if (!t || (!p.grounded && !t.climb)) return
    if (
      !t.climb &&
      !t.trip &&
      !t.injury &&
      t.sneak < 0.001 &&
      t.water < 0.01 &&
      t.brush < 0.01 &&
      Math.abs(t.pitch) + Math.abs(t.bank) < 0.008
    )
      return
    const cycle = phase * Math.PI * 2
    const climb = t.climb,
      u = climb?.phase ?? 0
    const over = Math.sin(Math.PI * u)
    // Reach the rail while still pushing off the ground. As the leading
    // knee clears it, unwind the trunk and release the supporting palm.
    const brace = smoothStep(u / 0.19) * (1 - smoothStep((u - 0.4) / 0.25))
    const loss = Math.sin(Math.PI * smoothStep(t.trip))
    const crawl = t.crawl * (1 - over),
      sneak = Math.max(0, t.sneak - t.crawl) * (1 - over)
    const hurt = t.pain * (1 - t.sneak) * (1 - over)
    const limp = t.injury === 'legs' ? hurt : 0
    const load = (0.5 - 0.5 * Math.cos(cycle)) * limp
    const moving = saturate(p.speed / 0.55)
    const wade = saturate(t.water / 0.48) * moving
    const brush = t.brush * moving * (1 - t.sneak)
    const pitch = Math.max(-0.6, Math.min(0.6, t.pitch))
    const bank = Math.max(-0.6, Math.min(0.6, t.bank))
    const lean =
      0.31 * sneak +
      (1.57 - pitch * 0.84) * crawl +
      0.64 * over + 0.79 * brace +
      0.55 * loss +
      0.08 * brush +
      (0.21 * pitch + 0.11 * hurt + 0.18 * load) * (1 - t.sneak)
    const shift = 0.095 * load + 0.09 * loss + 0.028 * crawl * Math.sin(cycle)
    const sink =
      0.25 * sneak +
      0.535 * crawl +
      0.40 * over + 0.15 * brace +
      0.17 * loss +
      0.088 * load +
      0.05 * wade
    origin.set(p.x, p.y, p.z)
    // Record ankle contacts in world space before displacing the pelvis.
    for (const [i, leg] of legs.entries())
      leg.foot.getWorldPosition(contacts[i]!)
    model.position.x += shift
    model.position.y -= sink
    model.position.z += 0.095 * sneak + 0.23 * crawl - 0.065 * over
    model.updateMatrixWorld(true)
    for (const joint of spine) {
      tilt(joint, right, -lean / spine.length)
      tilt(
        joint,
        ahead,
        (bank * 0.18 + 0.12 * loss - 0.11 * load) / spine.length,
      )
    }
    tilt(head, right, lean * 0.53)
    for (const [i, leg] of legs.entries()) {
      const sign = i === 0 ? -1 : 1
      const swing = Math.max(0, sign * Math.sin(cycle)) * moving
      foot.copy(contacts[i]!)
      foot.y += 0.15 * wade * swing + 0.1 * loss * Number(i === 1)
      if (crawl > 0.001) {
        target
          .copy(origin)
          .addScaledVector(right, 0.17 * sign)
          .addScaledVector(ahead, -0.69 - 0.133 * sign * Math.cos(cycle))
        target.y = floor(target.x, p.y, target.z) + 0.15 + 0.12 * swing
        foot.lerp(target, crawl)
      }
      if (climb) {
        const step = smoothStep((u - (i === 0 ? 0 : 0.24)) / 0.42)
        target
          .copy(origin)
          .addScaledVector(ahead, (i === 0 ? 0.23 : -0.31) * over)
          .addScaledVector(right, 0.16 * sign)
        target.y += 0.12 + 0.18 * Math.sin(Math.PI * step)
        foot.lerp(target, smoothStep(over * 2))
      }
      if (i === 1 && limp > 0.001) {
        foot.addScaledVector(ahead, -0.09 * limp)
        foot.y += 0.067 * limp * (1 - swing)
      }
      if (sink > 0.001 || wade > 0.001 || limp > 0.001) {
        solveTwoBone(leg.upper, leg.lower, leg.foot, foot, right)
        if (t.sneak + over > 0.01) {
          leg.foot.getWorldQuaternion(q)
          keep.copy(q)
          bend.copy(ahead).addScaledVector(right, sign * 0.27)
          pole(leg.upper, leg.lower, leg.foot, bend, saturate(t.sneak + over))
          setWorldRotation(leg.foot, keep)
          tilt(leg.foot, right, -0.76 * crawl)
        }
      }
      const arm = arms[i]!
      arm.hand.getWorldPosition(hand)
      let weight = 0
      target.copy(origin)
      if (climb) {
        target.copy(climb.grip).addScaledVector(right, 0.21 * sign)
        target.y += 0.065
        weight = smoothStep(u / 0.14) * (1 - smoothStep((u - 0.36) / 0.2))
      } else if (crawl > 0.001) {
        target
          .addScaledVector(right, 0.235 * sign)
          .addScaledVector(ahead, 0.43 + 0.145 * sign * Math.cos(cycle))
        target.y =
          floor(target.x, p.y, target.z) +
          0.063 +
          0.09 * Math.max(0, -sign * Math.sin(cycle)) * moving
        weight = crawl
      } else if (loss > 0.001 || brush > 0.01) {
        target
          .addScaledVector(right, sign * (0.42 + 0.24 * loss))
          .addScaledVector(ahead, 0.37)
        target.y += 1.05 + sign * 0.19 * loss
        weight = Math.max(loss, brush)
      } else if (hurt > 0.001 && i === 1) {
        if (t.injury === 'head')
          head
            .getWorldPosition(target)
            .addScaledVector(right, 0.135)
            .addScaledVector(ahead, 0.096)
            .addScaledVector(up, 0.07)
        else if (t.injury === 'legs')
          legs[1]!.lower.getWorldPosition(target).addScaledVector(ahead, 0.08)
        else {
          target.addScaledVector(ahead, 0.235).addScaledVector(right, -0.046)
          target.y += 1.16
        }
        weight = hurt
      } else if (sneak > 0.001 || wade > 0.001) {
        target
          .addScaledVector(right, sign * 0.34)
          .addScaledVector(ahead, 0.24 + 0.14 * sign * Math.cos(cycle))
        target.y += 0.88
        weight = Math.max(sneak, wade * 0.58)
      }
      weight *= free
      if (weight < 0.001) continue
      hand.lerp(target, weight)
      solveTwoBone(arm.upper, arm.lower, arm.hand, hand, right)
      bend
        .copy(right)
        .multiplyScalar(sign * 0.63)
        .addScaledVector(ahead, -1)
        .addScaledVector(up, -0.32)
      if (t.injury === 'head' && hurt && !climb && crawl < 0.001)
        bend.copy(ahead).multiplyScalar(0.4).sub(up).addScaledVector(right, 0.6)
      arm.hand.getWorldQuaternion(keep)
      pole(arm.upper, arm.lower, arm.hand, bend, weight)
      // Aim the wrist along the forearm for free gestures. Spread the
      // fingers forward along the surface when bearing weight.
      arm.lower.getWorldPosition(from)
      hand.sub(from).normalize()
      if (crawl > 0.01 || climb)
        hand.copy(ahead).addScaledVector(up, -0.23).normalize()
      if (hurt && i === 1 && t.injury === 'body') hand.copy(right).negate()
      axis.copy(up).applyQuaternion(keep)
      delta.setFromUnitVectors(axis, hand).slerp(identity, 1 - weight)
      setWorldRotation(arm.hand, keep.premultiply(delta))
    }
  }
}
