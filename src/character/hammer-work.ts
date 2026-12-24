// A smith at the anvil and a carpenter with mallet and chisel. The blow is
// built from the tool backwards: where its face lands gives the fist, the
// fist gives the wrist and the arm follows, so the shaft always lies in the
// hand as it should. Runs in the actor's frame (right +x, up +y, ahead −z)
// after the clip mixer.
import { CylinderGeometry, Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type Object3D } from 'three'
import { hammerHead, malletHead, shaft, worn } from '../world/workpieces.ts'
import { benches, type Bench, type Point, type Trade } from './benches.ts'
import type { Side } from './fingers.ts'
import { setWorldRotation } from './foot-ik.ts'
import { asideOf, fistOf, reseat } from './grasp.ts'
import { lay, layHand, type Lay } from './haft-hands.ts'
import { boundTurn } from './limb-reach.ts'

/** From the middle of the fist to the middle of the head, and from there to its face. */
export const toHead = 0.285, toFace = { smith: 0.07, shipwright: 0.076 } as const
const chiselLength = 0.21

// A long recovery, a quick downstroke and a short pause on the workpiece.
export function liftAt(seconds: number, ship: boolean) {
  const t = (seconds / (ship ? 0.95 : 1.24)) % 1
  return MathUtils.smoothstep(t, 0.07, 0.68) * (1 - MathUtils.smoothstep(t, 0.7, 0.93))
}

function strikingTool(ship: boolean) {
  const tool = new Group()
  tool.name = ship ? 'oak-mallet' : 'forge-hammer'
  const handle = new Mesh(shaft(0.4), new MeshStandardMaterial({ color: 0x7a5d3f, roughness: 0.82 }))
  handle.position.x = -0.08
  const head = new Mesh(ship ? malletHead() : hammerHead(), ship
    ? new MeshStandardMaterial({ color: 0x7d6446, roughness: 0.88 })
    : new MeshStandardMaterial({ color: 0x5a5651, metalness: 0.5, roughness: 0.55 }))
  head.position.x = toHead
  tool.add(handle, head)
  return tool
}

/** Along +x from the fist: a pair of tongs, or a chisel whose struck end is that way. */
function heldTool(ship: boolean) {
  const tool = new Group()
  tool.name = ship ? 'chisel' : 'forge-tongs'
  const iron = new MeshStandardMaterial({ color: ship ? 0x6b6761 : 0x3f3a36, metalness: 0.5, roughness: 0.55 })
  if (ship) {
    const grip = new Mesh(shaft(0.13, 0.0125), new MeshStandardMaterial({ color: 0x8d6a42, roughness: 0.8 }))
    grip.position.x = -0.035
    const blade = new Mesh(worn(chiselLength - 0.12, 0.006, 0.026, 0.002), iron)
    blade.position.x = -0.035 - (chiselLength - 0.12) / 2
    tool.add(grip, blade)
    return tool
  }
  for (const side of [-1, 1]) {
    // The reins lie together in the fist and cross at the rivet.
    const rein = new Mesh(new CylinderGeometry(0.0065, 0.0075, 0.36, 12), iron)
    rein.rotation.z = -Math.PI / 2
    rein.rotation.y = side * 0.028
    rein.position.set(0.09, 0, side * 0.0075)
    const jaw = new Mesh(worn(0.085, 0.022, 0.011, 0.004), iron)
    jaw.position.set(0.305, 0, side * -0.013)
    jaw.rotation.y = side * -0.06
    tool.add(rein, jaw)
  }
  const rivet = new Mesh(new CylinderGeometry(0.014, 0.014, 0.03, 18), iron)
  rivet.position.x = 0.262
  rivet.rotation.x = Math.PI / 2
  tool.add(rivet)
  return tool
}

