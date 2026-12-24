// How people stand. The library idle swings the head and shoulders from side
// to side every other second, so everyone in a market looks startled. These
// clips are posed on each model's own skeleton instead: weight moves slowly
// from one leg to the other over feet that stay put, the chest breathes, and
// the arms hang, rest on the belt, fold or stroke a beard. They are ordinary
// clips, so the mixer blends them with walking and work.
import {
  AnimationClip,
  Matrix4,
  Quaternion,
  QuaternionKeyframeTrack,
  SkinnedMesh,
  Vector3,
  VectorKeyframeTrack,
  type Object3D,
} from 'three'
import { setWorldRotation } from './foot-ik.ts'
import { limbReach } from './limb-reach.ts'

export type Stance = 'ease' | 'belt' | 'folded' | 'behind' | 'clasped' | 'beard' | 'shade'

/** Seconds in one loop: a shift to each leg and two breaths. */
export const loop = 9
const keys = 36

/** What each trade does with its hands. Everyone comes back to `ease`. */
const habits: Record<string, readonly Stance[]> = {
  chieftain: ['belt', 'behind', 'beard'],
  'wise-woman': ['clasped', 'folded'],
  guard: ['belt', 'shade', 'behind'],
  smith: ['folded', 'belt', 'beard'],
  shipwright: ['belt', 'beard', 'folded'],
  fisherman: ['shade', 'belt', 'beard'],
  merchant: ['clasped', 'beard', 'belt'],
  'farmer-woman': ['clasped', 'shade', 'folded'],
  hunter: ['folded', 'shade', 'belt'],
  labourer: ['belt', 'folded'],
  goodwife: ['clasped', 'shade', 'folded'],
}

/** The stance to hold `seconds` into standing about; `seed` sets people apart. */
export function stanceAt(role: string, seconds: number, seed: number): Stance {
  const list = habits[role]
  if (!list) return 'ease'
  const span = 13 + 5 * frac(seed * 0.618)
  const turn = seconds / span + frac(seed * 0.371)
  // Let the hands fall for the last part of each turn before the next pose.
  if (frac(turn) > 0.72) return 'ease'
  return list[Math.floor(turn + seed) % list.length]!
}
const frac = (v: number) => v - Math.floor(v)

interface Body {
  /** How far the clothes reach in front of (-z) or behind a point. */
  front(x: number, y: number): number
  back(x: number, y: number): number
  side(y: number): number
  /** The tip of the nose. */
  nose: Vector3
}

/** Measures the clothed trunk in the model's rest pose, in actor space. */
function measure(skin: SkinnedMesh, actor: Matrix4, head: Vector3): Body {
  const count = skin.geometry.getAttribute('position').count
  const points: number[] = []
  const p = new Vector3(), nose = head.clone()
  for (let i = 0; i < count; i++) {
    skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld).applyMatrix4(actor)
    if (i % 3 === 0 && Math.abs(p.x) < 0.34) points.push(p.x, p.y, p.z)
    if (Math.abs(p.x - head.x) < 0.025 && p.y > head.y + 0.02 && p.y < head.y + 0.15 && p.z < nose.z) nose.copy(p)
  }
  const extent = (x: number, y: number, way: 1 | -1) => {
    let best = 0.09
    for (let i = 0; i < points.length; i += 3)
      if (Math.abs(points[i + 1]! - y) < 0.055 && Math.abs(points[i]! - x) < 0.06)
        best = Math.max(best, points[i + 2]! * way)
    return best * way
  }
  return {
    nose,
    front: (x, y) => extent(x, y, -1),
    back: (x, y) => extent(x, y, 1),
    side(y) {
      let best = 0.12
      for (let i = 0; i < points.length; i += 3)
        if (Math.abs(points[i + 1]! - y) < 0.05 && Math.abs(points[i + 2]!) < 0.1 && Math.abs(points[i]!) < 0.27)
          best = Math.max(best, Math.abs(points[i]!))
      return best
    },
  }
}

/**
 * How the modelled hand sits on its bone: the turn that takes y to the
 * fingers and z out of the palm. A hand with fingers has its bone along
 * itself (tools/rig-hands.ts). The others were fitted automatically, so that
 * the bone's own axes say little about where the thumb is.
 */
