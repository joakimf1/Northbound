// Work on one knee: sorting ore, mending a net, laying turf. The library's
// `Kneel` clip is somebody getting up, so played in a loop they rise and drop
// again every other second. Here it is the way up and, backwards, the way
// down; between the two they stay on the knee and pick with one hand after
// the other. The clip starts and ends standing where `ease` stands.
import {
  AnimationClip,
  AnimationMixer,
  MathUtils,
  Matrix4,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
  type Object3D,
} from 'three'
import { setWorldRotation } from './foot-ik.ts'
import { limbReach } from './limb-reach.ts'
import { humanoid, palmOf } from './stances.ts'

/** Seconds going down, on the knee, and getting up. */
export const groundWorkTimes = { down: 1.9, work: 10.8, up: 2.1 } as const
const { down, work, up } = groundWorkTimes
const length = down + work + up
/** The source clip stands from here on. */
const stands = 1.95
/** One hand's turn: out to the ground, back, and both hands on the piece. */
const turnOfHand = 2.7
const perSecond = 12

const { smoothstep } = MathUtils

/** How far out the picking hand is, 0 at the piece and 1 on the ground. */
export const pickAt = (part: number) => smoothstep(part, 0.02, 0.3) * (1 - smoothstep(part, 0.44, 0.74))

/**
 * The clip for `model`, which stands at rest, from its own `source` clip and
 * its `ease` stance. Nothing for a skeleton it does not know.
 */
