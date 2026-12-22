// Puts a skeleton through the strokes in stroke-poses.ts: hips, spine, both
// arms and the legs, over whatever clip plays underneath. The eyes stay on
// the opponent, a planted foot stays where it is in the world while the body
// moves over it, and the wrist gives no more than a wrist does: the weapon
// slants across the palm as the arm stretches, and the elbow finds its place.
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three'
import { setWorldRotation, solveTwoBone } from './foot-ik.ts'
import { channel as at, channels, footing, forBoth, strokePose, type StrokePose } from './stroke-poses.ts'

/** How a weapon lies in the right hand, in the hand bone's own frame. */
export interface Hold {
  /** Along the haft from the fist to the head, and where the edge faces. */
  haft: Vector3
  edge: Vector3
  /** The turn that puts a model there: along its own y, the edge at −z. */
  mount: Quaternion
  /** Set when the weapon is part of the hand and cannot slant in it. */
  fixed?: boolean
}

/** The game's own items: across the palm, the edge out over the knuckles. */
export const itemHold: Hold = {
  haft: new Vector3(-1, 0, 0),
  edge: new Vector3(0, 1, 0),
  mount: new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2, 'ZYX')),
}
/** The middle of the closed fist in the hand's frame, in metres. */
const palm = new Vector3(0, 0.102, -0.035)

/** The joints' hinges in the frames of the upper and the lower bone. */
interface Hinges {
  arms: readonly (readonly [Vector3, Vector3])[]
  legs: readonly (readonly [Vector3, Vector3])[]
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize()
// Left and right, measured over every clip of each skeleton.
const hinges: Hinges = {
  arms: [[v(0.8, 0, -0.55), v(0.9, 0, -0.3)], [v(0.84, 0, 0.5), v(0.9, 0, 0.35)]],
  legs: [[v(0.97, 0, 0.22), v(0.98, 0, 0.17)], [v(0.97, 0, -0.24), v(0.98, 0, -0.16)]],
}
const frostfangHinges: Hinges = {
  arms: [[v(0.65, 0, 0.73), v(-0.13, 0, 0.91)], [v(0.32, 0, -0.93), v(0.24, 0, -0.96)]],
  legs: [[v(-1, 0, 0), v(-1, 0, 0)], [v(-0.98, 0, 0.19), v(-0.98, 0, 0.17)]],
}

/** What to show. */
export interface Shown {
  /** Each covers those before it by its weight. */
  layers: readonly { id: StrokePose; time: number; weight: number }[]
  /** The stroke whose step is taken, told anew by its number. */
  step?: { id: StrokePose; time: number; count: number }
  /** Both hands on the haft, the left one in front. */
  both?: boolean
  /** The free hand is told too (nothing is held in it). */
  freeHand?: boolean
  /** 0–1: lower, for low prey. */
  dip?: number
  /** 0–1: the body gives as the blow meets something. */
  give?: number
  /** Turned to a side, in radians to the left. */
  aside?: number
  /** 0–1: what the clips keep, for a body that is struck. */
  yields?: number
}

const deg = MathUtils.DEG2RAD
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)
const m = new Matrix4(), side = new Vector3(), deep = new Vector3()

/** The turn of a body part whose own right and up are `x` and `y`. */
function frame(x: Vector3, y: Vector3, out: Quaternion) {
  side.copy(x).addScaledVector(y, -x.dot(y)).normalize()
  deep.crossVectors(side, y)
  return out.setFromRotationMatrix(m.makeBasis(side, y, deep))
}

/**
 * With the left hand in front a cut comes from the left shoulder: told the
 * other way round. The thrusts for two hands are told as they are.
 */
const mirror = ({ both }: Shown, id: StrokePose) => !!both && !forBoth(id)

const spineParts = ['Spine', 'Spine1', 'Spine2'] as const
/** Behind the front foot and across, in metres for the traveller. */
const stance = { lead: [0.12, 0.34], rear: [0.15, -0.3] } as const

export type FightBody = ReturnType<typeof fightBody>