/** The iron on the anvil, hot at the far end; the tongs have it by the tail at −z. */
function bar() {
  const iron = new Group()
  iron.name = 'hot-iron'
  const hot = new Mesh(worn(0.034, 0.028, 0.2, 0.01), new MeshBasicMaterial({ color: 0xff8a2e }))
  const dark = new Mesh(worn(0.033, 0.027, 0.13, 0.01), new MeshStandardMaterial({ color: 0x5e2a18, roughness: 0.7 }))
  hot.position.z = 0.04
  dark.position.z = -0.11
  iron.add(hot, dark)
  iron.visible = false
  return iron
}

interface Arm {
  side: Side
  upper: Object3D
  lower: Object3D
  hand: Object3D
  /** How the hand is turned from the forearm when neither is wrung. */
  rest: Quaternion
  /** Where a haft lies in it (`Arm` in haft-hands.ts). */
  fist: Vector3
  aside: number
  tool: Object3D
  lay: Lay
  /** The tool in the hand. */
  own: Quaternion
}

/** Half the thickness of what is in each hand. */
const thick = { Right: 0.016, chisel: 0.0145, tongs: 0.013 } as const

const vec = ([x, y, z]: Point) => new Vector3(x, y, z)
/** A rotation that turns +x to `along` and +y as near to `up` as it can be. */
function frame(along: Vector3, up: Vector3, out = new Quaternion()) {
  const x = along.clone().normalize(), y = up.clone().addScaledVector(x, -up.dot(x)).normalize()
  return out.setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)))
}