export function groundWork(model: Object3D, source: AnimationClip, ease: AnimationClip): AnimationClip | undefined {
  const joints = humanoid(model)
  if (!joints) return
  const { trunk, legs, bones, skin } = joints
  const [hips, spine, spine1, chest, , head] = trunk as [Object3D, Object3D, Object3D, Object3D, Object3D, Object3D]
  const before = bones.map((b) => b.quaternion.clone())
  const hipsBefore = hips.position.clone()

  model.updateWorldMatrix(true, true)
  // Actor axes, as in stances.ts: right is +x, up +y and ahead -z.
  const actor = model.matrixWorld.clone().multiply(new Matrix4().makeRotationY(Math.PI))
  const toActor = actor.clone().invert()
  const actorTurn = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(actor))
  const fromTurn = actorTurn.clone().invert()
  const at = (b: Object3D) => b.getWorldPosition(new Vector3()).applyMatrix4(toActor)
  const turned = (b: Object3D) => b.getWorldQuaternion(new Quaternion()).premultiply(fromTurn)
  const height = at(head).y / 1.55
  const palms = legs.map((l) => palmOf(skin, l.hand, l.side, new Vector3(1, 0, 0).applyQuaternion(actorTurn)).invert())
  const reach = limbReach()

  const mixer = new AnimationMixer(model)
  const show = (clip: AnimationClip, time: number) => {
    mixer.stopAllAction()
    mixer.clipAction(clip).play()
    mixer.setTime(time)
    model.updateMatrixWorld(true)
  }
  const [left, right] = legs as [(typeof legs)[number], (typeof legs)[number]]
  show(ease, 0)
  const stand = legs.map((l) => ({ at: at(l.foot), turn: turned(l.foot) }))
  show(source, stands)
  const tall = at(hips).y
  // The left foot carries them down and up, so that one stays where it is.
  const offset = at(left.foot).sub(stand[0]!.at).setY(0).negate()
  const strayed = stand[1]!.at.clone().sub(at(right.foot)).sub(offset)
  show(source, 0)
  const low = at(hips).y

  // On the knee: the thigh a little ahead of upright, the shin along the
  // ground and the toes still under the heel.
  const thigh = at(right.hip).distanceTo(at(right.knee)), shin = at(right.knee).distanceTo(at(right.foot))
  const kneeUp = 0.075 * height, tilt = 0.5
  const sink = at(right.hip).y - (kneeUp + thigh * Math.cos(tilt))
  const joint = at(right.hip).add(offset).setY(kneeUp + thigh * Math.cos(tilt))
  const knee = joint.clone().add(new Vector3(0.02, -thigh * Math.cos(tilt), -thigh * Math.sin(tilt)))
  const heel = at(right.foot).y
  const ankle = knee.clone().add(new Vector3(0.02, heel - kneeUp, Math.sqrt(shin * shin - (heel - kneeUp) ** 2)))
  const tucked = ankle.clone().sub(at(right.foot)).sub(offset)
  const kneeWay = knee.clone().sub(joint.clone().add(ankle).multiplyScalar(0.5)).normalize()

  const p = new Vector3(), pole = new Vector3(), axis = new Vector3(), from = new Vector3()
  const q = new Quaternion(), turn = new Quaternion(), own = new Quaternion()
  const basis = new Matrix4(), bx = new Vector3(), by = new Vector3(), bz = new Vector3()
  /** Leans a bone further, about the actor's axes. */
  const lean = (b: Object3D, pitch: number, yaw: number) => {
    turned(b)
    b.getWorldQuaternion(q).premultiply(fromTurn)
      .premultiply(turn.setFromAxisAngle(axis.set(1, 0, 0), pitch))
      .premultiply(turn.setFromAxisAngle(axis.set(0, 1, 0), yaw))
    setWorldRotation(b, q.premultiply(actorTurn))
  }

  const count = Math.round(length * perSecond)
  const times: number[] = [], spots: number[] = []
  const turns = bones.map(() => [] as number[])
  for (let k = 0; k <= count; k++) {
    const t = (k / count) * length
    const working = t - down
    show(source, working < 0 ? stands * (1 - t / down) : working < work ? 0 : (stands * (working - work)) / up)
    const kneels = MathUtils.clamp((tall - at(hips).y) / (tall - low), 0, 1)
    const feet = legs.map((l) => ({ at: at(l.foot), turn: turned(l.foot) }))
    p.copy(at(hips)).add(offset).setY(at(hips).y - sink * kneels)
    // Breathing, and the weight following the hands.
    const hand = Math.floor(working / turnOfHand) % 2 ? 0 : 1
    const part = (working / turnOfHand) % 1
    const busy = smoothstep(working, -0.2, 0.8) * (1 - smoothstep(working, work - 0.6, work + 0.25))
    const out = working > 0 && working < work ? pickAt(part) : 0
    p.z -= 0.025 * out * busy
    hips.position.copy(hips.parent!.worldToLocal(p.applyMatrix4(actor)))
    model.updateMatrixWorld(true)
    const breath = Math.sin(t * 1.55)
    const bend = -busy * (0.1 + 0.17 * out) + 0.008 * breath
    const twist = busy * out * 0.16 * (hand ? 1 : -1)
    lean(spine, bend * 0.8, twist * 0.3)
    lean(spine1, bend * 0.7, twist * 0.4)
    lean(chest, bend * 0.6, twist * 0.5)
    lean(head, busy * (0.1 * out - 0.05), -twist * 0.4)

    legs.forEach((l, i) => {
      if (l === left) {
        p.copy(stand[0]!.at)
        q.copy(stand[0]!.turn)
        pole.set(-0.12, 0, -1)
      } else {
        const { at: foot, turn: sole } = feet[i]!
        p.copy(foot).add(offset).addScaledVector(strayed, 1 - kneels).addScaledVector(tucked, kneels)
        q.copy(stand[1]!.turn).slerp(sole, smoothstep(kneels, 0, 0.3))
        pole.set(0.16, 0, -1).lerp(kneeWay, kneels)
      }
      own.copy(q).premultiply(actorTurn)
      reach(l.hip, l.knee, l.foot, p.applyMatrix4(actor), pole.applyQuaternion(actorTurn))
      setWorldRotation(l.foot, own)
    })

    if (busy) legs.forEach((l, i) => {
      const s = l.side, picks = i === hand ? out : 0
      // Small movements of the fingers on the piece between the picks.
      const fuss = (1 - picks) * (1 - out * 0.7)
      from.copy(at(l.hand))
      p.set(
        0.03 + s * (0.075 + 0.075 * picks) + 0.012 * fuss * Math.sin(t * 5.1 + i * 2),
        (0.375 - 0.15 * picks) * height + 0.012 * fuss * Math.sin(t * 6.3 + i * 1.7),
        knee.z - (0.27 + 0.13 * picks) * height + 0.014 * fuss * Math.cos(t * 4.4 + i),
      )
      p.lerpVectors(from, p, busy)
      pole.set(s * 0.75, -0.55, 0.6)
      own.copy(turned(l.hand))
      reach(l.upper, l.lower, l.hand, p.applyMatrix4(actor), pole.applyQuaternion(actorTurn))
      by.set(-s * (0.5 - 0.42 * picks), -0.62 - 0.4 * picks, -0.62).normalize()
      bz.set(-s * (0.7 - 0.3 * picks), 0.05 - 0.25 * picks, 0.45 + 0.5 * picks)
      bz.addScaledVector(by, -bz.dot(by)).normalize()
      bx.crossVectors(by, bz)
      q.setFromRotationMatrix(basis.makeBasis(bx, by, bz)).multiply(palms[i]!)
      setWorldRotation(l.hand, own.slerp(q, busy).premultiply(actorTurn))
    })

    times.push(t)
    hips.position.toArray(spots, spots.length)
    bones.forEach((b, i) => {
      const list = turns[i]!, n = list.length
      q.copy(b.quaternion)
      // Neighbouring keys must take the short way round.
      if (n && q.x * list[n - 4]! + q.y * list[n - 3]! + q.z * list[n - 2]! + q.w * list[n - 1]! < 0)
        q.set(-q.x, -q.y, -q.z, -q.w)
      list.push(q.x, q.y, q.z, q.w)
    })
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(model)
  bones.forEach((b, i) => b.quaternion.copy(before[i]!))
  hips.position.copy(hipsBefore)
  model.updateMatrixWorld(true)
  return new AnimationClip('Kneel', length, [
    new VectorKeyframeTrack(hips.name + '.position', times, spots),
    ...bones.map((b, i) => new QuaternionKeyframeTrack(b.name + '.quaternion', times, turns[i]!)),
  ])
}

const made = new Map<string, AnimationClip | undefined>()
/** The clip for one model file, posed once and shared by everyone who wears it. */
export function groundWorkOf(file: string, model: Object3D, source: AnimationClip, ease: AnimationClip) {
  if (!made.has(file)) made.set(file, groundWork(model, source, ease))
  return made.get(file)
}
