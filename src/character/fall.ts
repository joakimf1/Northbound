import { Object3D, Quaternion, Vector3 } from 'three'
import { setWorldRotation } from './foot-ik.ts'
import { smoothStep } from './traversal.ts'

const joints = [
  'Hips',
  'Spine2',
  'Head',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
]
const radii = [
  0.145, 0.17, 0.153, 0.12, 0.085, 0.068, 0.12, 0.085, 0.068, 0.11, 0.097, 0.08, 0.11, 0.097, 0.08,
]
const links = [
  [0, 1],
  [1, 2],
  [3, 4],
  [4, 5],
  [6, 7],
  [7, 8],
  [9, 10],
  [10, 11],
  [12, 13],
  [13, 14],
] as const
const braces = [
  [0, 2],
  [0, 3],
  [0, 6],
  [1, 3],
  [1, 6],
  [3, 6],
  [0, 9],
  [0, 12],
  [9, 12],
  [1, 9],
  [1, 12],
  [3, 12],
  [6, 9],
] as const
const dt = 1 / 90

// A short nonlethal ragdoll. Distance constraints keep the torso and pelvis
// together. The rig keeps its actual bone lengths: only the hips translate.
export function fallRig(model: Object3D, ground: (x: number, z: number) => number) {
  const nodes = joints.map((name) => model.getObjectByName('mixamorig' + name))
  if (nodes.some((n) => !n)) return
  const bones = nodes as Object3D[]
  const hips = bones[0]!
  const rest = bones.map(() => new Quaternion())
  const pos = new Vector3()
  const particles = bones.map((bone, i) => ({
    bone,
    p: new Vector3(),
    old: new Vector3(),
    radius: radii[i]!,
    mass: i < 2 ? 0.38 : 1,
  }))
  const rods = [...links, ...braces].map(([a, b]) => ({
    a: particles[a]!,
    b: particles[b]!,
    length: 0,
  }))
  const axes = links.map(([a, b]) => ({
    a: particles[a]!,
    b: particles[b]!,
    q: new Quaternion(),
    dir: new Vector3(),
  }))
  const delta = new Vector3(),
    target = new Vector3(),
    turn = new Quaternion(),
    world = new Quaternion()
  let applied = false,
    live = false,
    bank = 0
  function restore() {
    if (!applied) return
    hips.position.copy(pos)
    bones.forEach((b, i) => b.quaternion.copy(rest[i]!))
    applied = false
  }
  function launch(yaw: number) {
    live = true
    bank = 0
    for (const [i, n] of particles.entries()) {
      n.bone.getWorldPosition(n.p)
      const kick = i < 9 ? 1.98 : i === 11 || i === 14 ? -0.44 : 0.62
      const side = i === 5 || i === 11 ? -0.64 : i === 8 || i === 14 ? 0.64 : 0.1
      const x = Math.sin(yaw) * kick + Math.cos(yaw) * side
      const z = Math.cos(yaw) * kick - Math.sin(yaw) * side
      n.old.copy(n.p).sub(delta.set(x, i < 9 ? 0.28 : 0, z).multiplyScalar(dt))
    }
    for (const r of rods) r.length = r.a.p.distanceTo(r.b.p)
    for (const l of axes) {
      l.a.bone.getWorldQuaternion(l.q)
      l.dir.subVectors(l.b.p, l.a.p).normalize()
    }
  }
  function simulate() {
    for (const n of particles) {
      delta.subVectors(n.p, n.old).multiplyScalar(0.991)
      n.old.copy(n.p)
      n.p.add(delta)
      n.p.y -= 9.81 * dt * dt
    }
    const floor = particles.map((n) => ground(n.p.x, n.p.z) + n.radius)
    for (let pass = 0; pass < 8; pass++) {
      for (const { a, b, length } of rods) {
        delta.subVectors(b.p, a.p)
        const d = delta.length()
        if (d < 1e-6) continue
        delta.multiplyScalar((d - length) / d / (a.mass + b.mass))
        a.p.addScaledVector(delta, a.mass)
        b.p.addScaledVector(delta, -b.mass)
      }
      for (const [i, n] of particles.entries()) {
        if (n.p.y >= floor[i]!) continue
        n.p.y = floor[i]!
        n.old.y = n.p.y
        n.old.x += (n.p.x - n.old.x) * 0.35
        n.old.z += (n.p.z - n.old.z) * 0.35
      }
    }
  }
  function update(secondsLeft: number, elapsed: number, yaw: number) {
    if (secondsLeft <= 0) {
      live = false
      return
    }
    if (!live) launch(yaw)
    bank += Math.min(0.1, elapsed)
    while (bank >= dt) {
      simulate()
      bank -= dt
    }
    const weight = smoothStep(secondsLeft / 0.59)
    pos.copy(hips.position)
    bones.forEach((b, i) => rest[i]!.copy(b.quaternion))
    applied = true
    hips.position.lerp(hips.parent!.worldToLocal(target.copy(particles[0]!.p)), weight)
    for (const { a, b, q, dir } of axes) {
      delta.subVectors(b.p, a.p).normalize()
      turn.setFromUnitVectors(dir, delta).multiply(q)
      a.bone.getWorldQuaternion(world)
      setWorldRotation(a.bone, world.slerp(turn, weight))
    }
  }
  return { restore, update }
}
