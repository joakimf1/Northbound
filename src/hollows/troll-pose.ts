import { Vector3, type Object3D } from 'three'
import { solveTwoBone } from '../character/foot-ik.ts'
import type { StoneDuel } from './duel.ts'

const ease = (t: number) => {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

// Layer a hand-authored unarmed stroke over the chief's breathing clip. The
// rig is uniformly scaled. All goals below are in its unscaled metre space.
export function trollPose(model: Object3D) {
  const bone = (name: string) => model.getObjectByName('mixamorig' + name)!
  const hips = bone('Hips'),
    chest = bone('Spine2'),
    spine = bone('Spine')
  const limbs = ['Left', 'Right'].map((s, i) => ({
    sign: i ? -1 : 1,
    arm: bone(s + 'Arm'),
    elbow: bone(s + 'ForeArm'),
    hand: bone(s + 'Hand'),
    thigh: bone(s + 'UpLeg'),
    knee: bone(s + 'Leg'),
    foot: bone(s + 'Foot'),
    plant: v(),
    goal: v(),
  }))
  const joints = [
    hips,
    chest,
    spine,
    ...limbs.flatMap((l) => [l.arm, l.elbow, l.hand, l.thigh, l.knee, l.foot]),
  ]
  const original = joints.map((j) => ({ q: j.quaternion.clone(), p: j.position.clone() }))
  let applied = false
  function restore() {
    if (!applied) return
    joints.forEach((j, i) => {
      j.position.copy(original[i]!.p)
      j.quaternion.copy(original[i]!.q)
    })
    applied = false
  }
  function pose(fight: StoneDuel, yieldTime = 0) {
    if (!fight.fighting) return
    applied = true
    joints.forEach((j, i) => {
      original[i]!.p.copy(j.position)
      original[i]!.q.copy(j.quaternion)
    })
    for (const l of limbs) l.foot.getWorldPosition(l.plant)
    const bow = ease((1.85 - yieldTime) / 0.56) * ease(yieldTime / 0.5)
    const m = yieldTime > 0 ? undefined : fight.move,
      t = fight.elapsed
    const hammer = m?.name === 'hammer',
      side = m?.name === 'backhand' ? 1 : -1
    const drive = m ? (hammer ? 0.32 : 0.25) : 0
    const wind = m ? ease(t / (m.wind - drive)) : 0
    const hit = m ? ease((t - m.wind + drive) / drive) : 0
    const carry = m ? ease((t - m.wind) / 0.23) : 0
    const settle = m ? 1 - ease((t - m.wind - 0.24) / (m.recover - 0.24)) : 0
    const pull = wind * (1 - hit) * settle,
      through = hit * settle
    const flinch = yieldTime > 0 ? 0 : ease(fight.recoil / 0.38)
    const lean = 0.48 * bow + (hammer ? 0.53 : 0.26) * through - 0.13 * pull - 0.19 * flinch
    const twist = hammer ? 0 : side * (0.6 * pull - (0.34 + 0.42 * carry) * through)
    const shift = v(
      0.07 * twist,
      -0.29 * bow - 0.09 * pull - (hammer ? 0.24 : 0.095) * through,
      0.28 * through - 0.05 * pull - 0.08 * flinch,
    )
    const parent = hips.parent!
    hips.position.add(
      parent.worldToLocal(model.localToWorld(shift)).sub(parent.worldToLocal(model.localToWorld(v()))),
    )
    spine.rotateX(lean * 0.64)
    chest.rotateX(lean * 0.36)
    spine.rotateY(twist * 0.55)
    chest.rotateY(twist * 0.45)
    for (const l of limbs) {
      solveTwoBone(l.thigh, l.knee, l.foot, l.plant, v(1, 0, 0))
      const s = l.sign
      const goal = l.goal.set(0.32 * s, 1.19, 0.39)
      if (hammer) {
        goal.lerp(v(s * 0.16, 2.04, 0.19), pull)
        goal.lerp(v(s * 0.15, 0.69 - 0.26 * carry, 1.15 - 0.19 * carry), through)
      } else if (side === s) {
        goal.lerp(v(s * 0.78, 1.37, -0.09), pull)
        goal.lerp(v(s * (0.02 - 0.68 * carry), 0.86 - 0.13 * carry, 1.09 - 0.44 * carry), through)
      } else goal.y += 0.13 * pull
      goal.z -= flinch * 0.17
      goal.lerp(v(s * 0.33, 0.59, 0.5), bow)
      if (!fight.turn && fight.delay > 0)
        goal.lerp(model.worldToLocal(l.hand.getWorldPosition(v())), ease(fight.delay / 0.35))
      solveTwoBone(l.arm, l.elbow, l.hand, model.localToWorld(goal), v(0, s, 0))
    }
  }
  return { restore, pose }
}