export function palmOf(skin: SkinnedMesh, hand: Object3D, side: number, right: Vector3) {
  if (hand.userData.palm) return new Quaternion(0, 1, 0, 0)
  const index = skin.geometry.getAttribute('skinIndex'), weight = skin.geometry.getAttribute('skinWeight')
  const bone = skin.skeleton.bones.indexOf(hand as (typeof skin.skeleton.bones)[number])
  const inside = hand.matrixWorld.clone().invert()
  const scale = hand.getWorldScale(new Vector3()).x
  const p = new Vector3(), points: Vector3[] = []
  for (let i = 0; i < index.count; i++) {
    let share = 0
    for (let k = 0; k < 4; k++) if (index.getComponent(i, k) === bone) share += weight.getComponent(i, k)
    if (share < 0.6) continue
    skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld).applyMatrix4(inside).multiplyScalar(scale)
    if (p.y > 0.04 && p.y < 0.16 && Math.hypot(p.x, p.z) < 0.12) points.push(p.clone())
  }
  if (points.length < 12) return new Quaternion()
  const mean = new Vector3()
  for (const q of points) mean.addScaledVector(q, 1 / points.length)
  // The hand is widest from the thumb to the little finger, and at rest the
  // palms turn toward the thighs.
  let xx = 0, xz = 0, zz = 0
  for (const q of points) {
    const x = q.x - mean.x, z = q.z - mean.z
    xx += x * x
    xz += x * z
    zz += z * z
  }
  const angle = 0.5 * Math.atan2(2 * xz, xx - zz)
  const fingers = new Vector3(0, 1, 0)
  const palm = new Vector3(-Math.sin(angle), 0, Math.cos(angle))
  const outward = palm.clone().applyQuaternion(hand.getWorldQuaternion(new Quaternion())).dot(right)
  if (outward * side > 0) palm.negate()
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3().crossVectors(fingers, palm), fingers, palm))
}

interface Hold {
  /** The wrist, the way the fingers point, the way the palm faces, the elbow. */
  at: Vector3
  fingers: Vector3
  palm: Vector3
  elbow: Vector3
  /** The bone the hand rests against. */
  rides: 'hips' | 'chest' | 'head'
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)

/** The joints these poses turn, or nothing for a skeleton without them. */
export function humanoid(model: Object3D) {
  const find = (name: string) => model.getObjectByName('mixamorig' + name)
  const trunk = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].map(find)
  const limbs = (['Left', 'Right'] as const).map((side) => ({
    side: side === 'Left' ? -1 : 1,
    hip: find(side + 'UpLeg'),
    knee: find(side + 'Leg'),
    foot: find(side + 'Foot'),
    shoulder: find(side + 'Shoulder'),
    upper: find(side + 'Arm'),
    lower: find(side + 'ForeArm'),
    hand: find(side + 'Hand'),
  }))
  const skin = model.getObjectByProperty('isSkinnedMesh', true)
  if (!(skin instanceof SkinnedMesh) || trunk.some((b) => !b)) return
  if (limbs.some((l) => Object.values(l).some((b) => b === undefined))) return
  const legs = limbs as { side: number; hip: Object3D; knee: Object3D; foot: Object3D
    shoulder: Object3D; upper: Object3D; lower: Object3D; hand: Object3D }[]
  const bones = [...(trunk as Object3D[]), ...legs.flatMap((l) =>
    [l.hip, l.knee, l.foot, l.shoulder, l.upper, l.lower, l.hand])]
  return { trunk: trunk as Object3D[], legs, bones, skin }
}

/**
 * Poses `model` from its rest pose and returns the clips by stance, or
 * nothing for a skeleton it does not know. The model is left as it was found.
 * Points below are in the actor's axes: right is +x, up +y and ahead -z.
 */
