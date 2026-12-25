// Puts a skeleton through the strokes in stroke-poses.ts: hips, spine, both
// arms and the legs, over whatever clip plays underneath. The eyes stay on
// the opponent, a planted foot stays where it is in the world while the body
// moves over it, and the wrist gives no more than a wrist does: the weapon
// slants across the palm as the arm stretches, and the elbow finds its place.
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three'
import { setWorldRotation, solveTwoBone } from './foot-ik.ts'
import { sink, slantOf } from './fingers.ts'
import { asideOf, fistOf, handleOf, tips } from './grasp.ts'
import { lay, layHand } from './haft-hands.ts'
import { itemBoard, layShield, type Board } from './shield-grip.ts'
import { channel as at, channels, footing, rests, strokePose, type StrokePose } from './stroke-poses.ts'

/** How a weapon lies in the right hand, in the hand bone's own frame. */
export interface Hold {
  /** Along the haft from the fist to the head, and where the edge faces. */
  haft: Vector3
  edge: Vector3
  /** The turn that puts a model there: along its own y, the edge at −z. */
  mount: Quaternion
  /** Set when the weapon is part of the hand and cannot slant in it. */
  fixed?: boolean
  /** The middle of a fist that is modelled closed, in metres. Others close round what they hold (grasp.ts). */
  palm?: Vector3
  /** Where the thumb is, across the forearm. */
  thumb: Vector3
}

/** The game's own items: across the palm, the edge out over the knuckles. */
export const itemHold: Hold = {
  haft: new Vector3(-1, 0, 0),
  edge: new Vector3(0, 1, 0),
  mount: new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2, 'ZYX')),
  thumb: new Vector3(-1, 0, 0),
}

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
  step?: {
    id: StrokePose
    time: number
    count: number
    /** Metres the fighter goes ahead with it. */
    travel?: number
  }
  /** Both hands on the haft, the left one in front. */
  both?: boolean
  /** The free hand is told too (nothing is held in it). */
  freeHand?: boolean
  /** A shield on the left arm, kept toward the opponent; 1 raised to cover, −1 thrown aside. */
  cover?: number
  /** Metres the shield is driven ahead of its place. */
  drive?: number
  /** From the middle of the shield to its rim, in metres; as the round shield without it. */
  board?: number
  /** 0–1: the head is knocked away from whom it looks at. */
  dazed?: number
  /** 0–1: lower, for low prey. */
  dip?: number
  /** 0–1: the body gives as the blow meets something. */
  give?: number
  /** Turned to a side, in radians to the left. */
  aside?: number
  /** 0–1: hips and legs keep to the clip, for a blow taken in full stride. */
  strides?: number
  /** 0–1: what the clips keep, for a body that is struck. */
  yields?: number
}

const deg = MathUtils.DEG2RAD
/** The same angle within half a turn. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** What of a turn goes round a bone's own length. */
const twistOf = (turn: Quaternion) => 2 * Math.atan2(turn.y, turn.w)
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)
const m = new Matrix4(), side = new Vector3(), deep = new Vector3()

/** The turn of a body part whose own right and up are `x` and `y`. */
function frame(x: Vector3, y: Vector3, out: Quaternion) {
  side.copy(x).addScaledVector(y, -x.dot(y)).normalize()
  deep.crossVectors(side, y)
  return out.setFromRotationMatrix(m.makeBasis(side, y, deep))
}

/** Metres ahead the fist goes on its way between two strokes, and by how far they are apart. */
const roundAbout = { most: 0.3, share: 0.55 } as const
const spineParts = ['Spine', 'Spine1', 'Spine2'] as const
/** Degrees the chest turns from the hips in a stride. */
const waist = 46
/** Metres the hips go further ahead in a stroke for each share his arms are shorter than the traveller's. */
const leansIn = 0.45
/** Seconds the body goes on over a foot it has stepped onto. */
const landsAhead = 0.12
/** Behind the front foot and across, in metres for the traveller. */
export const stance = { lead: [0.12, 0.34], rear: [0.15, -0.3] } as const

export type FightBody = ReturnType<typeof fightBody>

