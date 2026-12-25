import { haftPose } from './haft.ts'
import { twoHands, javelin, ravenbite } from '../items/armoury.ts'
import { applyFinish } from '../items/finishes.ts'
import { Box3, Euler, MathUtils, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three'
import { heldProps } from '../items/ravnhavn-set.ts'
import { registry } from '../items/kit.ts'
import { Equipment } from '../items/equipment.ts'
import { itemModel } from '../items/item-models.ts'
import { gear } from './gear.ts'
import { solveTwoBone, setWorldRotation } from './foot-ik.ts'
import { handleOf, seatIn } from './grasp.ts'
import { itemBoard, layShield, seatShield } from './shield-grip.ts'
import type { Strike } from './strike.ts'

// How a weapon lies in the fist at rest, in the hand's own frame.
const across = new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2, 'ZYX'))

/** From the fist to the end of what is held, in metres. */
export function reachOf(node?: Object3D): number {
  return node?.userData.blade?.[1] ?? heldProps.get(node?.name.slice(5) ?? '') ?? 0.88
}

/** What is in the right hand: an item that is held, or the seax. */
export const inHand = (hand: Object3D) => hand.children.find((node) =>
  node.visible && (node.name === 'gear:northbound:seax' || (node.name.startsWith('gear:') && heldProps.has(node.name.slice(5)))))

/** The shield on the left arm, whichever it is. */
export const onArm = (hand: Object3D) => hand.children.find((node) =>
  node.visible && node.name.startsWith('gear:') && registry.find(node.name.slice(5))?.equip?.family === 'shield')

/** The ends of a weapon along its length, in its own frame. */
function span(prop: Object3D): readonly [number, number] {
  return (prop.userData.span ??= (() => {
    prop.updateWorldMatrix(true, true)
    const all = new Box3(), one = new Box3(), out = new Matrix4().copy(prop.matrixWorld).invert()
    prop.traverse((node) => {
      const { geometry } = node as Mesh
      if (!geometry) return
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      all.union(one.copy(geometry.boundingBox!).applyMatrix4(new Matrix4().multiplyMatrices(out, node.matrixWorld)))
    })
    return [all.min.y, all.max.y]
  })()) as readonly [number, number]
}

/** From the middle of a sheathed haft to the middle of the arm beside it. */
const besideHip = 0.082