export function hammerWork(root: Object3D, trade: Trade, bench = benches[trade]) {
  const ship = trade === 'shipwright'
  const bone = (name: string) => root.getObjectByName('mixamorig' + name)
  const back = ['Spine', 'Spine1', 'Spine2'].flatMap((name) => bone(name) ?? [])
  const neck = bone('Neck')
  const joints = [...back, ...(neck ? [neck] : []), ...(['Right', 'Left'] as const).flatMap((side) => ['Arm', 'ForeArm', 'Hand'].flatMap((name) => bone(side + name) ?? []))]
  const saved = joints.map(() => new Quaternion())

  // Where things are at the blow and at the top of the stroke.
  const down = bench.chisel ? vec(bench.chisel).normalize().negate() : new Vector3(0, -1, 0)
  const struck = vec(bench.at).addScaledVector(down, bench.chisel ? -chiselLength : -0.015)
  // The shaft at the blow: ahead for a hammer, in from the right for a mallet.
  const low = ship ? new Vector3(-0.7, 0.45, -0.62) : new Vector3(-0.2, 0.35, -1)
  low.addScaledVector(down, -low.dot(down)).normalize()
  const lowTurn = frame(low, down), highTurn = frame(new Vector3(0.06, 0.88, 0.36), new Vector3(-0.16, -0.36, -1))
  const lowFist = struck.clone().addScaledVector(down, -toFace[trade]).addScaledVector(low, -toHead)

  // Left hand and tongs, and the bar in line with them.
  const tongs = vec(bench.at).add(new Vector3(-0.37, 0.12, 0.2)), tail = vec(bench.at).add(new Vector3(-0.115, 0, 0.055))
  const hot = ship ? undefined : bar()
  if (hot) root.add(hot)

  let arms: Arm[] | undefined
  // The outfit is put on after this is made, so the hands wait for the first use.
  function prepare() {
    arms = (['Right', 'Left'] as const).flatMap((side) => {
      const [upper, lower, hand] = [bone(side + 'Arm'), bone(side + 'ForeArm'), bone(side + 'Hand')]
      const [a, b] = [boundTurn(root, 'mixamorig' + side + 'ForeArm'), boundTurn(root, 'mixamorig' + side + 'Hand')]
      if (!upper || !lower || !hand || !a || !b) return []
      const tool = side === 'Right' ? strikingTool(ship) : heldTool(ship), unit = 1 / hand.getWorldScale(new Vector3()).x
      const radius = side === 'Right' ? thick.Right : ship ? thick.chisel : thick.tongs, fist = fistOf(hand, radius)
      tool.userData.handle = { at: [0, 0, 0], along: [1, 0, 0], radius }
      tool.scale.setScalar(unit)
      tool.visible = false
      hand.add(tool)
      return [{ side, upper, lower, hand, rest: a.invert().multiply(b), fist, aside: asideOf(hand), tool, lay: lay(), own: new Quaternion() }]
    })
  }

  const basis = new Quaternion(), origin = new Vector3(), size = new Vector3()
  const turn = new Quaternion(), spin = new Quaternion(), before = new Quaternion(), target = new Quaternion()
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), from = new Vector3(), to = new Vector3()
  const wrist = new Vector3(), pole = new Vector3(), fist = new Vector3(), way = new Vector3(), axis = new Vector3(), free = new Vector3()
  const world = (v: Vector3) => v.applyQuaternion(basis).add(origin)
  function point(bone: Object3D, start: Vector3, end: Vector3, aim: Vector3) {
    turn.setFromUnitVectors(from.subVectors(end, start).normalize(), to.subVectors(aim, start).normalize())
    setWorldRotation(bone, turn.multiply(bone.getWorldQuaternion(spin)))
  }
  /** Bends the arm so that the wrist comes to `wrist`, the elbow toward `pole`. */
  function reach({ upper, lower, hand }: Arm) {
    upper.getWorldPosition(a), lower.getWorldPosition(b), hand.getWorldPosition(c)
    const u = a.distanceTo(b), v = b.distanceTo(c)
    way.subVectors(wrist, a)
    const d = MathUtils.clamp(way.length(), Math.abs(u - v) + 0.001, (u + v) * 0.995)
    way.normalize()
    const along = (u * u - v * v + d * d) / (2 * d)
    axis.copy(pole).addScaledVector(way, -pole.dot(way)).normalize()
    const elbow = a.clone().addScaledVector(way, along).addScaledVector(axis, Math.sqrt(Math.max(0, u * u - along * along)))
    point(upper, a, b, elbow)
    lower.getWorldPosition(b), hand.getWorldPosition(c)
    point(lower, b, c, wrist)
  }
  /**
   * Puts the hand round its tool, which lies as `target` with the fist at
   * `fist`, its +x on the thumb's side: the shaft slants across the palm as
   * the forearm comes to it. The face of a hammer looks the way the knuckles
   * do; what the left hand holds it may take hold of from any side.
   */
  function place(arm: Arm, blend: number, dt: number) {
    const { side, upper, lower, hand, rest, tool, own } = arm
    const shoulder = upper.getWorldPosition(from), long = shoulder.distanceTo(lower.getWorldPosition(b)), fore = b.distanceTo(hand.getWorldPosition(free))
    hand.getWorldQuaternion(before)
    pole.applyQuaternion(basis)
    layHand({ side: side === 'Right' ? 1 : -1, shoulder, upper: long, lower: fore, palm: arm.fist, aside: arm.aside, pole }, fist,
      axis.set(1, 0, 0).applyQuaternion(target), arm.lay, dt, turn, wrist, way, side === 'Right' ? to.set(0, 1, 0).applyQuaternion(target) : undefined)
    pole.copy(way)
    if (side === 'Left') frame(axis, arm.lay.fingers, target)
    // The tool stays in the hand also on its way to the work.
    tool.quaternion.copy(own.copy(turn).invert().multiply(target))
    reseat(tool)
    target.copy(turn).slerp(before, 1 - blend)
    wrist.lerp(free, 1 - blend)
    reach(arm)
    // The forearm turns with the hand, so the wrist is not wrung.
    lower.getWorldQuaternion(spin)
    turn.copy(spin).multiply(rest).invert().premultiply(target)
    lower.getWorldPosition(b), hand.getWorldPosition(c)
    axis.subVectors(c, b).normalize()
    const twist = 2 * Math.atan2(turn.x * axis.x + turn.y * axis.y + turn.z * axis.z, turn.w)
    const near = Math.atan2(Math.sin(twist), Math.cos(twist))
    setWorldRotation(lower, turn.setFromAxisAngle(axis, near * 0.6 * blend).multiply(spin))
    setWorldRotation(hand, target)
  }

  let weight = 0, time = 0, applied = false
  return {
    /** Where the face lands, from between the actor's feet. */
    struck,
    restore() {
      if (applied) joints.forEach((joint, i) => joint.quaternion.copy(saved[i]!))
      applied = false
    },
    update(active: boolean, clipTime: number, dt: number) {
      weight = MathUtils.clamp(weight + (active ? dt : -dt) / 0.4, 0, 1)
      if (active) time = clipTime
      if (!arms && active) prepare()
      const held = weight > 0.5
      for (const { tool } of arms ?? []) tool.visible = held
      if (hot) hot.visible = held
      if (!weight || !arms) {
        for (const { lay } of arms ?? []) lay.fingers.set(0, 0, 0)
        return
      }
      const blend = MathUtils.smoothstep(weight, 0, 1)
      joints.forEach((joint, i) => saved[i]!.copy(joint.quaternion))
      applied = true
      root.updateWorldMatrix(true, true)
      root.getWorldQuaternion(basis), root.getWorldPosition(origin), root.getWorldScale(size)
      const lift = liftAt(time, ship)
      if (hot) {
        hot.position.set(...bench.at).divideScalar(size.x)
        hot.scale.setScalar(1 / size.x)
        hot.rotation.y = Math.atan2(tail.x - tongs.x, tail.z - tongs.z)
      }
      // Bent to the work, a little further with the blow, the right shoulder first.
      const stoop = blend * (MathUtils.clamp((1.22 - bench.at[1]) * 1.15, 0.06, 0.6) + 0.07 * (1 - lift))
      for (const joint of back) {
        turn.setFromAxisAngle(axis.set(1, 0, 0).applyQuaternion(basis), -stoop / back.length)
        spin.setFromAxisAngle(axis.set(0, 1, 0), (blend * (ship ? 0.14 - 0.2 * lift : 0.34 - 0.36 * lift)) / back.length)
        setWorldRotation(joint, turn.premultiply(spin).multiply(joint.getWorldQuaternion(before)))
      }
      // Eyes on the work.
      if (neck) setWorldRotation(neck, turn.setFromAxisAngle(axis.set(1, 0, 0).applyQuaternion(basis), -0.16 * blend).multiply(neck.getWorldQuaternion(before)))
      for (const arm of arms) {
        if (arm.side === 'Right') {
          // The hand leads on the way down and the head follows through.
          const cock = 1 - (1 - lift) ** 1.7
          arm.upper.getWorldPosition(a)
          fist.set(0.05, -0.07, -0.29).applyQuaternion(basis).add(a)
          fist.lerp(world(b.copy(lowFist)), 1 - lift)
          target.slerpQuaternions(lowTurn, highTurn, cock).premultiply(basis)
          pole.set(0.7, -0.8, 0.3)
        } else {
          const jolt = 0.008 * (1 - MathUtils.smoothstep(lift, 0, 0.12))
          if (ship) {
            to.copy(down).negate()
            fist.copy(struck).addScaledVector(down, 0.09 + jolt)
          } else {
            // The tongs reach from the left hand to the tail of the bar.
            fist.copy(tongs).addScaledVector(down, jolt)
            to.subVectors(tail, tongs)
          }
          target.setFromUnitVectors(axis.set(1, 0, 0), to.applyQuaternion(basis).normalize())
          world(fist)
          if (ship) pole.set(-1, -0.45, 0.1)
          else pole.set(-0.5, -1, 0.3)
        }
        place(arm, blend, dt)
      }
    },
  }
}
