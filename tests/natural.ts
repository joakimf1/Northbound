// Whether a body could stand and move like that. Measures one frame of a
// posed figure on the shared skeleton: how far the joints are bent beside
// what a person's bend, whether the legs cross or the feet leave the balance,
// and whether what is held goes through the one who holds it.
import { Quaternion, Vector3, type Bone, type Object3D, type SkinnedMesh } from 'three'
import { boardRadius } from '../src/character/shield-grip.ts'

const degrees = 180 / Math.PI
const v = () => new Vector3()

/** The nearest that two segments come to each other. */
export function apart(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3) {
  let best = Infinity
  const a = v(), b = v(), along = q2.clone().sub(p2)
  // Good to a few millimetres over the length of a limb.
  for (let i = 0; i <= 12; i++) {
    a.lerpVectors(p1, q1, i / 12)
    const t = Math.min(1, Math.max(0, a.clone().sub(p2).dot(along) / (along.lengthSq() || 1)))
    best = Math.min(best, a.distanceTo(b.copy(p2).addScaledVector(along, t)))
  }
  return best
}

export interface Held {
  /** The weapon from its lower end to its tip. */
  haft?: readonly [Vector3, Vector3]
  /** The board of a shield: its middle, the way it faces and its radius. */
  shield?: { at: Vector3; faces: Vector3; radius: number }
  /** A sheathed weapon from its lower end to its tip. */
  hung?: readonly [Vector3, Vector3]
}

/** The board of a shield in src/items/item-models.ts. */
export const boardOf = (shield: Object3D) => ({
  at: shield.localToWorld(new Vector3(-0.045, 0.12, 0)), faces: new Vector3(-1, 0, 0).transformDirection(shield.matrixWorld), radius: boardRadius(shield),
})

/** How the palm and the back of a hand lie in the hand bone of a skeleton. */
export interface Hands {
  /** Out of the palm and along the fingers, in the right hand's frame. */
  palm: Vector3
  fingers: Vector3
}
/** Brand's hands lie otherwise in their bones. */
export const frostfangHands: Hands = { palm: new Vector3(0, 0, 1), fingers: new Vector3(0, 1, 0) }
export const travellerHands: Hands = { palm: new Vector3(0, 0, -1), fingers: new Vector3(0, 1, 0) }

