// What a weapon hangs in when it is not in the hand: the scabbard with its
// fittings, and the straps from it to the belt. It is slid out from the body
// until it lies against what he wears (outside.ts), and the straps follow that.
import { CylinderGeometry, DoubleSide, Euler, Group, LatheGeometry, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3, type SkinnedMesh } from 'three'
import type { Outside, Weights } from './outside.ts'
import type { Holster, Socket, Place } from './sockets.ts'
import { between, Straps } from './straps.ts'

const brass = new MeshStandardMaterial({ color: 0x8a6c3a, metalness: 0.35, roughness: 0.5, side: DoubleSide })
const leather = new MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95 })
const worn = new MeshStandardMaterial({ roughness: 0.78, vertexColors: true })
const covered = new MeshStandardMaterial({ color: 0x3d2516, roughness: 0.62 })

// Two thin boards under leather, as wide and as thick as the blade needs.
const flat = .42
const sleeve = (from: number, to: number, more = 0) => {
  const wide = (y: number) => .0335 - .0085 * (y - .098) / .82
  const profile = Array.from({ length: 9 }, (_, i) => MathUtils.lerp(from, to, i / 8)).map((y) => new Vector2(wide(y) + more, y))
  // The end is round, the mouth and the edges of the bands turn in.
  if (to > .9) profile.push(...[.35, .7, .95, 1].map((t) => new Vector2((wide(to) + more) * Math.sqrt(1 - t * t), to + .022 * t)))
  else profile.push(new Vector2(wide(to) - .003, to + .0008))
  profile.unshift(new Vector2(wide(from) - .004, from - .0008))
  return new LatheGeometry(profile, 40).scale(flat, 1, 1)
}
const scabbard = sleeve(.098, .905)
const fittings = [sleeve(.096, .136, .0018), sleeve(.196, .216, .0022), sleeve(.838, .907, .0022)]
const collar = new CylinderGeometry(.032, .032, .046, 28, 1, true)

/** The scabbard or loop a weapon of `family` is carried in, in the weapon's own frame. It stays on him while the weapon is in his hand. */
export function hanger(family: string) {
  const g = new Group()
  const part = (mesh: Mesh) => { mesh.castShadow = true; g.add(mesh); return mesh }
  if (family === 'sword') {
    part(new Mesh(scabbard, covered))
    for (const fitting of fittings) part(new Mesh(fitting, brass))
  } else if (family === 'axe') part(new Mesh(collar, leather)).position.y = .135
  // Nothing is left on the back when a long haft is in the hands.
  return g
}

const degrees = Math.PI / 180
export const turned = ([x, y, z]: Socket['rotation']) => new Quaternion().setFromEuler(new Euler(x * degrees, y * degrees, z * degrees))

/** Where the sheath goes on him: `holster`, moved along its `out` until none of it is in his clothes. */
export function against({ bone, position, rotation, out, touches }: Holster, body: Outside): Socket<Place> {
  if (!out || !touches) return { bone, position, rotation }
  const at = new Vector3(...position), turn = turned(rotation), way = new Vector3(...out), p = new Vector3()
  let slide = -Infinity
  for (const [along, half, thick] of touches) for (const side of [-1, 0, 1]) {
    p.set(0, along, half * side).applyQuaternion(turn).add(at)
    const far = p.dot(way), cloth = body.reach(p.addScaledVector(way, -far), way)
    if (cloth !== undefined) slide = Math.max(slide, cloth + thick - far)
  }
  if (slide > -Infinity) at.addScaledVector(way, slide)
  return { bone, position: at.toArray(), rotation }
}

const width = .027

/** What a sheath at `place` hangs from his belt in: a strap for each of the holster's, up over the belt and held by a stud below it. */
export function suspend({ straps }: Holster, place: Socket<Place>, { hit, body, bone, made }: Outside): SkinnedMesh | undefined {
  if (!straps || !body) return
  const all = new Straps(), at = new Vector3(...place.position), turn = turned(place.rotation), from = new Vector3(), out = new Vector3()
  const hips: Weights = new Map([[bone, 1]])
  /** Moves `p` out to `by` off his clothes, both edges of the strap with it. What the cloth follows there. */
  const clear = (p: Vector3, by: number) => {
    let far = Math.hypot(p.x, p.z), weights = hips
    const angle = Math.atan2(p.z, p.x)
    for (const side of [-1, 1, 0]) {
      const edge = angle + side * width / 2 / Math.max(far, .05)
      const cloth = hit(from.set(0, p.y, 0), out.set(Math.cos(edge), 0, Math.sin(edge)))
      if (!cloth) continue
      far = Math.max(far, cloth.far + by)
      if (!side) weights = cloth.weights()
    }
    p.set(Math.cos(angle) * far, p.y, Math.sin(angle) * far)
    return weights
  }
  for (const { along, angle, belt: [low, high] } of straps) {
    // Round from his right side toward the back.
    const way = new Vector3(-Math.cos(angle * degrees), 0, -Math.sin(angle * degrees)), middle = (low + high) / 2
    const there = (y: number) => hit(from.set(0, y, 0), way)?.far ?? .15
    /** The edge of his belt, where the cloth is further in or out than it. */
    const edge = (end: number) => {
      const belt = there(middle)
      for (let i = 2; i < 10; i++) {
        const y = MathUtils.lerp(middle, end, i / 10)
        if (Math.abs(there(y) - belt) > .004) return y
      }
      return end
    }
    const [bottom, top] = [edge(low), edge(high)]
    const on = (y: number) => way.clone().multiplyScalar(.02).setY(y)
    const start = new Vector3(0, along, 0).applyQuaternion(turn).add(at), under = on(bottom - .017)
    const belted = clear(under, .0036), path: Vector3[] = [], weights: Weights[] = []
    for (let i = 0; i < 12; i++) {
      const p = start.clone().lerp(under, i / 12)
      if (i > 3) clear(p, .0052)
      path.push(p)
      // From the scabbard, which is fast to his hips, to the belt.
      weights.push(between(hips, belted, MathUtils.smoothstep(i / 12, .1, 1)))
    }
    path.push(under)
    weights.push(belted)
    for (const y of [bottom - .006, ...[0, .25, .5, .75, 1].map((t) => MathUtils.lerp(bottom, top, t))]) {
      const p = on(y)
      weights.push(clear(p, .0034))
      path.push(p)
    }
    // In behind the belt.
    for (const [back, more] of [[.003, .0022], [.011, .0026]] as const) {
      const last = path.at(-1)!, p = last.clone().addScaledVector(way, -back).setY(top + more)
      path.push(p)
      weights.push(weights.at(-1)!)
    }
    all.strap({ path, weights, width: () => width })
    all.stud(under, new Vector3(under.x, 0, under.z).normalize(), belted)
  }
  return all.mesh('gear:straps', worn, body, made)
}

/** The line a cloak falls over when the sheath is at `place`, where his skin is made. */
export function underneath({ under }: Holster, place: Socket<Place>, { made }: Outside) {
  const turn = turned(place.rotation), at = new Vector3(...place.position)
  return under?.map(([along, edge]) => new Vector3(0, along, -edge).applyQuaternion(turn).add(at).applyMatrix4(made))
}