// How weapons and shields are carried and held in guard: a layer over the
// clip. The strokes themselves are in fight-body.ts. Preserve the mixer's
// rotations even on frames where a stationary clip does not rewrite them.
export function propPose(root: Object3D) {
  const rotation = new Quaternion()
  const target = new Vector3()
  const axis = new Vector3()
  const basis = new Quaternion()
  const animated = new Vector3()
  const angles = new Euler()
  const faces = new Vector3(), local = new Vector3()
  const palm = new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, -Math.PI / 2, 'YXZ'))
  const arms = ['Right', 'Left'].map((side) => {
    const joint = (part: string) => root.getObjectByName('mixamorig' + side + part)!
    return { arm: joint('Arm'), fore: joint('ForeArm'), hand: joint('Hand') }
  })
  const haft = haftPose(arms)
  const joints = arms.flatMap(({ arm, fore, hand }) => [arm, fore, hand])
  const saved = joints.map(() => new Quaternion())
  const hips = root.getObjectByName('mixamorigHips')
  const low = new Vector3(), high = new Vector3(), elbow = new Vector3(), knuckles = new Vector3(), shoulder = new Vector3(), at = new Vector3()
  let applied = false
  /** What hangs at the hip, sheathed. */
  function hung() {
    for (const child of hips?.children ?? []) {
      if ((child as { isBone?: boolean }).isBone) continue
      let found: Object3D | undefined
      child.traverseVisible((node) => { if (node.name.startsWith('gear:')) found = node })
      if (found) return found
    }
  }
  /** The right arm hangs, and swings, outside a hilt at the hip. */
  function clearHilt(prop: Object3D) {
    const { arm, fore, hand } = arms[0]!, [rear, front] = span(prop)
    const own = (p: Vector3) => p.applyQuaternion(basis)
    basis.invert()
    own(prop.localToWorld(low.set(0, rear, 0)))
    own(prop.localToWorld(high.set(0, front, 0))).sub(low)
    own(fore.getWorldPosition(elbow))
    own(hand.getWorldPosition(knuckles)).sub(elbow)
    knuckles.addScaledVector(target.copy(knuckles).normalize(), 0.09)
    own(arm.getWorldPosition(shoulder))
    basis.invert()
    const flat = high.y * high.y + high.z * high.z + 1e-6
    let out = 0
    for (let i = 0; i <= 10; i++) {
      at.copy(elbow).addScaledVector(knuckles, i / 10)
      // The nearest place on the haft as seen from the side, and its end.
      const near = MathUtils.clamp(((at.y - low.y) * high.y + (at.z - low.z) * high.z) / flat, 0, 1)
      for (const t of [near, high.x > 0 ? 1 : 0]) {
        const off = Math.hypot(at.y - low.y - t * high.y, at.z - low.z - t * high.z) / besideHip
        if (off >= 1) continue
        const short = low.x + t * high.x + besideHip * Math.sqrt(1 - off * off) - at.x
        out = Math.max(out, short / Math.max(0.15, shoulder.y - at.y))
      }
    }
    if (out <= 0) return
    axis.set(0, 0, 1).applyQuaternion(basis)
    rotation.setFromAxisAngle(axis, Math.min(0.4, out)).multiply(arm.getWorldQuaternion(turned))
    setWorldRotation(arm, rotation)
  }
  const turned = new Quaternion()
  const restore = () => {
    if (!applied) return
    joints.forEach((joint, i) => joint.quaternion.copy(saved[i]!))
    applied = false
  }
  /** `rests`: false while the hand goes to the hilt, to draw or to sheathe. */
  function update(strike?: Strike, guard = 0, ready = 0, direction = 0, rests = true) {
    const right = arms[0]!
    const left = arms[1]!
    if (joints.some((joint) => !joint)) return
    const prop = right.hand.children.find((node) =>
      node.visible && node.name.startsWith('gear:') && heldProps.has(node.name.slice(5)))
    const shield = onArm(left.hand)
    const hilt = !prop && rests ? hung() : undefined
    if (!prop && !shield && !hilt) return
    joints.forEach((joint, i) => saved[i]!.copy(joint.quaternion))
    applied = true
    root.getWorldQuaternion(basis)
    if (hilt) clearHilt(hilt)
    // Recorded strokes, the kick and the shove, move the arms themselves.
    const clip = strike?.recorded ?? 0
    function poseArm(side: number, x: number, y: number, z: number, orientation?: Quaternion) {
      const { arm, fore, hand } = arms[side]!
      arm.getWorldPosition(target)
      axis.set(x, y, z).applyQuaternion(basis)
      target.add(axis)
      // Keep a share of the clip's arm swing, including the guard's shield push.
      hand.getWorldPosition(animated)
      const sway = side === 1 ? .36 : .2
      target.lerp(animated, MathUtils.lerp(sway, side === 1 && strike?.form.clip ? .3 : .06, strike?.weight ?? 0))
      axis.set(side === 0 ? 1 : -1, 0, 0).applyQuaternion(basis)
      solveTwoBone(arm, fore, hand, target, axis)
      if (orientation) setWorldRotation(hand, orientation.premultiply(basis))
    }

    if (prop) {
      const id = prop.name.slice(5)
      const spear = id === 'northbound:spear' || id===javelin
      const axe = id===ravenbite || id==='northbound:bearded-axe' || id === 'northbound:broad-axe' || id === 'northbound:hand-axe'
      const scale = right.hand.getWorldScale(axis).x
      seatIn(right.hand, prop, across, prop.position).divideScalar(scale)
      prop.quaternion.copy(across)
      prop.userData.blade ??= [spear ? 1 : axe ? .32 : .1, heldProps.get(id)]
      if (twoHands(id)) {
        haft(basis,id==='northbound:hunting-spear',guard,ready,handleOf(prop).radius)
        return
      }
      let tilt = spear ? -.14 : -.52
      let yaw = -.18
      let x = .17
      let y = -.37 + .075 * ready
      let z = -.24 - .06 * ready
      if (!strike?.playing && !guard && !spear && strike) {
        // Let the hand drop beside the thigh and bring the point forward as
        // the weapon comes up. Keep it outboard of the leg during a stride.
        tilt -= (1-ready)*1.35
        x += (1-ready)*.04
        z += (1-ready)*.15
      }
      if (!strike?.playing && guard>0 && !shield) {
        x-=.23*guard
        y+=.36*guard
        z-=.11*guard
        yaw+=1.29*guard+direction*.58
        tilt-=.5*guard
      }
      // Kicking, the weapon arm swings back for balance.
      x += .1 * clip
      z += .12 * clip
      rotation.setFromEuler(angles.set(tilt, yaw, 0, 'YXZ'))
      rotation.multiply(palm)
      poseArm(0, x, y, z, rotation)
    }
    if (shield) {
      const [brace, met] = strike?.form.hit ?? [0, 0]
      const bash = strike?.playing && strike.kind==='bash' ? MathUtils.smoothstep(strike.time,brace-.42,brace+.08)
        *(1-MathUtils.smoothstep(strike.time,met,met+.45)) : 0
      const cover=Math.max(guard,bash)
      // Carried, it covers his left side; in guard it is before him.
      const turned = -.62 - .95 * cover + direction * .51
      faces.set(-Math.cos(turned), .02, Math.sin(turned)).applyQuaternion(basis)
      poseArm(1, -.2 + cover * .12 + .19 * bash - .23*direction, -.38 + .25 * cover, -.17 - .33 * cover - .24 * bash)
      // The knuckles behind the boss and the wrist in line with the arm.
      left.hand.getWorldPosition(target).sub(left.fore.getWorldPosition(axis)).normalize()
      layShield(itemBoard, target, faces, rotation, local)
      setWorldRotation(left.hand, rotation)
      seatShield(shield, local)
    }
  }
  return { restore, update }
}

const outfits = [
  ['guard', 'sword', true],
  ['hunter', 'spear', false],
  ['chieftain', 'broad-axe', false],
] as const

export function residentProps(group: Object3D) {
  const actors = outfits.flatMap(([role, item, shield]) => {
    const root = group.getObjectByName('ravnhavn:npc/' + role)
    if (!root) return []
    const equipment = Equipment.from(registry, {
      'mainHand/0': { item: 'northbound:' + item, count: 1 },
      ...(shield && { 'offHand/0': { item: 'northbound:round-shield', count: 1 } }),
    })
    gear(root, 'meshy-humanoid-v1', definition => {
      const model = itemModel(definition)
      if (model) applyFinish(model, role === 'guard' ? 'Fjord' : 'Pine')
      return model
    }).sync(equipment)
    return [{ root, pose: propPose(root) }]
  })
  return {
    restore() { for (const actor of actors) actor.pose.restore() },
    update() { for (const actor of actors) if (actor.root.visible) actor.pose.update() },
  }
}