/** `root` faces −z; `model` in it is the figure, which faces +z in its file. */
export function fightBody(root: Object3D, model: Object3D, hold: Hold = itemHold, twin = false, board: Board = itemBoard) {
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
      start: new Vector3(), startYaw: 0, heel: 0,
      step: 1, begun: 0, lasts: 0.2,
    }
  })
  const arms = (['Left', 'Right'] as const).map((s, i) => ({
    side: i ? 1 : -1, collar: bone(s + 'Shoulder'), upper: bone(s + 'Arm'), lower: bone(s + 'ForeArm'), end: bone(s + 'Hand'),
    own: own(s + 'Shoulder', shoulderLine, upward('Spine2', 'Neck')),
    /** The hand is turned so far round the forearm when neither is wrung. */
    neutral: twistOf(bind(s + 'ForeArm').q.invert().multiply(bind(s + 'Hand').q)),
    /** How it lies on a haft held in both hands. */
    lay: lay(),
    /** Where what it holds lies in the hand when it runs level across the palm. */
    palm: hold.palm ?? fistOf(bone(s + 'Hand')),
    aside: hold.palm ? 0 : asideOf(bone(s + 'Hand')),
  }))
  const hips = bone('Hips'), spine = spineParts.map(bone), neck = bone('Neck'), head = bone('Head')

  // Sizes, once the figure stands in the root.
  const size = { leg: 0, arm: 0, drop: 0, ankle: 0, scale: 1 }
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
  /** The way the shield faces, in the left hand's frame. */
  const boardFaces = board.faces.clone()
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

  /** Where what an arm holds lies in the hand, when it slants so much toward the fingers. */
  const palmAt = ({ palm, aside }: (typeof arms)[number], slant: number, to: Vector3) => sink(to.copy(palm), aside, slant)
  /** Tells what is held, since a thick haft lies farther from the palm. */
  function takes(weapon?: Object3D, shield?: Object3D) {
    if (hold.palm) return
    const [left, right] = arms as [(typeof arms)[number], (typeof arms)[number]]
    if (weapon) fistOf(right.end, handleOf(weapon).radius, right.palm)
    if (shield ?? weapon) fistOf(left.end, handleOf((shield ?? weapon)!).radius, left.palm)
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

  const wasAt = new Vector3(), going = new Vector3()
  let speed = 0
  let front = 0, plan: { foot: number; from: number; to: number } | undefined
  /** The moment the stroke had reached, and how much of it goes by in a second. */
  let reached = 0, tempo = 1
  function walk(dt: number, s: Shown, floor: (x: number, z: number) => number) {
    if (s.step && s.step.count !== count) {
      count = s.step.count
      const told = footing(s.step.id)
      plan = told && { foot: told.foot === 'right' ? 1 : 0, from: told.from, to: told.to }
      tempo = 1
    } else if (s.step && dt > 0) tempo = Math.max(0.05, (s.step.time - reached) / dt)
    if (s.step) reached = s.step.time
    else plan = undefined
    /** Seconds until the stroke's own step. */
    const until = plan ? (plan.from - reached) / tempo : Infinity
    going.copy(rootAt).sub(wasAt).setY(0).divideScalar(Math.max(dt, 1e-4)).clampLength(0, 6)
    const pushed = !s.step && going.length() > 0.35
    speed += (going.length() - speed) * Math.min(1, dt * 12)
    wasAt.copy(rootAt)
    if (plan && s.step!.time >= plan.from) {
      // The rear foot only passes the other when the body goes along; else
      // the front one steps, and the rear one follows.
      const goes = Math.max(s.step!.travel ?? 0, speed * 0.3) > 0.42 * size.scale
      const foot = feet[goes ? plan.foot : front]!
      if (goes) front = plan.foot
      foot.start.copy(foot.at)
      foot.startYaw = foot.yaw
      foot.step = 0
      // It lands with the blow, however slowly that is wound up, unless the
      // body is already on its way.
      foot.lasts = (plan.to - plan.from) / MathUtils.clamp(tempo + speed * 0.5, 0.3, 1)
      plan = undefined
    }
    // Pushed or walking, the foot on that side goes first, and lands ahead
    // of where the body is.
    const leads = Number(a2.copy(feet[1]!.at).sub(feet[0]!.at).dot(going) > 0)
    for (const i of pushed ? [leads, 1 - leads] : [0, 1]) {
      const foot = feet[i]!
      home(i, front, target)
      if (pushed) target.addScaledVector(going, landsAhead)
      const other = feet[1 - i]!
      if (foot.step >= 1 && until > 0.2 && other.step >= 0.75) {
        // Left behind by the body, or still where the last stride had it: a
        // short step to where it belongs, unless the stroke's own is next.
        const off = Math.hypot(foot.at.x - target.x, foot.at.z - target.z)
        const twist = Math.abs(wrap(toes(i, front) - foot.yaw))
        const far = pushed ? (i === leads ? 0.05 : 0.24) : 0.17
        if (off > far * size.scale || twist > 0.6) {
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
        foot.yaw = foot.startYaw + wrap(toes(i, front) - foot.startYaw) * u
      }
    }
    feet.forEach((foot) => {
      const lift = foot.step < 1 ? Math.sin(Math.PI * foot.step) * Math.min(0.09, 0.03 + 0.2 * foot.start.distanceTo(foot.at)) * size.scale : 0
      foot.at.y = floor(foot.at.x, foot.at.z) + size.ankle + lift
    })
  }

  /** Stands the feet where the clip has them, as a fight begins. */
  function stand() {
    feet.forEach((foot) => {
      foot.at.copy(foot.clip)
      // From side to side, since a foot that pushes off points straight down.
      a1.set(1, 0, 0).applyQuaternion(q.copy(foot.own).invert().premultiply(foot.clipTurn))
      foot.yaw = Math.atan2(-a1.z, a1.x)
      foot.step = 1
      foot.heel = 0
    })
    const ahead = (i: number) => a1.copy(feet[i]!.at).sub(rootAt).applyQuaternion(q.copy(rootQ).invert()).z
    // The left one, unless the right one is well in front.
    front = ahead(1) < ahead(0) - 0.2 * size.scale ? 1 : 0
    wasAt.copy(rootAt)
    speed = 0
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
      // Where the knee goes: from its hinge while the leg is all but straight.
      along.copy(foot.clip).sub(from).normalize()
      hingeAt.copy(hinge.legs[foot.side < 0 ? 0 : 1]![0]).applyQuaternion(foot.upper.getWorldQuaternion(qa))
      foot.clipKnee.crossVectors(along, hingeAt).normalize()
      foot.lower.getWorldPosition(joint).sub(from)
      joint.addScaledVector(along, -joint.dot(along))
      const bent = joint.length()
      if (bent > 0.02) foot.clipKnee.lerp(joint.divideScalar(bent), MathUtils.smoothstep(bent, 0.02, 0.07))
    }
    if (!shown) {
      stand()
      boardShown = boardArmed = false
      for (const arm of arms) arm.lay.fingers.set(0, 0, 0)
      last.set(0, 0, 0)
    }
    shown = share
    // The feet are told from where the stride has them until they stand.
    const strides = s.strides ?? 0
    if (strides >= 1) stand()
    else walk(dt, s, floor)
    // Into a stride the one goes first that is farther from its place in it,
    // and out of it the one that is on the ground stays there.
    if (strides >= 1) first = Number(feet[1]!.clip.y > feet[0]!.clip.y)
    else if (share > 0.98 && !strides) first = Number(feet[1]!.at.distanceToSquared(feet[1]!.clip) > feet[0]!.at.distanceToSquared(feet[0]!.clip))

    const p = now
    /** 0–1: how much of it is a movement of the arms. */
    let over = 1, busy = 0
    for (const { id, time, weight } of s.layers) {
      if (!weight) continue
      over *= 1 - weight
      busy = rests(id) ? busy * (1 - weight) : busy + (1 - busy) * weight
      const u = weight / (1 - over)
      strokePose(id, time, before)
      const far = Math.hypot(before[at.fist]! - p[at.fist]!, before[at.fist + 1]! - p[at.fist + 1]!, before[at.fist + 2]! - p[at.fist + 2]!)
      for (let c = 0; c < channels; c++) p[c] = u >= 1 ? before[c]! : p[c]! + (before[c]! - p[c]!) * u
      // From one stroke to the next the fist goes round in front, not
      // straight past the face.
      p[at.fist + 2]! += 4 * u * (1 - u) * Math.min(roundAbout.most, far * roundAbout.share)
    }
    /** The weapon goes round to the left with the chest, in radians. */
    const swing = (by: number) => {
      const cos = Math.cos(by), sin = Math.sin(by)
      for (const c of [at.fist, at.point, at.edge]) {
        const [x, z] = [p[c]!, p[c + 2]!]
        p[c] = x * cos - z * sin
        p[c + 2] = x * sin + z * cos
      }
    }
    if (s.aside) {
      p[at.chest]! += 24 * s.aside
      swing(s.aside * 0.6)
    }
    if (strides) {
      // The hips are busy walking: at ease the chest follows them, and in a
      // stroke it turns as far from them as a waist does, and the arms too.
      const told = p[at.chest]!
      hips.getWorldQuaternion(qa).premultiply(q.copy(rootQ).invert()).multiply(q.copy(straight.Hips).invert())
      const legs = MathUtils.lerp(p[at.turn]!, wrap(2 * Math.atan2(qa.y, qa.w)) / deg, strides)
      const eased = told - p[at.turn]! * strides * 1.2 * (1 - busy)
      p[at.chest] = legs + MathUtils.clamp(eased - legs, -waist, waist)
      swing((p[at.chest]! - told) * busy * deg)
    }
    if (s.cover !== undefined) {
      // A shield on that side: the weapon does not go as far across.
      const across = Math.max(0, -p[at.fist]!)
      p[at.fist]! += across * 0.5
      p[at.fist + 2]! += across * 0.4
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
    // Short arms: he puts more of his weight behind a stroke. A long haft
    // reaches far enough without.
    const into = s.both ? 0 : leansIn * Math.max(0, 1 - k) * busy
    target.set(p[at.hips]! * k, height + (p[at.hips + 1]! - 0.2 * low + p[at.air]!) * k, -(p[at.hips + 2]! + 0.05 * low + into) * k)
    // Over the feet, wherever they are.
    target.applyQuaternion(rootQ).add(rootAt)
    hips.parent!.worldToLocal(target)
    hips.position.copy(target)
    if (strides) {
      hips.position.lerp(savedHips, strides)
      hips.quaternion.slerp(q.copy(saved[0]!), strides)
    }
    hips.updateMatrixWorld(true)
    spine.forEach((b, i) => {
      qb.copy(pelvisQ).slerp(chestQ, [0.35, 0.7, 1][i]!)
      place(b, qb, straight[spineParts[i]!])
    })
    // The eyes on the opponent, as far as the neck turns.
    const away = MathUtils.clamp(-p[at.chest]!, -68, 68)
    const dazed = s.dazed ?? 0
    lean(p[at.chest]! + away * (1 - dazed) + 14 * dazed, p[at.lean]! * 0.35 + 8 * low - 13 * dazed, 12 * dazed, headQ)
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
    if (s.both) bothArms(dt, fist, p[at.apart]! * k)
    else weaponArm(arms[1]!, fist, p[at.lead]!, p[at.arm]! * deg, p[at.arm + 1]! * deg, p[at.arm + 2]!)
    m.makeBasis(side.crossVectors(edge, point), point, a1.copy(edge).negate())
    lies.copy(arms[1]!.end.getWorldQuaternion(qb)).invert().multiply(qa.setFromRotationMatrix(m))
    if (s.cover !== undefined && !s.both) boardArm(dt, p[at.chest]!, s.cover, s.aside ?? 0, s.drive ?? 0, s.board)
    else if (s.freeHand && !s.both) {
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
    const stood = share * (1 - strides)
    feet.forEach((foot, i) => {
      // Back to the clip one foot after the other, with a small step.
      const mine = stood >= 0.999 ? 1 : i === first ? MathUtils.smoothstep(stood, 0.45, 1) : MathUtils.smoothstep(stood, 0, 0.55)
      stands.lerpVectors(foot.clip, foot.at, mine)
      stands.y += p[at.air]! * k * stood + Math.min(0.09, foot.clip.distanceTo(foot.at) * 0.35) * Math.sin(Math.PI * mine)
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
        // The heel comes up fast, not at once.
        heel = Math.min(0.95, Math.max(heel, foot.heel) + 0.6)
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
      foot.heel = heel
      pole.set(foot.side * 0.22, 0, -1).applyQuaternion(qb.setFromAxisAngle(Y, facing.y + 0.7 * wrap(foot.yaw - facing.y)))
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
    along.copy(Y).applyQuaternion(qb.copy(hold.mount).slerp(lies, share))
    palmAt(right, slantOf(1, along), a2).applyQuaternion(handQ).add(right.end.getWorldPosition(a1))
    along.applyQuaternion(handQ)
    left.end.getWorldQuaternion(foreQ)
    setWorldRotation(left.end, foreQ.premultiply(qa.setFromUnitVectors(a1.copy(X).applyQuaternion(foreQ), along)))
    out.copy(left.palm).applyQuaternion(foreQ)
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
  function bothArms(dt: number, rear: Vector3, apart: number) {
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
      const upper = shoulder.distanceTo(arm.lower.getWorldPosition(a2)), lower = a2.distanceTo(arm.end.getWorldPosition(a1))
      layHand({ side: arm.side as 1 | -1, shoulder, upper, lower, palm: arm.palm, aside: arm.aside, pole }, to, point, arm.lay, dt, foreQ, target, a2)
      bendTo(arm.upper, arm.lower, arm.end, target, pole.copy(a2), hinge.arms[i]!)
      roll(arm, foreQ)
    }
  }
  const front3 = new Vector3()

  /** Half of the wrist's roll belongs to the forearm. */
  function roll(arm: (typeof arms)[number], hand: Quaternion) {
    arm.lower.getWorldQuaternion(qb)
    const near = wrap(twistOf(q.copy(qb).invert().multiply(hand)) - arm.neutral)
    setWorldRotation(arm.lower, qb.multiply(q.setFromAxisAngle(Y, near * 0.5)))
    setWorldRotation(arm.end, hand)
  }

  /** The wrist's bend when the hand may roll round the weapon as it likes. */
  function strain(fore: Vector3) {
    const lies = Math.asin(MathUtils.clamp(fore.dot(point), -1, 1))
    return Math.abs(lies - MathUtils.clamp(lies, tips.least, tips.most))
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

  /** Across the forearm, where the thumb goes round a weapon that points along `point`. */
  const thumbIn = (fore: Vector3) => easy.copy(point).addScaledVector(fore, -point.dot(fore)).normalize()
  /**
   * How far a forearm is turned: 0 with the thumb toward the shoulder, less
   * with the palm down and more with the palm up. `shoulder` and `joint` are
   * where the arm begins and bends.
   */
  function rollOf(which: 1 | -1, fore: Vector3, thumb: Vector3) {
    a1.copy(shoulder).sub(joint)
    a1.addScaledVector(fore, -a1.dot(fore)).normalize()
    return Math.atan2(a2.crossVectors(a1, thumb).dot(fore), a1.dot(thumb)) * which
  }
  /** So much more than a forearm turns, in radians. */
  const rolls = { middle: -0.05, most: 1.45 }
  const beyond = (turn: number) => Math.max(0, Math.abs(Math.atan2(Math.sin(turn - rolls.middle), Math.cos(turn - rolls.middle))) - rolls.most)

  /** How far the shield has moved for the weapon, as the root sees it. */
  const aways = new Vector3()
  const boardAt = new Vector3(), facesTo = new Vector3(), thumb = new Vector3()
  /**
   * The shield arm: the board between the fighter and the opponent, turning
   * a little with the chest and out of the way of the weapon.
   */
  const haftNow = [new Vector3(), new Vector3()] as const, were = [new Vector3(), new Vector3()] as const
  const swungAt = new Vector3(), swung = new Vector3(), passes = new Vector3(), foot = new Vector3()
  /** Seconds the shield arm sees the weapon come before it is there. */
  const sooner = 0.05
  let boardShown = false, boardArmed = false, opened = 0, swivelled = 0
  /** A shield is no nearer the shoulder than an arm can bend. */
  function unfold(arm: (typeof arms)[number], k: number) {
    arm.upper.getWorldPosition(shoulder)
    a1.copy(boardAt).sub(shoulder)
    const near = 0.4 * k, ahead = a1.dot(facesTo), off = a1.lengthSq() - ahead * ahead
    if (off < near * near) boardAt.addScaledVector(facesTo, Math.max(0, Math.sqrt(near * near - off) - ahead))
  }
  /**
   * Whether a haft from the fist at `hand` along `line` meets the board where
   * it is meant to be, `wide` from its middle to its rim: how far the board
   * has to draw back, and in `aside` which way it slides to let the haft past.
   */
  function inTheWay(hand: Vector3, line: Vector3, k: number, wide: number, aside: Vector3) {
    let clear = 0, last = 0
    aside.set(0, 0, 0)
    foot.copy(hand).addScaledVector(line, -0.12 * k).sub(boardAt)
    const ends = [foot.dot(facesTo), foot.addScaledVector(line, 0.88 * k).dot(facesTo)] as const
    for (let i = 0; i <= 8; i++) {
      out.copy(hand).addScaledVector(line, (i * 0.11 - 0.12) * k).sub(boardAt)
      const ahead = out.dot(facesTo)
      const inside = 1 - MathUtils.smoothstep(out.addScaledVector(facesTo, -ahead).length(), wide, wide + 0.14 * k)
      clear = Math.max(clear, (0.13 * k - ahead) * inside)
      if (i && last * ahead < 0) {
        // Here it crosses the plane of the board.
        out.addScaledVector(line, (-ahead / (ahead - last)) * -0.11 * k)
        const past = Math.min(Math.abs(ends[0]), Math.abs(ends[1])), off = out.length()
        aside.copy(out).multiplyScalar(-Math.max(0, wide + 0.08 * k - off) / Math.max(off, 0.02) * MathUtils.smoothstep(past, 0, 0.1 * k))
      }
      last = ahead
    }
    return clear
  }

  function boardArm(dt: number, chest: number, cover: number, aside: number, drive: number, radius = 0.42) {
    const arm = arms[0]!, k = size.scale
    const yaw = MathUtils.clamp(chest, -45, 45) * (1 - cover) * 0.55 * deg + aside * 0.7
    q.setFromAxisAngle(Y, yaw).premultiply(rootQ)
    boardAt.set(MathUtils.lerp(-0.25, -0.07, cover), MathUtils.lerp(-0.15, -0.05, cover), -MathUtils.lerp(0.29, 0.4, cover) - drive).applyQuaternion(q)
    facesTo.set(MathUtils.lerp(-0.42, -0.06, cover), 0.17, -1).normalize().applyQuaternion(q)
    // With the weapon on that side the shield makes room: below a high fist
    // and above a low one, turned to the left.
    a1.copy(fist).sub(middle).applyQuaternion(qa.copy(rootQ).invert()).divideScalar(k)
    const there = 1 - MathUtils.smoothstep(a1.x, -0.12, 0.1), above = 1 - MathUtils.smoothstep(a1.y, -0.34, -0.1)
    // It opens at once and closes behind the blow.
    opened = boardShown ? Math.max(there, opened + (there - opened) * Math.min(1, dt * 7)) : there
    const open = opened * Math.min(1, 1 - cover)
    boardAt.lerp(a2.set(-0.48, MathUtils.lerp(-0.47, -0.08, above), -0.2).applyQuaternion(rootQ), open)
    facesTo.lerp(a2.set(-0.75, 0.12, -0.65).normalize().applyQuaternion(rootQ), open).normalize()
    boardAt.multiplyScalar(k).add(middle)
    unfold(arm, k)
    // Behind the haft and the hand that holds it, or beside it where it
    // would go through the board, now or a moment later.
    arms[1]!.end.getWorldPosition(a1)
    palmAt(arms[1]!, held, knuckles).applyQuaternion(arms[1]!.end.getWorldQuaternion(qa)).add(a1)
    qa.copy(rootQ).invert()
    haftNow[0].copy(knuckles).sub(middle).applyQuaternion(qa)
    haftNow[1].copy(point).applyQuaternion(qa)
    const early = boardShown && dt > 0 ? Math.min(3, sooner / dt) : 0
    let clear = 0
    a2.set(0, 0, 0)
    for (const later of early ? [0, early] : [0]) {
      swungAt.copy(haftNow[0]).addScaledVector(knuckle.copy(haftNow[0]).sub(were[0]), later).applyQuaternion(rootQ).add(middle)
      swung.copy(haftNow[1]).addScaledVector(knuckle.copy(haftNow[1]).sub(were[1]), later).normalize().applyQuaternion(rootQ)
      clear = Math.max(clear, inTheWay(swungAt, swung, k, radius * k, passes))
      if (passes.lengthSq() > a2.lengthSq()) a2.copy(passes)
    }
    were[0].copy(haftNow[0])
    were[1].copy(haftNow[1])
    boardShown = true
    const crosses = a2.length()
    // A shield strapped to the arm cannot go as far out as one in the fist.
    const most = (board.tips ? 0.36 : 0.1) * k
    if (crosses > most) a2.multiplyScalar(most / crosses)
    a2.addScaledVector(facesTo, -Math.min(clear, 0.12 * k) * (board.tips ? 1 : 1 - opened) * (1 - Math.min(1, crosses / (0.1 * k))))
    a2.applyQuaternion(qa.copy(rootQ).invert())
    aways.lerp(a2, Math.min(1, dt * 40))
    boardAt.add(a2.copy(aways).applyQuaternion(rootQ))
    unfold(arm, k)
    shrug(arm, boardAt)
    arm.upper.getWorldPosition(shoulder)
    const l1 = shoulder.distanceTo(arm.lower.getWorldPosition(a2)), l2 = a2.distanceTo(arm.end.getWorldPosition(a1))
    pole.set(-0.8, -0.85, 0.3).applyQuaternion(rootQ)
    wrist.copy(boardAt)
    const aim = (swivel: number) => {
      along.copy(wrist).sub(shoulder)
      const d = MathUtils.clamp(along.length(), Math.abs(l1 - l2) + 0.04, (l1 + l2) * 0.99)
      along.normalize()
      out.copy(pole).addScaledVector(along, -pole.dot(along)).normalize().applyQuaternion(qb.setFromAxisAngle(along, swivel))
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
      joint.copy(shoulder).addScaledVector(along, a).addScaledVector(out, h)
      return knuckle.copy(shoulder).addScaledVector(along, d).sub(joint).normalize()
    }
    const lay = (fore: Vector3) => layShield(board, fore, facesTo, handQ, boardFaces)
    let best = 0
    // An elbow that has two good places stays by the one it has.
    const stays = !board.tips && boardArmed ? 6 : 0
    for (let n = 0; n < 4; n++) {
      if (n < 3) {
        let sum = 0
        best = 0
        for (let i = -7; i <= 7; i++) {
          const w = i * 0.19, fore = aim(w), off = lay(fore)
          const over = beyond(rollOf(-1, fore, thumb.copy(board.thumb).applyQuaternion(handQ)))
          // Upright rather than square to where it should face.
          const leans = board.tips ? 0 : Math.max(0, Math.abs(thumb.copy(boardFaces).applyQuaternion(handQ).y) - 0.25)
          const weight = Math.exp(-(off * off * 5 + w * w * 0.8 + over * over * 7 + leans * leans * 30 + stays * (w - swivelled) ** 2))
          sum += weight
          best += weight * w
        }
        best /= sum
      }
      lay(aim(best))
      wrist.copy(boardAt).sub(knuckles.copy(board.at ?? arm.palm).applyQuaternion(handQ))
    }
    swivelled = best
    boardArmed = true
    const hand = foreQ.copy(handQ)
    aim(best)
    target.copy(wrist)
    a2.copy(out)
    bendTo(arm.upper, arm.lower, arm.end, target, pole.copy(a2), hinge.arms[0]!)
    roll(arm, hand)
  }

  const told = new Vector3(), toldEdge = new Vector3(), cameIn = new Vector3()
  let held = 0.5, side0 = 0
  /** `turn` and `cock` say how the arm holds the weapon, as much as `own`. */
  function weaponArm(arm: (typeof arms)[number], to: Vector3, leads: number, turn: number, cock: number, own: number) {
    told.copy(point)
    toldEdge.copy(edge)
    shrug(arm, to)
    arm.upper.getWorldPosition(shoulder)
    elbow(arm, to)
    const l1 = arm.upper.getWorldPosition(a1).distanceTo(arm.lower.getWorldPosition(a2)), l2 = a2.distanceTo(arm.end.getWorldPosition(a1))
    // Try the elbow round its circle and take where the wrist is easiest.
    const aim = (swivel: number, slant: number, fingers = edge) => {
      handOn(1, slant, fingers, handQ)
      wrist.copy(to).sub(palmAt(arm, slant, knuckles).applyQuaternion(handQ))
      along.copy(wrist).sub(shoulder)
      const d = Math.min(along.length(), (l1 + l2) * 0.998)
      along.normalize()
      out.copy(pole).addScaledVector(along, -pole.dot(along)).normalize()
      out.applyQuaternion(qb.setFromAxisAngle(along, swivel))
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
      joint.copy(shoulder).addScaledVector(along, a).addScaledVector(out, h)
      return knuckle.copy(shoulder).addScaledVector(along, d).sub(joint).normalize()
    }
    const best = (fore: Vector3) => hold.fixed ? 0 : MathUtils.clamp(Math.atan2(fore.dot(point), fore.dot(edge)), tips.least, tips.most)
    let sum = 0, swivel = 0, slant = held
    for (let n = -7; n <= 7; n++) {
      const w = n * 0.19
      const fore = aim(w, held)
      const s = best(fore)
      const led = Math.acos(MathUtils.clamp(a1.copy(edge).multiplyScalar(Math.cos(s)).addScaledVector(point, Math.sin(s)).dot(fore), -1, 1))
      const bend = MathUtils.lerp(strain(fore), led, hold.fixed ? 1 : leads)
      const over = hold.fixed ? 0 : beyond(rollOf(1, fore, thumbIn(fore)))
      const weight = Math.exp(-(bend * bend * 9 + w * w * 1.1 + over * over * 7))
      sum += weight
      swivel += weight * w
    }
    swivel *= (1 - own) / sum
    leads *= 1 - own
    if (!last.lengthSq()) last.copy(edge)
    toward.copy(last)
    for (let n = 0; n < 6; n++) {
      const fore = aim(swivel, slant, toward)
      // How the hand lies moves the wrist, and that turns the forearm: by
      // halves, since a bent arm would else swing to and fro.
      if (n) fore.lerp(cameIn, 0.45).normalize()
      cameIn.copy(fore)
      if (own) {
        // The thumb from the shoulder's side round the forearm.
        a1.copy(shoulder).sub(joint)
        a1.addScaledVector(fore, -a1.dot(fore)).normalize().applyQuaternion(q.setFromAxisAngle(fore, turn))
        a2.copy(fore).multiplyScalar(Math.cos(cock)).addScaledVector(a1, Math.sin(cock))
        point.copy(told).lerp(a2, own).normalize()
        if (hold.fixed) {
          // The whole hand bends with what is part of it.
          const bends = cock - Math.acos(hold.haft.y)
          side.copy(a1).multiplyScalar(Math.cos(bends)).addScaledVector(fore, -Math.sin(bends))
          a1.multiplyScalar(Math.sin(bends)).addScaledVector(fore, Math.cos(bends))
          m.makeBasis(side, a1, deep.crossVectors(side, a1))
          qa.setFromRotationMatrix(m)
          m.makeBasis(side.copy(hold.haft).setY(0).normalize(), Y, deep.crossVectors(side, Y))
          a1.copy(hold.edge).applyQuaternion(qa.multiply(qb.setFromRotationMatrix(m).invert()))
        } else a1.copy(fore).addScaledVector(point, -fore.dot(point)).normalize()
        edge.copy(toldEdge).lerp(a1, own)
        edge.addScaledVector(point, -edge.dot(point)).normalize()
      }
      if (!hold.fixed && n < 5) {
        // As far as the forearm turns, and no further: the weapon gives.
        const is = rollOf(1, fore, thumbIn(fore)), over = beyond(is)
        if (over > 0.001) {
          side0 = over > 1.2 && side0 ? side0 : Math.sign(is - rolls.middle)
          q.setFromAxisAngle(fore, -over * side0)
          point.applyQuaternion(q)
          edge.applyQuaternion(q)
          toward.applyQuaternion(q)
        } else side0 = 0
      }
      slant = hold.fixed ? 0 : MathUtils.clamp(Math.atan2(fore.dot(point), fore.dot(toward)), tips.least, tips.most)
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
    takes,
    lies,
    boardFaces,
    /** For the tests: how a foot stands. */
    feet,
  }
}