/** `root` faces −z; `model` in it is the figure, which faces +z in its file. */
export function fightBody(root: Object3D, model: Object3D, hold: Hold = itemHold, twin = false) {
  let skin: SkinnedMesh | undefined
  model.traverse((node) => { if ((node as SkinnedMesh).isSkinnedMesh) skin ??= node as SkinnedMesh })
  const bone = (name: string) => (model.getObjectByName('mixamorig' + name) ?? model.getObjectByName(name))!
  const names = ['Hips', ...spineParts, 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
    'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']
  const moved = names.map(bone)
  /** So many of them are the trunk and the head; then the arms, then the legs. */
  const trunk = 6
  if (!skin || moved.some((b) => !b)) throw new Error('A fighter needs the whole skeleton')
  const hinge = twin ? frostfangHinges : hinges

  // The pose the figure was bound in, seen as the root sees it: x to the
  // right and −z ahead. It tells how every bone lies when standing straight.
  const bones = skin.skeleton.bones, inverses = skin.skeleton.boneInverses
  const turned = new Quaternion().setFromAxisAngle(Y, Math.PI)
  const bind = (name: string) => {
    const p = new Vector3(), q = new Quaternion(), s = new Vector3()
    new Matrix4().copy(inverses[bones.indexOf(bone(name) as (typeof bones)[number])]!).invert().decompose(p, q, s)
    return { p: p.applyQuaternion(turned), q: q.premultiply(turned) }
  }
  const from = new Vector3()
  const across = (l: string, r: string) => bind(r).p.sub(bind(l).p).normalize()
  const hipLine = across('LeftUpLeg', 'RightUpLeg'), shoulderLine = across('LeftArm', 'RightArm')
  const upward = (a: string, b: string) => bind(b).p.sub(bind(a).p).normalize()
  const own = (name: string, x: Vector3, y: Vector3) => frame(x, y, new Quaternion()).invert().multiply(bind(name).q)
  const straight = {
    Hips: own('Hips', hipLine, upward('Hips', 'Spine')),
    Spine: own('Spine', hipLine.clone().lerp(shoulderLine, 0.33), upward('Spine', 'Spine1')),
    Spine1: own('Spine1', hipLine.clone().lerp(shoulderLine, 0.66), upward('Spine1', 'Spine2')),
    Spine2: own('Spine2', shoulderLine, upward('Spine2', 'Neck')),
  }
  // A head is modelled upright and looking ahead, whatever the neck does.
  const face = bone('headfront') ? upward('Head', 'headfront') : undefined
  const headUp = Y.clone()
  const headAcross = face ? new Vector3().crossVectors(face, headUp).normalize() : shoulderLine
  const headOwn = own('Head', headAcross, headUp), neckOwn = own('Neck', shoulderLine, upward('Neck', 'Head'))
  const feet = (['Left', 'Right'] as const).map((s, i) => {
    const toe = upward(s + 'Foot', s + 'ToeBase').setY(0).normalize()
    return {
      side: i ? 1 : -1,
      upper: bone(s + 'UpLeg'), lower: bone(s + 'Leg'), end: bone(s + 'Foot'), toe: bone(s + 'ToeBase'),
      own: own(s + 'Foot', new Vector3().crossVectors(toe, Y).normalize(), Y),
      /** Where the clip has it: the ankle, the foot's turn and the knee's side. */
      clip: new Vector3(), clipTurn: new Quaternion(), clipKnee: new Vector3(),
      /** Where the ankle is in the world, and which way the toes point. */
      at: new Vector3(), yaw: 0,
      start: new Vector3(), startYaw: 0,
      step: 1, begun: 0, lasts: 0.2,
    }
  })
  const arms = (['Left', 'Right'] as const).map((s, i) => ({
    side: i ? 1 : -1, collar: bone(s + 'Shoulder'), upper: bone(s + 'Arm'), lower: bone(s + 'ForeArm'), end: bone(s + 'Hand'),
    own: own(s + 'Shoulder', shoulderLine, upward('Spine2', 'Neck')),
    /** Which way the fingers go round a haft held in both hands. */
    knuckles: new Vector3(),
  }))
  const hips = bone('Hips'), spine = spineParts.map(bone), neck = bone('Neck'), head = bone('Head')

  // Sizes, once the figure stands in the root.
  const size = { leg: 0, arm: 0, drop: 0, ankle: 0, scale: 1, palm: 1 }
  function measure() {
    if (size.leg) return
    root.updateWorldMatrix(true, true)
    const long = (a: Object3D, b: Object3D) => a.getWorldPosition(new Vector3()).distanceTo(b.getWorldPosition(new Vector3()))
    size.leg = long(feet[0]!.upper, feet[0]!.lower) + long(feet[0]!.lower, feet[0]!.end)
    size.arm = long(arms[1]!.upper, arms[1]!.lower) + long(arms[1]!.lower, arms[1]!.end)
    const unitLength = long(feet[0]!.upper, feet[0]!.lower) / bind('LeftUpLeg').p.distanceTo(bind('LeftLeg').p)
    size.drop = Math.abs(bind('Hips').p.y - (bind('LeftUpLeg').p.y + bind('RightUpLeg').p.y) / 2) * unitLength
    size.ankle = Math.max(0.06, (bind('LeftFoot').p.y - bind('LeftToeBase').p.y) * unitLength + 0.03)
    size.scale = size.arm / 0.562
  }

  const saved = moved.map(() => new Quaternion()), savedHips = new Vector3()
  let applied = false
  const now = new Array<number>(channels).fill(0), before = new Array<number>(channels).fill(0)
  let count = -1, shown = 0, first = 0
  const stands = new Vector3()
  /** The weapon in the right hand's frame, along its own y with the edge at −z. */
  const lies = new Quaternion().copy(hold.mount)
  const rootQ = new Quaternion(), rootAt = new Vector3()
  const facing = new Quaternion(), pelvisQ = new Quaternion(), chestQ = new Quaternion(), headQ = new Quaternion()
  const q = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), handQ = new Quaternion(), foreQ = new Quaternion()
  const euler = new Euler()
  const middle = new Vector3(), shoulder = new Vector3(), target = new Vector3(), wrist = new Vector3()
  const along = new Vector3(), out = new Vector3(), joint = new Vector3(), pole = new Vector3()
  const a1 = new Vector3(), a2 = new Vector3(), hingeAt = new Vector3()
  const point = new Vector3(), edge = new Vector3(), fist = new Vector3(), knuckles = new Vector3()

  /** A turn told from the root: to the left, forward and to the right. */
  const lean = (yaw: number, forward: number, over: number, to: Quaternion) =>
    to.setFromEuler(euler.set(-forward * deg, 0, -over * deg, 'XYZ')).multiply(q.setFromAxisAngle(Y, yaw * deg))
  const place = (b: Object3D, turn: Quaternion, rest: Quaternion) =>
    setWorldRotation(b, qa.copy(rootQ).multiply(turn).multiply(rest))
  /** A stroke's moment, always with the right fist told. */
  function tell(s: Shown, id: StrokePose, time: number, p: number[]) {
    const other = mirror(s, id)
    strokePose(id, time, p, other)
    // Told the other way round it was the left fist, in front of it.
    if (other) for (let i = 0; i < 3; i++) p[at.fist + i]! -= p[at.point + i]! * p[at.apart]!
    return p
  }
  const read = (p: number[], c: number, to: Vector3) => to.set(p[c]!, p[c + 1]!, -p[c + 2]!)

  /** Bends a limb from where it hangs so that it ends at `to`; the joint goes toward `pole`. */
  function bendTo(upper: Object3D, lower: Object3D, end: Object3D, to: Vector3, toward: Vector3, [h1, h2]: readonly [Vector3, Vector3]) {
    upper.getWorldPosition(from)
    const l1 = from.distanceTo(lower.getWorldPosition(joint)), l2 = joint.distanceTo(end.getWorldPosition(a1))
    along.copy(to).sub(from)
    const d = MathUtils.clamp(along.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998)
    along.normalize()
    out.copy(toward).addScaledVector(along, -toward.dot(along)).normalize()
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
    joint.copy(from).addScaledVector(along, a).addScaledVector(out, h)
    hingeAt.crossVectors(out, along).normalize()
    a1.copy(joint).sub(from).normalize()
    a2.copy(from).addScaledVector(along, d).sub(joint).normalize()
    const turn = (line: Vector3, own: Vector3) => {
      m.makeBasis(own, Y, side.crossVectors(own, Y))
      qb.setFromRotationMatrix(m).invert()
      m.makeBasis(hingeAt, line, side.crossVectors(hingeAt, line))
      return qa.setFromRotationMatrix(m).multiply(qb)
    }
    setWorldRotation(upper, turn(a1, h1))
    setWorldRotation(lower, turn(a2, h2))
    return a2
  }

  function restore() {
    if (!applied) return
    moved.forEach((b, i) => b.quaternion.copy(saved[i]!))
    hips.position.copy(savedHips)
    applied = false
  }

  /** Where a foot belongs, from the root and which one is in front. */
  function home(i: number, front: number, to: Vector3) {
    const [x, z] = i === front ? stance.lead : stance.rear
    return to.set(feet[i]!.side * x * size.scale, 0, -z * size.scale).applyQuaternion(rootQ).add(rootAt)
  }
  const toes = (i: number, front: number) => facing.y + (i === front ? 0.05 : 0.75) * -feet[i]!.side

  let front = 1, plan: { foot: number; from: number; to: number } | undefined
  function walk(dt: number, s: Shown, floor: (x: number, z: number) => number) {
    if (s.step && s.step.count !== count) {
      count = s.step.count
      const told = footing(s.step.id, mirror(s, s.step.id))
      plan = told && { foot: told.foot === 'right' ? 1 : 0, from: told.from, to: told.to }
    }
    if (!s.step) plan = undefined
    if (plan && s.step!.time >= plan.from) {
      const foot = feet[plan.foot]!
      front = plan.foot
      foot.start.copy(foot.at)
      foot.startYaw = foot.yaw
      foot.step = 0
      foot.lasts = plan.to - plan.from
      plan = undefined
    }
    feet.forEach((foot, i) => {
      home(i, front, target)
      const other = feet[1 - i]!
      if (foot.step >= 1 && !plan && other.step >= 0.75) {
        // Left behind by the body: a short step after it.
        const off = Math.hypot(foot.at.x - target.x, foot.at.z - target.z)
        const twist = Math.abs(Math.atan2(Math.sin(toes(i, front) - foot.yaw), Math.cos(toes(i, front) - foot.yaw)))
        if (off > 0.17 * size.scale || twist > 0.6) {
          foot.start.copy(foot.at)
          foot.startYaw = foot.yaw
          foot.step = 0
          foot.lasts = 0.2
        }
      }
      if (foot.step < 1) {
        foot.step = Math.min(1, foot.step + dt / foot.lasts)
        const u = MathUtils.smootherstep(foot.step, 0, 1)
        foot.at.lerpVectors(foot.start, target, u)
        foot.yaw = foot.startYaw + Math.atan2(Math.sin(toes(i, front) - foot.startYaw), Math.cos(toes(i, front) - foot.startYaw)) * u
      }
    })
    feet.forEach((foot) => {
      const lift = foot.step < 1 ? Math.sin(Math.PI * foot.step) * 0.09 * size.scale : 0
      foot.at.y = floor(foot.at.x, foot.at.z) + size.ankle + lift
    })
  }

  /** Stands the feet where the clip has them, as a fight begins. */
  function stand() {
    feet.forEach((foot) => {
      foot.end.getWorldPosition(foot.at)
      foot.toe.getWorldPosition(a1).sub(foot.at)
      foot.yaw = Math.atan2(-a1.x, -a1.z)
      foot.step = 1
    })
    const ahead = (i: number) => a1.copy(feet[i]!.at).sub(rootAt).applyQuaternion(q.copy(rootQ).invert()).z
    front = ahead(1) < ahead(0) ? 1 : 0
  }

  /**
   * After the clips have posed the figure. Returns how much of the pose is
   * the stroke's; `lies` is then how the weapon lies in the right hand.
   */
  function update(dt: number, s: Shown | undefined, floor: (x: number, z: number) => number) {
    let left = 1
    for (const { weight } of s?.layers ?? []) left *= 1 - weight
    const share = (1 - left) * (1 - (s?.yields ?? 0))
    if (!s || share < 0.001) {
      shown = 0
      count = -1
      return 0
    }
    measure()
    moved.forEach((b, i) => saved[i]!.copy(b.quaternion))
    savedHips.copy(hips.position)
    applied = true
    root.updateWorldMatrix(true, true)
    root.getWorldQuaternion(rootQ)
    root.getWorldPosition(rootAt)
    // Only the yaw of the root, as a plain number for the feet.
    facing.y = Math.atan2(2 * (rootQ.w * rootQ.y + rootQ.x * rootQ.z), 1 - 2 * (rootQ.y ** 2 + rootQ.z ** 2))
    for (const foot of feet) {
      foot.upper.getWorldPosition(from)
      foot.end.getWorldPosition(foot.clip)
      foot.end.getWorldQuaternion(foot.clipTurn)
      foot.lower.getWorldPosition(foot.clipKnee).sub(a1.copy(from).lerp(foot.clip, 0.5)).normalize()
    }
    if (!shown) {
      stand()
      for (const arm of arms) arm.knuckles.set(0, 0, 0)
      last.set(0, 0, 0)
    }
    shown = share
    walk(dt, s, floor)
    if (share > 0.98) first = Number(feet[1]!.at.distanceToSquared(feet[1]!.clip) > feet[0]!.at.distanceToSquared(feet[0]!.clip))

    const p = now
    let over = 1
    for (const { id, time, weight } of s.layers) {
      if (!weight) continue
      over *= 1 - weight
      const u = weight / (1 - over)
      tell(s, id, time, before)
      for (let c = 0; c < channels; c++) p[c] = u >= 1 ? before[c]! : p[c]! + (before[c]! - p[c]!) * u
    }
    if (s.aside) {
      p[at.chest]! += 24 * s.aside
      const cos = Math.cos(s.aside * 0.6), sin = Math.sin(s.aside * 0.6)
      for (const c of [at.fist, at.point, at.edge]) {
        const [x, z] = [p[c]!, p[c + 2]!]
        p[c] = x * cos - z * sin
        p[c + 2] = x * sin + z * cos
      }
    }
    const k = size.scale, low = s.dip ?? 0, give = s.give ?? 0
    p[at.lean]! -= 5 * give
    p[at.fist + 1]! += 0.04 * give
    p[at.fist + 2]! -= 0.07 * give

    // Hips and spine.
    const height = size.leg + size.drop + size.ankle - 0.01
    lean(p[at.turn]!, p[at.lean]! * 0.4 + 14 * low, p[at.side]! * 0.4, pelvisQ)
    lean(p[at.chest]!, p[at.lean]! + 22 * low, p[at.side]!, chestQ)
    place(hips, pelvisQ, straight.Hips)
    target.set(p[at.hips]! * k, height + (p[at.hips + 1]! - 0.2 * low + p[at.air]!) * k, -(p[at.hips + 2]! + 0.05 * low) * k)
    // Over the feet, wherever they are.
    target.applyQuaternion(rootQ).add(rootAt)
    hips.parent!.worldToLocal(target)
    hips.position.copy(target)
    hips.updateMatrixWorld(true)
    spine.forEach((b, i) => {
      qb.copy(pelvisQ).slerp(chestQ, [0.35, 0.7, 1][i]!)
      place(b, qb, straight[spineParts[i]!])
    })
    // The eyes on the opponent, as far as the neck turns.
    const away = MathUtils.clamp(-p[at.chest]!, -68, 68)
    lean(p[at.chest]! + away, p[at.lean]! * 0.35 + 8 * low, 0, headQ)
    place(neck, qb.copy(chestQ).slerp(headQ, 0.45), neckOwn)
    place(head, headQ, headOwn)
    // Fading in or out, the limbs reach from where the body is on the way.
    const fades = share < 0.999
    if (fades) {
      for (let i = 0; i < trunk; i++) moved[i]!.quaternion.copy(q.copy(saved[i]!).slerp(moved[i]!.quaternion, share))
      hips.position.lerpVectors(savedHips, hips.position, share)
      hips.updateMatrixWorld(true)
    }

    // The arms. Both fists are told from the middle of the shoulders.
    for (const arm of arms) {
      place(arm.collar, chestQ, arm.own)
    }
    middle.copy(arms[0]!.upper.getWorldPosition(a1)).add(arms[1]!.upper.getWorldPosition(a2)).multiplyScalar(0.5)
    read(p, at.point, point).normalize()
    read(p, at.edge, edge)
    edge.addScaledVector(point, -edge.dot(point)).normalize()
    point.applyQuaternion(rootQ)
    edge.applyQuaternion(rootQ)
    read(p, at.fist, fist).multiplyScalar(k)
    // A little lower for prey, with the arms.
    fist.y -= 0.1 * low
    fist.applyQuaternion(rootQ).add(middle)
    if (s.both) bothArms(fist, p[at.apart]! * k)
    else weaponArm(arms[1]!, fist, p[at.lead]!)
    m.makeBasis(side.crossVectors(edge, point), point, a1.copy(edge).negate())
    lies.copy(arms[1]!.end.getWorldQuaternion(qb)).invert().multiply(qa.setFromRotationMatrix(m))
    if (s.freeHand && !s.both) {
      const arm = arms[0]!
      read(p, at.free, target).multiplyScalar(k).applyQuaternion(rootQ).add(middle)
      shrug(arm, target)
      pole.set(-0.75, -0.62, 0.35).applyQuaternion(rootQ)
      arm.end.getWorldQuaternion(handQ)
      const line = bendTo(arm.upper, arm.lower, arm.end, target, pole, hinge.arms[0]!)
      // An easy hand, in line with the forearm.
      arm.lower.getWorldQuaternion(foreQ)
      a1.copy(Y).applyQuaternion(foreQ)
      setWorldRotation(arm.end, qa.setFromUnitVectors(a1, line).multiply(foreQ))
    }

    if (fades) {
      for (let i = trunk; i < trunk + 8; i++) moved[i]!.quaternion.copy(q.copy(saved[i]!).slerp(moved[i]!.quaternion, share))
      hips.updateMatrixWorld(true)
      if (s.both) keepHold(share)
    }

    // The legs, from the hips to where the feet stand.
    feet.forEach((foot, i) => {
      // Back to the clip one foot after the other, with a small step.
      const mine = !fades ? 1 : i === first ? MathUtils.smoothstep(share, 0.45, 1) : MathUtils.smoothstep(share, 0, 0.55)
      stands.lerpVectors(foot.clip, foot.at, mine)
      stands.y += p[at.air]! * k * share + Math.min(0.09, foot.clip.distanceTo(foot.at) * 0.35) * Math.sin(Math.PI * mine)
      foot.upper.getWorldPosition(from)
      // A leg at full stretch comes up on the toes.
      const reach = size.leg * 0.992, toeLong = 0.13 * k
      const ahead = qb.setFromAxisAngle(Y, foot.yaw)
      const raised = (heel: number) => {
        a1.set(0, 0, -toeLong * (1 - Math.cos(heel))).applyQuaternion(ahead)
        target.copy(stands).add(a1)
        target.y += toeLong * Math.sin(heel)
        return target.distanceTo(from) <= reach
      }
      let heel = foot.step < 1 ? 0.5 * Math.sin(Math.PI * foot.step) * (1 - foot.step) * mine : 0
      if (!raised(heel)) {
        let low = heel
        heel = 0.95
        if (!raised(heel)) {
          // The body has gone further than the leg is long: the toes drag.
          const down = target.y - from.y, apart = Math.hypot(target.x - from.x, target.z - from.z)
          const drag = 1 - Math.sqrt(Math.max(0.01, reach * reach - down * down)) / apart
          foot.at.x -= (target.x - from.x) * drag
          foot.at.z -= (target.z - from.z) * drag
          stands.x -= (target.x - from.x) * drag
          stands.z -= (target.z - from.z) * drag
        }
        for (let n = 0; n < 7; n++) {
          const half = (low + heel) / 2
          if (raised(half)) heel = half
          else low = half
        }
        raised(heel)
      }
      pole.set(foot.side * 0.22, 0, -1).applyQuaternion(qb.setFromAxisAngle(Y, foot.yaw * 0.7 + facing.y * 0.3))
      pole.lerp(foot.clipKnee, 1 - mine)
      bendTo(foot.upper, foot.lower, foot.end, target, pole, hinge.legs[i]!)
      qa.setFromAxisAngle(Y, foot.yaw).multiply(qb.setFromAxisAngle(X, -heel)).multiply(foot.own)
      setWorldRotation(foot.end, qa.slerp(foot.clipTurn, 1 - mine))
    })
    if (share < 0.3) {
      const u = MathUtils.smoothstep(share, 0, 0.3)
      for (let i = trunk + 8; i < moved.length; i++) moved[i]!.quaternion.copy(q.copy(saved[i]!).slerp(moved[i]!.quaternion, u))
    }
    hips.updateMatrixWorld(true)
    return share
  }

  /** Half in a stroke, the front hand is put back where the haft is. */
  function keepHold(share: number) {
    const [left, right] = arms as [(typeof arms)[number], (typeof arms)[number]]
    right.end.getWorldQuaternion(handQ)
    a2.copy(palm).applyQuaternion(handQ).add(right.end.getWorldPosition(a1))
    along.copy(Y).applyQuaternion(qb.copy(hold.mount).slerp(lies, share)).applyQuaternion(handQ)
    left.end.getWorldQuaternion(foreQ)
    setWorldRotation(left.end, foreQ.premultiply(qa.setFromUnitVectors(a1.copy(X).applyQuaternion(foreQ), along)))
    out.copy(palm).applyQuaternion(foreQ)
    left.end.getWorldPosition(target).add(out)
    const apart = MathUtils.clamp(a1.copy(target).sub(a2).dot(along), 0.16 * size.scale, 0.55 * size.scale)
    target.copy(a2).addScaledVector(along, apart).sub(out)
    left.upper.getWorldPosition(from)
    left.lower.getWorldPosition(joint)
    pole.copy(joint).sub(from.lerp(target, 0.5)).normalize()
    solveTwoBone(left.upper, left.lower, left.end, target, pole)
    setWorldRotation(left.end, foreQ)
  }

  /** The collarbone goes a little of the way with the arm. */
  function shrug({ collar, upper }: { collar: Object3D; upper: Object3D }, to: Vector3) {
    collar.getWorldPosition(from)
    upper.getWorldPosition(a1).sub(from)
    a2.copy(to).sub(from).normalize().multiplyScalar(a1.length() * 0.3).add(a1).normalize()
    qa.setFromUnitVectors(a1.normalize(), a2)
    setWorldRotation(collar, qa.multiply(collar.getWorldQuaternion(qb)))
  }

  const holdQ = new Quaternion(), knuckle = new Vector3(), haftIn = new Vector3(), edgeIn = new Vector3()
  /**
   * How a hand turns to hold the haft along `point` with its fingers toward
   * `toward`: the haft tips `slant` toward the fingers. The left hand has its
   * thumb on the other side.
   */
  function handOn(which: number, slant: number, toward: Vector3, to: Quaternion) {
    if (hold.fixed) slant = 0
    const c = Math.cos(slant), n = Math.sin(slant)
    haftIn.copy(hold.haft).multiplyScalar(c)
    edgeIn.copy(hold.edge).multiplyScalar(c)
    haftIn.addScaledVector(hold.edge, n)
    edgeIn.addScaledVector(hold.haft, -n)
    if (which < 0) {
      haftIn.x *= -1
      edgeIn.x *= -1
    }
    m.makeBasis(haftIn, edgeIn, side.crossVectors(haftIn, edgeIn))
    holdQ.setFromRotationMatrix(m).invert()
    m.makeBasis(point, toward, side.crossVectors(point, toward))
    return to.setFromRotationMatrix(m).multiply(holdQ)
  }

  /** Down and back for a low hand, out to the side for a high one. */
  function elbow(arm: (typeof arms)[number], to: Vector3) {
    a1.copy(to).sub(middle).applyQuaternion(q.copy(rootQ).invert())
    const high = MathUtils.smoothstep(a1.y / size.scale, -0.25, 0.3)
    const cross = MathUtils.smoothstep((-a1.x * arm.side) / size.scale, -0.02, 0.25)
    pole.set(
      MathUtils.lerp(0.5, 1, high) * arm.side,
      MathUtils.lerp(-0.55, -0.25, high) - 0.4 * cross,
      MathUtils.lerp(0.7, -0.1, high) - 0.55 * cross,
    ).applyQuaternion(rootQ)
  }

  /**
   * Both hands on the haft. The hands roll round it to where their forearms
   * come from, so the wrists stay straight whatever the edge does.
   */
  function bothArms(rear: Vector3, apart: number) {
    const fists = [front3.copy(rear).addScaledVector(point, apart), rear] as const
    for (const arm of arms) shrug(arm, fists[arm.side > 0 ? 1 : 0])
    const reach = size.arm * 0.97
    // Bring the haft within both arms' reach.
    for (let n = 0; n < 12; n++) for (const [i, arm] of arms.entries()) {
      arm.upper.getWorldPosition(shoulder)
      a1.copy(fists[i]!).sub(shoulder)
      const d = a1.length()
      if (d > reach) {
        a1.multiplyScalar(reach / d - 1)
        fists[0].add(a1)
        fists[1].add(a1)
      }
    }
    for (const [i, arm] of arms.entries()) {
      const to = fists[i]!
      arm.upper.getWorldPosition(shoulder)
      elbow(arm, to)
      const l1 = shoulder.distanceTo(arm.lower.getWorldPosition(a2)), l2 = a2.distanceTo(arm.end.getWorldPosition(a1))
      // The way the forearm comes in decides how the hand lies.
      if (!arm.knuckles.lengthSq()) arm.knuckles.copy(edge)
      wrist.copy(to)
      let slant = 0, swivel = 0
      const fore = (turn: number) => {
        along.copy(wrist).sub(shoulder)
        const d = Math.min(along.length(), (l1 + l2) * 0.998)
        along.normalize()
        out.copy(pole).addScaledVector(along, -pole.dot(along)).normalize()
        out.applyQuaternion(qb.setFromAxisAngle(along, turn))
        const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
        joint.copy(shoulder).addScaledVector(along, a).addScaledVector(out, h)
        return knuckle.copy(shoulder).addScaledVector(along, d).sub(joint).normalize()
      }
      for (let n = 0; n < 5; n++) {
        if (n === 1 || n === 3) {
          let sum = 0, best = 0
          for (let t = -6; t <= 6; t++) {
            const bend = strain(fore(t * 0.19)), weight = Math.exp(-(bend * bend * 9 + (t * 0.19) ** 2 * 1.1))
            sum += weight
            best += weight * t * 0.19
          }
          swivel = best / sum
        }
        fore(swivel)
        const lead = MathUtils.clamp(knuckle.dot(point), -1, 1)
        slant = MathUtils.clamp(Math.asin(lead), -0.45, 0.9)
        knuckle.addScaledVector(point, -lead).addScaledVector(arm.knuckles, 0.06)
        arm.knuckles.copy(knuckle).addScaledVector(point, -knuckle.dot(point)).normalize()
        handOn(arm.side, slant, arm.knuckles, handQ)
        wrist.copy(to).sub(knuckles.copy(palm).applyQuaternion(handQ))
      }
      const hand = foreQ.copy(handQ)
      fore(swivel)
      target.copy(wrist)
      bendTo(arm.upper, arm.lower, arm.end, target, pole.copy(out), hinge.arms[i]!)
      roll(arm, hand)
    }
  }
  const front3 = new Vector3()

  /** Half of the wrist's roll belongs to the forearm. */
  function roll(arm: (typeof arms)[number], hand: Quaternion) {
    arm.lower.getWorldQuaternion(qb)
    q.copy(qb).invert().multiply(hand)
    const turn = 2 * Math.atan2(q.y, q.w)
    const near = Math.atan2(Math.sin(turn), Math.cos(turn))
    setWorldRotation(arm.lower, qb.multiply(q.setFromAxisAngle(Y, near * 0.5)))
    setWorldRotation(arm.end, hand)
  }

  /** The wrist's bend when the hand may roll round the weapon as it likes. */
  function strain(fore: Vector3) {
    const lies = Math.asin(MathUtils.clamp(fore.dot(point), -1, 1))
    return Math.abs(lies - MathUtils.clamp(lies, -0.35, 0.85))
  }

  const easy = new Vector3(), toward = new Vector3(), last = new Vector3(), bent = Math.cos(0.72)
  /**
   * Where the fingers go round the weapon: with the forearm, and in a cut
   * toward the edge as far as the wrist allows.
   */
  function rolled(fore: Vector3, slant: number, leads: number) {
    const straight = fore.dot(point)
    easy.copy(fore).addScaledVector(point, -straight)
    const wide = easy.length()
    easy.addScaledVector(last, 0.1)
    easy.addScaledVector(point, -easy.dot(point)).normalize()
    if (hold.fixed) return toward.copy(edge)
    if (!leads) return toward.copy(easy)
    const most = Math.acos(MathUtils.clamp((bent - straight * Math.sin(slant)) / (Math.max(0.05, wide) * Math.cos(slant)), 0, 1))
    const angle = Math.min(most, Math.acos(MathUtils.clamp(easy.dot(edge), -1, 1))) * leads
    const way = Math.sign(a1.crossVectors(easy, edge).dot(point)) || 1
    return toward.copy(easy).applyQuaternion(q.setFromAxisAngle(point, angle * way))
  }

  let held = 0.5
  function weaponArm(arm: (typeof arms)[number], to: Vector3, leads: number) {
    shrug(arm, to)
    arm.upper.getWorldPosition(shoulder)
    elbow(arm, to)
    const l1 = arm.upper.getWorldPosition(a1).distanceTo(arm.lower.getWorldPosition(a2)), l2 = a2.distanceTo(arm.end.getWorldPosition(a1))
    // Try the elbow round its circle and take where the wrist is easiest.
    const aim = (swivel: number, slant: number, fingers = edge) => {
      handOn(1, slant, fingers, handQ)
      wrist.copy(to).sub(knuckles.copy(palm).applyQuaternion(handQ))
      along.copy(wrist).sub(shoulder)
      const d = Math.min(along.length(), (l1 + l2) * 0.998)
      along.normalize()
      out.copy(pole).addScaledVector(along, -pole.dot(along)).normalize()
      out.applyQuaternion(qb.setFromAxisAngle(along, swivel))
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
      joint.copy(shoulder).addScaledVector(along, a).addScaledVector(out, h)
      return knuckle.copy(shoulder).addScaledVector(along, d).sub(joint).normalize()
    }
    const best = (fore: Vector3) => hold.fixed ? 0 : MathUtils.clamp(Math.atan2(fore.dot(point), fore.dot(edge)), -0.35, 0.85)
    let sum = 0, swivel = 0, slant = held
    for (let n = -6; n <= 6; n++) {
      const w = n * 0.19
      const fore = aim(w, held)
      const s = best(fore)
      const led = Math.acos(MathUtils.clamp(a1.copy(edge).multiplyScalar(Math.cos(s)).addScaledVector(point, Math.sin(s)).dot(fore), -1, 1))
      const bend = MathUtils.lerp(strain(fore), led, hold.fixed ? 1 : leads)
      const weight = Math.exp(-(bend * bend * 9 + w * w * 1.1))
      sum += weight
      swivel += weight * w
    }
    swivel /= sum
    if (!last.lengthSq()) last.copy(edge)
    toward.copy(last)
    for (let n = 0; n < 5; n++) {
      const fore = aim(swivel, slant, toward)
      slant = hold.fixed ? 0 : MathUtils.clamp(Math.atan2(fore.dot(point), fore.dot(toward)), -0.35, 0.85)
      rolled(fore, slant, leads)
    }
    held = slant
    last.copy(toward)
    aim(swivel, slant, toward)
    edge.copy(toward)
    a2.copy(out)
    target.copy(wrist)
    const hand = foreQ.copy(handQ)
    bendTo(arm.upper, arm.lower, arm.end, target, pole.copy(a2), hinge.arms[1]!)
    roll(arm, hand)
  }

  return {
    update,
    restore,
    lies,
    /** For the tests: how a foot stands. */
    feet,
  }
}