export function measure(root: Object3D, model: Object3D, held: Held = {}, hands = travellerHands) {
  const bone = (name: string) => (model.getObjectByName('mixamorig' + name) ?? model.getObjectByName(name))!
  const at = (name: string) => bone(name).getWorldPosition(v())
  const inverse = root.getWorldQuaternion(new Quaternion()).invert(), origin = root.getWorldPosition(v())
  const own = (p: Vector3) => p.clone().sub(origin).applyQuaternion(inverse)
  const scale = (at('RightArm').distanceTo(at('RightForeArm')) + at('RightForeArm').distanceTo(at('RightHand'))) / 0.562

  const wrist = (side: 'Left' | 'Right') => {
    const turn = bone(side + 'Hand').getWorldQuaternion(new Quaternion())
    const one = side === 'Right' ? 1 : -1
    const own = (d: Vector3) => v().set(d.x * one, d.y, d.z).applyQuaternion(turn)
    const upper = at(side + 'ForeArm').sub(at(side + 'Arm')).normalize(), fore = at(side + 'Hand').sub(at(side + 'ForeArm')).normalize()
    // Neutral is the thumb up and the palm toward the middle, square to the
    // plane of the elbow. To the front of it the palm turns down.
    const elbow = Math.acos(Math.min(1, Math.max(-1, upper.dot(fore)))) * degrees
    const inward = v().crossVectors(upper, fore).normalize().multiplyScalar(-one)
    const palm = own(hands.palm)
    palm.addScaledVector(fore, -palm.dot(fore)).normalize()
    const twist = Math.atan2(v().crossVectors(inward, palm).dot(fore) * one, inward.dot(palm)) * degrees
    return { bend: own(hands.fingers).angleTo(fore) * degrees, twist: elbow > 20 ? twist : 0, elbow }
  }

  const hips = own(at('Hips'))
  const feet = (['Left', 'Right'] as const).map((s) => ({ ankle: own(at(s + 'Foot')), toe: own(at(s + 'ToeBase')), knee: own(at(s + 'Leg')), hip: own(at(s + 'UpLeg')) }))
  const [l, r] = feet as [(typeof feet)[0], (typeof feet)[0]]
  const shins = apart(l.knee, l.ankle, r.knee, r.ankle) / scale
  const thighs = apart(l.hip.clone().lerp(l.knee, 0.35), l.knee, r.hip.clone().lerp(r.knee, 0.35), r.knee) / scale
  // How far the weight is outside the line between the feet.
  const line = r.ankle.clone().sub(l.ankle).setY(0)
  const t = Math.min(1, Math.max(0, hips.clone().sub(l.ankle).setY(0).dot(line) / (line.lengthSq() || 1)))
  const balance = hips.clone().sub(l.ankle.clone().addScaledVector(line, t)).setY(0).length() / scale
  /** Which way the toes point beside the knee, seen from above. */
  const knee = Math.max(...feet.map(({ hip, knee, ankle, toe }) => {
    const out = knee.clone().sub(hip.clone().lerp(ankle, 0.5))
    if (out.length() < 0.07 * scale) return 0
    const a = out.setY(0), b = toe.clone().sub(ankle).setY(0)
    return a.length() < 0.05 ? 0 : a.angleTo(b) * degrees
  }))

  const yaw = (a: Vector3, b: Vector3) => Math.atan2(b.z - a.z, b.x - a.x) * degrees
  const wind = (x: number) => ((x + 540) % 360) - 180
  const twist = Math.abs(wind(yaw(own(at('LeftArm')), own(at('RightArm'))) - yaw(l.hip, r.hip)))

  // What is held against the trunk, the head and the legs.
  const trunk = [at('Hips').lerp(at('Spine'), 0.2), at('Neck').lerp(at('Spine2'), 0.4)] as const
  const head = at('Head').add(v().set(0, 0.09 * scale, 0))
  const legs = (['Left', 'Right'] as const).flatMap((s) => [[at(s + 'UpLeg').lerp(at(s + 'Leg'), 0.25), at(s + 'Leg')], [at(s + 'Leg'), at(s + 'Foot')]] as [Vector3, Vector3][])
  const { haft, shield, hung } = held
  const room = { trunk: Infinity, head: Infinity, legs: Infinity, board: Infinity, shield: Infinity, elbow: Infinity, forearm: Infinity, hilt: Infinity, tilt: 0 }
  if (haft) {
    room.trunk = apart(...haft, ...trunk) / scale
    room.head = apart(...haft, head, head.clone().add(v().set(0, 0.01, 0))) / scale
    room.legs = Math.min(...legs.map((s) => apart(...haft, ...s))) / scale
  }
  if (shield) {
    /** How deep a limb of this thickness is in the board, or its boss. */
    const through = (a: Vector3, b: Vector3, thick: number) => {
      let deep = -Infinity
      for (let i = 0; i <= 16; i++) {
        const p = a.clone().lerp(b, i / 16).sub(shield.at)
        const out = p.dot(shield.faces)
        if (p.addScaledVector(shield.faces, -out).length() < shield.radius * 0.95) deep = Math.max(deep, thick - Math.abs(out))
      }
      return deep
    }
    room.shield = -Math.max(...legs.map((s) => through(...s, 0.06 * scale)), through(...trunk, 0.1 * scale), through(head, head, 0.09 * scale))
    room.tilt = Math.asin(Math.min(1, Math.abs(shield.faces.y))) * degrees
    // The arm that carries it is behind it.
    room.elbow = -at('LeftForeArm').sub(shield.at).dot(shield.faces) / scale
    // It goes into the hole behind the boss, 6 cm wide, and never through
    // the wood.
    const from = at('LeftHand'), to = at('LeftForeArm')
    for (let i = 0; i <= 16; i++) {
      const p = from.clone().lerp(to, i / 16).sub(shield.at), out = p.dot(shield.faces)
      if (p.addScaledVector(shield.faces, -out).length() > 0.05 * scale) room.forearm = Math.min(room.forearm, -out / scale - 0.04)
    }
    if (haft) {
      const [a, b] = haft.map((p) => p.clone().sub(shield.at).dot(shield.faces)) as [number, number]
      if (a * b < 0) {
        const hit = haft[0].clone().lerp(haft[1], a / (a - b))
        room.board = hit.distanceTo(shield.at) - shield.radius
      }
    }
  }
  // The arms hang and swing clear of what is at the hip or on the back.
  if (hung) for (const side of ['Left', 'Right'] as const) {
    const elbow = at(side + 'ForeArm'), hand = at(side + 'Hand')
    hand.add(hand.clone().sub(elbow).normalize().multiplyScalar(0.09 * scale))
    room.hilt = Math.min(room.hilt, apart(...hung, at(side + 'Arm'), elbow) / scale, apart(...hung, elbow, hand) / scale)
  }
  return {
    right: wrist('Right'), left: wrist('Left'), shins, thighs, balance, knee, twist, room,
    /** To the right of each other: below 0 the feet are crossed. */
    wide: (r.ankle.x - l.ankle.x) / scale,
    long: Math.abs(r.ankle.z - l.ankle.z) / scale,
  }
}
export type Measured = ReturnType<typeof measure>

