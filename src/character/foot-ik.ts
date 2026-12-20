// Foot placement for skinned characters: after the animation has posed the
// skeleton, lower the hips so the lower foot can reach the ground, then bend
// each leg with an analytic two-bone solver so both feet meet the surface,
// and tilt the planted feet toward the ground's slope. Rig-agnostic: callers
// pass the bones, so another skeleton only needs a different lookup.
import { Quaternion, Vector3, type Object3D } from 'three'

const a = new Vector3(),
  b = new Vector3(),
  c = new Vector3(),
  ab = new Vector3(),
  ac = new Vector3(),
  at = new Vector3(),
  cb = new Vector3(),
  ba = new Vector3(),
  axis0 = new Vector3(),
  axis1 = new Vector3()
const qa = new Quaternion(),
  qb = new Quaternion(),
  qc = new Quaternion(),
  parent = new Quaternion(),
  r0 = new Quaternion(),
  r1 = new Quaternion(),
  r2 = new Quaternion(),
  tmp = new Quaternion()

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))
const angle = (u: Vector3, v: Vector3) =>
  Math.acos(clamp(u.dot(v) / (u.length() * v.length() || 1), -1, 1))

/** Sets a bone's local rotation so that its world rotation becomes `world`. */
export function setWorldRotation(bone: Object3D, world: Quaternion) {
  if (bone.parent) {
    bone.parent.getWorldQuaternion(parent)
    bone.quaternion.copy(parent.invert().multiply(world))
  } else bone.quaternion.copy(world)
  bone.updateMatrixWorld(true)
}

/**
 * Bends upper → lower → end so `end` reaches `target` (world space), keeping
 * the knee in its current bending plane. `hint` is the bend axis to use when
 * the leg is straight. The end bone keeps its world rotation.
 */
export function solveTwoBone(
  upper: Object3D,
  lower: Object3D,
  end: Object3D,
  target: Vector3,
  hint: Vector3,
) {
  upper.updateMatrixWorld(true)
  upper.getWorldPosition(a)
  lower.getWorldPosition(b)
  end.getWorldPosition(c)
  upper.getWorldQuaternion(qa)
  lower.getWorldQuaternion(qb)
  end.getWorldQuaternion(qc)
  const lab = ab.subVectors(b, a).length()
  const lcb = cb.subVectors(b, c).length()
  ac.subVectors(c, a)
  at.subVectors(target, a)
  const lat = clamp(at.length(), 0.01, lab + lcb - 0.001)
  ba.subVectors(a, b)
  const bc = cb.negate()
  const acab0 = angle(ac, ab)
  const babc0 = angle(ba, bc)
  const acat0 = angle(ac, at)
  const acab1 = Math.acos(
    clamp((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat), -1, 1),
  )
  const babc1 = Math.acos(
    clamp((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb), -1, 1),
  )
  axis0.crossVectors(ac, ab)
  if (axis0.lengthSq() < 1e-10) axis0.copy(hint)
  axis0.normalize()
  axis1.crossVectors(ac, at)
  if (axis1.lengthSq() < 1e-12) axis1.copy(axis0)
  axis1.normalize()
  r0.setFromAxisAngle(axis0, acab1 - acab0)
  r1.setFromAxisAngle(axis0, babc1 - babc0)
  r2.setFromAxisAngle(axis1, acat0)
  // Upper: bend in its plane, then swing toward the target.
  tmp.copy(r2).multiply(r0).multiply(qa)
  setWorldRotation(upper, tmp)
  // Lower: its own bend, carried by the upper's change.
  tmp.copy(r2).multiply(r0).multiply(r1).multiply(qb)
  setWorldRotation(lower, tmp)
  setWorldRotation(end, qc)
}

export interface Leg {
  upper: Object3D
  lower: Object3D
  foot: Object3D
}

export type Floor = (x: number, y: number, z: number) => number

const foot = new Vector3(),
  hint = new Vector3(),
  normal = new Vector3(),
  up = new Vector3(0, 1, 0),
  footWorld = new Quaternion(),
  identity = new Quaternion()

/**
 * Keeps state between frames so the hips and feet ease into place rather
 * than snapping on every step edge.
 */
