// The outside of what the traveller wears, so that what hangs on him lies
// against his clothes, whichever they are and however broad he is. Measured on
// the clothes themselves, at rest.
import { Matrix4, SkinnedMesh, Vector3, type BufferGeometry, type Object3D } from 'three'

/** A part of him: metres from its bone, the limbs that swing free of it, and what falls over what hangs there or is that itself. */
interface Part { below: number; above: number; apart: RegExp; over: RegExp }
/** His waist and thighs. Cloaks fall over what is there. */
export const hipsAndThighs: Part = { below: -.4, above: .36, apart: /Shoulder|Arm|Hand|Head|Neck/, over: /^traveller:cloak$|^worn:(hair|beard|scalp|jaw|yoke|cape)$|^gear:/ }
/** His trunk with what he has round his shoulders, but not the cloak that hangs from there. */
export const trunk: Part = { below: -.36, above: .26, apart: /Arm|Hand|Head/, over: /^traveller:cloak$|^worn:(hair|beard|scalp|jaw)$|^gear:/ }

/** How much of every bone, by its place in his skeleton. */
export type Weights = ReadonlyMap<number, number>
export interface Hit {
  /** Metres. */
  far: number
  /** The bones the cloth follows there. */
  weights(): Weights
}
export interface Outside {
  /** Where the outside of his clothes is from `from` along `way`, a unit vector; undefined where they are not. Both in metres in the frame of the bone at rest. */
  hit(from: Vector3, way: Vector3): Hit | undefined
  /** How far that is. */
  reach(from: Vector3, way: Vector3): number | undefined
  /** Only what is within `far` of the plane through `at` square to `way`: quicker to ask. */
  near(at: Vector3, way: Vector3, far: number): Outside
  /** His skin, the place of the bone in that skeleton, and what takes a point in the frame of the bone to where the skin is made. */
  body?: SkinnedMesh
  bone: number
  made: Matrix4
}

type Face = readonly [BufferGeometry, number, number, number]
const a = new Vector3(), b = new Vector3(), c = new Vector3(), h = new Vector3(), s = new Vector3(), q = new Vector3()

function measured(flat: Float32Array, faces: readonly Face[], on: Pick<Outside, 'body' | 'bone' | 'made'>): Outside {
  function hit(from: Vector3, way: Vector3): Hit | undefined {
    let far = 0, on: [face: number, u: number, v: number] | undefined
    for (let t = 0; t < flat.length; t += 9) {
      a.fromArray(flat, t)
      b.fromArray(flat, t + 3).sub(a)
      c.fromArray(flat, t + 6).sub(a)
      const det = b.dot(h.crossVectors(way, c))
      if (Math.abs(det) < 1e-12) continue
      const u = s.subVectors(from, a).dot(h) / det
      if (u < 0 || u > 1) continue
      const v = way.dot(q.crossVectors(s, b)) / det
      if (v < 0 || u + v > 1) continue
      const there = c.dot(q) / det
      if (there > far) { far = there; on = [t / 9, u, v] }
    }
    if (!on) return
    const [face, u, v] = on
    return {
      far,
      weights() {
        const [{ attributes: { skinIndex, skinWeight } }, ...three] = faces[face]!, sum = new Map<number, number>()
        three.forEach((i, corner) => {
          for (let k = 0; k < 4; k++) {
            const more = skinWeight!.getComponent(i, k) * [1 - u - v, u, v][corner]!, bone = skinIndex!.getComponent(i, k)
            if (more > 0) sum.set(bone, (sum.get(bone) ?? 0) + more)
          }
        })
        return sum
      },
    }
  }
  return {
    ...on, hit,
    reach: (from, way) => hit(from, way)?.far,
    near(at, way, far) {
      const some: number[] = [], kept: Face[] = [], d = at.dot(way)
      for (let t = 0; t < flat.length; t += 9) {
        const [i, j, k] = [0, 3, 6].map((n) => flat[t + n]! * way.x + flat[t + n + 1]! * way.y + flat[t + n + 2]! * way.z - d) as [number, number, number]
        if (Math.min(i, j, k) > far || Math.max(i, j, k) < -far) continue
        for (let n = 0; n < 9; n++) some.push(flat[t + n]!)
        kept.push(faces[t / 9]!)
      }
      return measured(new Float32Array(some), kept, on)
    },
  }
}

export function outside(model: Object3D, bone: Object3D, { below, above, apart, over }: Part): Outside {
  const corners: number[] = [], faces: Face[] = [], size = bone.getWorldScale(new Vector3()).x || 1
  const made = new Matrix4()
  let body: SkinnedMesh | undefined
  model.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || over.test(mesh.name) || (body && body.skeleton !== mesh.skeleton)) return
    const { bones, boneInverses } = mesh.skeleton, inverse = boneInverses[bones.indexOf(bone as (typeof bones)[number])]
    const { index, attributes: { position, skinIndex, skinWeight } } = mesh.geometry
    if (!inverse || !index || !position || !skinIndex || !skinWeight) return
    const place = new Matrix4().makeScale(size, size, size).multiply(inverse).multiply(mesh.bindMatrix)
    if (!body) made.copy(place).invert()
    body ??= mesh
    const his = bones.map((b) => !apart.test(b.name)), p = new Vector3()
    const at = new Float32Array(position.count * 3), near = new Uint8Array(position.count)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(place).toArray(at, i * 3)
      if (p.y < below || p.y > above) continue
      let most = 0
      for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, most)) most = k
      near[i] = +!!his[skinIndex.getComponent(i, most)]
    }
    for (let t = 0; t < index.count; t += 3) {
      const [i, j, k] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
      if (!near[i] || !near[j] || !near[k]) continue
      faces.push([mesh.geometry, i, j, k])
      for (const v of [i, j, k]) corners.push(at[v * 3]!, at[v * 3 + 1]!, at[v * 3 + 2]!)
    }
  })
  return measured(new Float32Array(corners), faces, { body, bone: Math.max(0, body?.skeleton.bones.indexOf(bone as never) ?? 0), made })
}