export function stances(model: Object3D): Map<Stance, AnimationClip> | undefined {
  const joints = humanoid(model)
  if (!joints) return
  const { trunk, legs, bones, skin } = joints
  const [hips, spine, spine1, chest, neck, head] = trunk
  const before = bones.map((b) => b.quaternion.clone())
  const hipsBefore = hips!.position.clone()

  model.updateWorldMatrix(true, false)
  // Only this call also places the skin: without it a model that has just
  // been loaded has no hands to measure, and stands with its palms turned out.
  model.updateMatrixWorld(true)
  // The models face +z.
  const actor = model.matrixWorld.clone().multiply(new Matrix4().makeRotationY(Math.PI))
  const toActor = actor.clone().invert()
  const actorTurn = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(actor))
  const at = (b: Object3D) => b.getWorldPosition(new Vector3()).applyMatrix4(toActor)
  const turned = (b: Object3D) => b.getWorldQuaternion(new Quaternion()).premultiply(actorTurn.clone().invert())
  const body = measure(skin, toActor, at(head!))
  const rest = new Map(bones.map((b) => [b, { at: at(b), turn: turned(b) }]))
  const height = rest.get(head!)!.at.y / 1.55
  const beltLine = rest.get(spine!)!.at.y + 0.42 * (rest.get(spine1!)!.at.y - rest.get(spine!)!.at.y)
  const reach = limbReach()

  // Turns the hand's own axes to (thumb side, fingers, palm).
  const palms = legs.map((l) => palmOf(skin, l.hand, l.side, v(1, 0, 0).applyQuaternion(actorTurn)).invert())

  const hang = (i: number): Hold => {
    const l = legs[i]!, s = l.side
    const shoulder = rest.get(l.upper)!.at
    const length = shoulder.distanceTo(rest.get(l.lower)!.at) + rest.get(l.lower)!.at.distanceTo(rest.get(l.hand)!.at)
    const y = shoulder.y - length * 0.965
    return {
      at: v(s * Math.max(Math.abs(shoulder.x) + 0.055, body.side(y) + 0.045), y, -0.045),
      fingers: v(-s * 0.06, -1, -0.16),
      palm: v(-s, 0, 0.42),
      elbow: v(s * 0.45, -0.1, 1),
      rides: 'chest',
    }
  }
  const onBelt = (i: number): Hold => {
    const s = legs[i]!.side, x = 0.155 * height
    return {
      at: v(s * (x + 0.045), beltLine + 0.02, body.front(s * x, beltLine) - 0.012),
      fingers: v(-s * 0.72, -0.62, -0.05),
      palm: v(s * 0.1, 0.1, 1),
      elbow: v(s, -0.25, 0.75),
      rides: 'hips',
    }
  }
  // As far over to the other side as the wrist goes with the elbow still
  // beside the ribs; how far that is depends on the length of the arms.
  const across = (i: number, y: number, z: number) => {
    const { side, upper, lower, hand } = legs[i]!, from = rest.get(upper)!.at
    const u = from.distanceTo(rest.get(lower)!.at), w = rest.get(lower)!.at.distanceTo(rest.get(hand)!.at)
    const wrist = v(-side * 0.1, y, z), way = v(0, 0, 0), out = v(0, 0, 0)
    for (; side * wrist.x < 0.1; wrist.x += side * 0.005) {
      way.subVectors(wrist, from)
      const d = Math.min(way.length(), (u + w) * 0.995), along = (u * u - w * w + d * d) / (2 * d)
      way.normalize()
      out.set(side * 0.75, -1, 0.15)
      out.addScaledVector(way, -out.dot(way)).normalize()
      if (side * (from.x + way.x * along + out.x * Math.sqrt(Math.max(0, u * u - along * along))) > Math.abs(from.x) * 0.93) break
    }
    return wrist
  }
  const holds: Record<Stance, () => [Hold, Hold]> = {
    ease: () => [hang(0), hang(1)],
    belt: () => [onBelt(0), onBelt(1)],
    clasped: () => [0, 1].map((i): Hold => {
      const s = legs[i]!.side, y = beltLine - 0.1 * height
      return {
        at: v(s * 0.085, y + (s > 0 ? 0.012 : -0.012), Math.min(body.front(0, y), body.front(s * 0.09, y)) - (s > 0 ? 0.062 : 0.035)),
        fingers: v(-s * 0.82, -0.52, -0.02),
        palm: v(0, 0.05, 1),
        elbow: v(s * 0.8, -0.5, 0.8),
        rides: 'hips',
      }
    }) as [Hold, Hold],
    behind: () => [0, 1].map((i): Hold => {
      const s = legs[i]!.side, y = beltLine - 0.05 * height
      return {
        at: v(s * 0.075, y, body.back(s * 0.06, y) + (s > 0 ? 0.075 : 0.045)),
        fingers: v(-s * 0.7, -0.7, 0),
        palm: v(0, 0.1, 1),
        elbow: v(s, 0, 0.5),
        rides: 'hips',
      }
    }) as [Hold, Hold],
    folded: () => {
      const y = rest.get(chest!)!.at.y - 0.085 * height
      const front = Math.min(body.front(0, y), body.front(0.1, y), body.front(-0.1, y))
      return [
        { at: across(0, y + 0.02, front - 0.068), fingers: v(0.9, -0.04, 0.42), palm: v(-0.42, 0.2, 0.9), elbow: v(-0.75, -1, 0.15), rides: 'chest' },
        { at: across(1, y - 0.03, front - 0.022), fingers: v(-0.95, 0.12, 0.24), palm: v(0.24, 0.1, 0.96), elbow: v(0.75, -1, 0.15), rides: 'chest' },
      ]
    },
    beard: () => {
      const face = rest.get(head!)!.at
      const y = beltLine + 0.13 * height, front = Math.min(body.front(0, y), body.front(0.12, y))
      return [
        { at: v(0.05, y, front - 0.05), fingers: v(0.95, 0.05, -0.15), palm: v(0, 0.35, 1), elbow: v(-0.8, -0.8, 0.5), rides: 'chest' },
        { at: v(0.09, face.y - 0.215 * height, face.z - 0.165), fingers: v(-0.62, 0.78, 0.05), palm: v(-0.2, 0.3, 1), elbow: v(0.45, -1, -0.1), rides: 'head' },
      ]
    },
    shade: () => {
      return [hang(0), {
        // The edge of the hand at the brow.
        at: v(0.185, body.nose.y + 0.064 * height, body.nose.z - 0.01),
        fingers: v(-0.95, 0.2, -0.22), palm: v(-0.2, -0.95, 0.12), elbow: v(1, -0.55, -0.1), rides: 'head',
      }]
    },
  }
  const ridden = { hips: hips!, chest: chest!, head: head! }

  const q = new Quaternion(), turn = new Quaternion(), p = new Vector3(), pole = new Vector3()
  const basis = new Matrix4(), bx = new Vector3(), by = new Vector3(), bz = new Vector3()
  /** Turns a bone from its rest by pitch, yaw and roll about the actor's axes. */
  const lean = (b: Object3D, pitch: number, yaw: number, roll: number) => {
    q.setFromAxisAngle(bx.set(1, 0, 0), pitch)
      .premultiply(turn.setFromAxisAngle(bz.set(0, 0, 1), roll))
      .premultiply(turn.setFromAxisAngle(by.set(0, 1, 0), yaw))
      .multiply(rest.get(b)!.turn)
    setWorldRotation(b, q.premultiply(actorTurn))
  }
  const hipsParent = hips!.parent!
  const place = (target: Vector3) =>
    hips!.position.copy(hipsParent.worldToLocal(target.applyMatrix4(actor)))

  const clips = new Map<Stance, AnimationClip>()
  for (const stance of Object.keys(holds) as Stance[]) {
    const grips = holds[stance]()
    const times: number[] = []
    const turns = bones.map(() => [] as number[])
    const spots: number[] = []
    for (let k = 0; k <= keys; k++) {
      const t = (k / keys) * loop, round = (k / keys) * Math.PI * 2
      // Rest on one leg, move over, rest on the other.
      const shift = Math.tanh(2.1 * Math.sin(round)) / Math.tanh(2.1)
      const breath = Math.sin(round * 2 + 0.7)
      const drift = Math.sin(round + 1.9)
      bones.forEach((b, i) => b.quaternion.copy(before[i]!))
      place(p.copy(rest.get(hips!)!.at).add(bx.set(0.034 * shift, -0.017 - 0.004 * shift * shift, 0.006 * drift).multiplyScalar(height)))
      model.updateMatrixWorld(true)
      // The hip over the straight leg stands higher; the spine levels out.
      lean(hips!, 0, 0.045 * shift, 0.042 * shift)
      lean(spine!, -0.012, 0.03 * shift, 0.012 * shift)
      lean(spine1!, -0.006 + 0.006 * breath, 0.012 * drift, -0.012 * shift)
      lean(chest!, 0.004 + 0.014 * breath, 0.02 * drift, -0.026 * shift)
      const chin = stance === 'beard' ? -0.09 : stance === 'shade' ? 0.05 : -0.02
      lean(neck!, 0.4 * chin, 0.035 * drift, -0.008 * shift)
      lean(head!, chin - 0.006 * breath, 0.075 * drift, 0.02 * drift)
      for (const { side, hip, knee, foot } of legs) {
        // Toes a little out, one foot slightly ahead of the other.
        const heel = rest.get(foot)!
        p.copy(heel.at).add(bx.set(-side * 0.032, 0, side * 0.045)).applyMatrix4(actor)
        pole.set(side * 0.16, 0, -1).applyQuaternion(actorTurn)
        q.setFromAxisAngle(by.set(0, 1, 0), -side * 0.13).multiply(heel.turn).premultiply(actorTurn)
        const flat = q.clone()
        reach(hip, knee, foot, p, pole)
        setWorldRotation(foot, flat)
      }
      legs.forEach(({ side, shoulder, upper, lower, hand }, i) => {
        const hold = grips[i]!
        // Breathing and folded arms lift the collarbones.
        const lift = (stance === 'ease' || stance === 'behind' ? -0.03 : 0) + 0.012 * breath
        shoulder.getWorldQuaternion(q)
        turn.setFromAxisAngle(bz.set(0, 0, 1).applyQuaternion(actorTurn), side * lift)
        setWorldRotation(shoulder, q.premultiply(turn))
        // Carry the hold along with the bone it rests against.
        const base = ridden[hold.rides], home = rest.get(base)!
        base.getWorldQuaternion(turn).multiply(home.turn.clone().invert())
        p.copy(hold.at).sub(home.at).applyQuaternion(turn).add(base.getWorldPosition(bx))
        if (stance === 'ease' || (stance === 'shade' && i === 0)) {
          // Loose arms lag behind the sway.
          p.x += 0.006 * Math.sin(round + 0.8)
          p.z += 0.01 * Math.sin(round * 2 - 0.6 + side)
        } else if (stance === 'beard' && i === 1) p.y += 0.018 * Math.max(0, Math.sin(round * 3))
        pole.copy(hold.elbow).applyQuaternion(turn)
        reach(upper, lower, hand, p, pole)
        by.copy(hold.fingers).normalize()
        bz.copy(hold.palm).addScaledVector(by, -hold.palm.dot(by)).normalize()
        bx.crossVectors(by, bz)
        q.setFromRotationMatrix(basis.makeBasis(bx, by, bz)).multiply(palms[i]!)
        setWorldRotation(hand, q.premultiply(turn))
      })
      times.push(t)
      p.copy(hips!.position).toArray(spots, spots.length)
      bones.forEach((b, i) => {
        const list = turns[i]!, n = list.length
        q.copy(b.quaternion)
        // Neighbouring keys must take the short way round.
        if (n && q.x * list[n - 4]! + q.y * list[n - 3]! + q.z * list[n - 2]! + q.w * list[n - 1]! < 0)
          q.set(-q.x, -q.y, -q.z, -q.w)
        list.push(q.x, q.y, q.z, q.w)
      })
    }
    clips.set(stance, new AnimationClip(stance === 'ease' ? 'Idle' : 'Idle:' + stance, loop, [
      new VectorKeyframeTrack(hips!.name + '.position', times, spots),
      ...bones.map((b, i) => new QuaternionKeyframeTrack(b.name + '.quaternion', times, turns[i]!)),
    ]))
  }
  bones.forEach((b, i) => b.quaternion.copy(before[i]!))
  hips!.position.copy(hipsBefore)
  model.updateMatrixWorld(true)
  return clips
}

const made = new Map<string, Map<Stance, AnimationClip> | undefined>()
/** The clips for one model file, posed once and shared by everyone who wears it. */
export function stancesOf(file: string, model: Object3D) {
  if (!made.has(file)) made.set(file, stances(model))
  return made.get(file)
}

/** The model's clips with its restless idle replaced. */
export function settled(file: string, model: Object3D, clips: readonly AnimationClip[]) {
  const ease = stancesOf(file, model)?.get('ease')
  return ease ? [ease, ...clips.filter((c) => c.name !== 'Idle')] : [...clips]
}