export function footPlanter(model: Object3D, legs: readonly Leg[]) {
  let hips = 0
  const lifts = legs.map(() => 0)
  const tilts = legs.map(() => new Quaternion())
  const contacts = legs.map(() => ({ anchor: new Vector3(), target: new Vector3(), locked: false }))
  const heights = legs.map(() => 0)
  const offsets = legs.map(() => 0)
  const support = legs.map(() => 0)
  return {
    reset() {
      hips = 0
      lifts.fill(0)
      tilts.forEach(tilt => tilt.identity())
      contacts.forEach(contact => { contact.locked = false })
    },
    /** The current hip drop in metres (negative is down). */
    get drop() {
      return hips
    },
    /**
     * Call after the animation pose. `ground` is the height the root stands
     * on, `right` the character's right axis in world space, `weight` 0–1
     * fades the effect (in the air, for example).
     */
    plant(
      floor: Floor,
      ground: number,
      right: Vector3,
      dt: number,
      weight: number,
      forwardSpeed = 0,
    ) {
      const k = 1 - Math.exp(-18 * dt)
      model.updateMatrixWorld(true)
      // A swinging foot can clear a step without dragging the pelvis down.
      let lowest = 0
      legs.forEach(({ foot: bone }, i) => {
        bone.getWorldPosition(foot)
        const height = foot.y - ground
        support[i] = clamp((.22 - height) / .095, 0, 1)
        // Hold a low foot against small horizontal drift. Release promptly at
        // toe-off, on teleports and when the animated stride outruns the hold.
        const contact = contacts[i]!
        const { anchor, target } = contact
        target.copy(foot)
        const drift = Math.hypot(anchor.x - foot.x, anchor.z - foot.z)
        if (support[i]! < .65 || weight < .8 || drift > .095) contact.locked = false
        if (!contact.locked && support[i]! > .94 && weight > .95) {
          anchor.copy(foot)
          contact.locked = true
        }
        if (contact.locked) {
          const pin = support[i]! * weight * clamp((.095 - drift) / .055, 0, 1)
          target.x += (anchor.x - foot.x) * pin
          target.z += (anchor.z - foot.z) * pin
        }
        // A planted sole samples its own step even if the source clip
        // would take the ankle just past the edge of the tread.
        heights[i] = floor(target.x, ground, target.z)
        offsets[i] = clamp(heights[i]! - ground, -.35, .35)
        lowest = Math.min(lowest, offsets[i]! * support[i]!)
        // The toe reaches the next tread before the ankle. Only anticipate
        // a riser with the swinging leg, leaving the support foot pinned.
        if (forwardSpeed > .2 && support[i]! < .8) {
          const reach = Math.min(.29, .14 + .035 * forwardSpeed)
          const ahead = floor(target.x + right.z * reach, ground, target.z - right.x * reach)
          const rise = ahead - heights[i]!
          if (rise > .03 && rise <= .25)
            offsets[i]! += rise * (1 - support[i]!) * .76
        }
      })
      hips += (lowest * weight - hips) * k
      model.position.y += hips
      model.updateMatrixWorld(true)
      hint.copy(right)
      legs.forEach((leg, i) => {
        lifts[i]! += ((offsets[i]! - hips) * weight - lifts[i]!) * k
        leg.foot.getWorldPosition(foot)
        const { target } = contacts[i]!
        target.y = foot.y + lifts[i]!
        if (target.distanceToSquared(foot) > .000004)
          solveTwoBone(leg.upper, leg.lower, leg.foot, target, hint)
        // Tilt the foot toward the slope under it while it is low.
        const planted = support[i]!
        // Sample a longer sole along the direction of travel than across it.
        // Reject a split tread along either local axis independently.
        const d = .145, width = .075
        const rx=right.x, rz=right.z
        // Reject discontinuous samples across risers instead of tilting
        // the sole into the gap. Smooth slopes have a small second difference.
        const centre = heights[i]!
        const inside = floor(target.x-width*rx,ground,target.z-width*rz)
        const outside = floor(target.x+width*rx,ground,target.z+width*rz)
        const toe = floor(target.x+d*rz,ground,target.z-d*rx)
        const heel = floor(target.x-d*rz,ground,target.z+d*rx)
        const side = Math.abs(inside+outside-2*centre)<.045 ? (inside-outside)/(2*width) : 0
        const along = Math.abs(toe+heel-2*centre)<.045 ? (heel-toe)/(2*d) : 0
        normal.set(side*rx+along*rz,1,side*rz-along*rx).normalize()
        if (normal.y < Math.cos(.45)) normal.lerp(up, .65).normalize()
        tmp.setFromUnitVectors(up, normal)
        tmp.slerp(identity, 1 - planted * weight)
        tilts[i]!.slerp(tmp, k)
        leg.foot.getWorldQuaternion(footWorld)
        setWorldRotation(leg.foot, footWorld.premultiply(tilts[i]!))
      })
    },
  }
}