/**
 * The worst places where a posed skin tears or cuts through itself: how much
 * longer an edge has become, in metres, where its ends hang on different
 * bones.
 */
export function flaps(mesh: SkinnedMesh, longest: number, differs: number) {
  const { index, attributes: { position, skinIndex, skinWeight } } = mesh.geometry
  mesh.updateWorldMatrix(true, false)
  mesh.skeleton.update()
  const places = new Map<number, Vector3>()
  const place = (i: number) => {
    if (!places.has(i)) places.set(i, mesh.getVertexPosition(i, v()).applyMatrix4(mesh.matrixWorld))
    return places.get(i)!
  }
  const weights = (i: number) => {
    const all = new Map<Bone, number>()
    for (let k = 0; k < 4; k++) {
      const b = mesh.skeleton.bones[skinIndex!.getComponent(i, k)]!, w = skinWeight!.getComponent(i, k)
      if (w) all.set(b, (all.get(b) ?? 0) + w)
    }
    return all
  }
  let count = 0
  for (let i = 0; i < index!.count; i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = index!.getX(i + e), b = index!.getX(i + ((e + 1) % 3))
      if (a > b || place(a).distanceTo(place(b)) < longest) continue
      const wa = weights(a), wb = weights(b)
      const other = [...new Set([...wa.keys(), ...wb.keys()])].reduce((s, j) => s + Math.abs((wa.get(j) ?? 0) - (wb.get(j) ?? 0)), 0) / 2
      if (other > differs) count++
    }
  }
  return count
}

/** The most any joint turns from one look to the next, in degrees, and which. */
export function hurry(model: Object3D) {
  const bones: Object3D[] = []
  model.traverse((node) => { if ((node as { isBone?: boolean }).isBone && !/Thumb|Index|Middle|Ring|Pinky|Toe|_end/.test(node.name)) bones.push(node) })
  const was = bones.map((bone) => bone.quaternion.clone())
  return () => {
    let most = 0, which = ''
    bones.forEach((bone, i) => {
      const turned = was[i]!.angleTo(bone.quaternion) * degrees
      if (turned > most) [most, which] = [turned, bone.name.replace('mixamorig', '')]
      was[i]!.copy(bone.quaternion)
    })
    return { most, which }
  }
}

/**
 * What no one could do or should be seen doing: the least or the most of
 * every measure, with room for the thickness of cloth and rounding.
 */
export const limits = {
  rightWrist: [0, 62], leftWrist: [0, 62], rightForearm: [-102, 102], leftForearm: [-105, 105],
  shins: [0.13, Infinity], thighs: [0.16, Infinity], feetApart: [0.02, Infinity], balance: [0, 0.22], waist: [0, 50],
  // The weapon from the middle of the body, the head and the legs, and from
  // the board it would go through.
  trunk: [0.08, Infinity], head: [0.095, Infinity], legs: [0.03, Infinity], board: [-0.045, Infinity],
  // The shield from the body, and in front of the elbow that carries it.
  shield: [0, Infinity], elbow: [0.05, Infinity],
  forearm: [-0.005, Infinity], hilt: [0.07, Infinity],
  // Degrees the board leans from upright.
  tilt: [0, 35],
  // Degrees any joint turns in a sixtieth of a second.
  jump: [0, 52],
} as const satisfies Record<string, readonly [number, number]>
export type Fault = keyof typeof limits

/** Collects the worst of every measure over a movement. */
export function watch(root: Object3D, model: Object3D, hands = travellerHands, own: Partial<Record<Fault, readonly [number, number]>> = {}) {
  const hurried = hurry(model)
  const worst = new Map<Fault, { off: number; says: string }>()
  return {
    see(held: Held, when: string, { jumps = true } = {}) {
      const o = measure(root, model, held, hands), { most: jump, which } = hurried()
      const found: Record<Fault, number> = {
        rightWrist: o.right.bend, leftWrist: o.left.bend, rightForearm: o.right.twist, leftForearm: o.left.twist,
        shins: o.shins, thighs: o.thighs, feetApart: o.wide, balance: o.balance, waist: o.twist, ...o.room, jump: jumps ? jump : 0,
      }
      for (const [name, value] of Object.entries(found) as [Fault, number][]) {
        const [least, most] = own[name] ?? limits[name]
        // A number that is none hides the whole figure.
        const off = Number.isNaN(value) ? Infinity : Math.max(least - value, value - most)
        if (off > 0 && off > (worst.get(name)?.off ?? 0)) worst.set(name, { off, says: `${name}${name === 'jump' ? ` of ${which}` : ''} ${value.toFixed(Math.abs(value) > 3 ? 0 : 2)} at ${when}` })
      }
    },
    /** The faults seen so far, forgotten when told. */
    faults() {
      const all = [...worst.values()].map(({ says }) => says)
      worst.clear()
      return all
    },
  }
}
