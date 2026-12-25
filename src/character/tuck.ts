// Tucks hair under a helmet. Hair is part of the character mesh, so a rigid
// helmet alone lets strands poke through. While a helmet is worn, every
// vertex bound to the head bone above the helmet's rim that lies outside a
// shell inside the helmet is pulled onto that shell; taking the helmet off
// puts them back. Works on the character's own copy of the geometry, so other
// instances of the model are not affected. Sleeves and leg wraps are drawn in
// under bracers and greaves the same way.
import { Matrix4, Vector3, type Object3D, type SkinnedMesh } from 'three'

/** An egg-shaped volume in the head bone's frame, in metres. */
export interface HairShell {
  centre: readonly [number, number, number]
  /** Half-sizes: sideways, upward, toward the face and toward the back. */
  radii: { x: number; up: number; front: number; back: number }
  /** Only vertices higher than this (bone frame, metres) are moved… */
  above: number
  /**
   * …except toward the back, where the rim sits lower: the limit drops by
   * `drop` metres, fully at `dropAt` metres behind the centre.
   */
  drop?: number
  dropAt?: number
  /**
   * A hood goes down past the ears: behind this place (bone frame, metres
   * toward the face) the limit is `low` instead, so the face is left alone.
   */
  behind?: number
  low?: number
}

/**
 * What a sleeve or a leg wrap is drawn into under a guard: ovals along a limb,
 * from the first to the last, each at `y` with its middle and its half-sizes
 * (bone frame, metres).
 */
export type Tube = readonly (readonly [y: number, x: number, z: number, wide: number, deep: number])[]

/** Bone weight a vertex needs on the head to count as hair or scalp… */
const hairWeight = 0.6
/** …and on a forearm or a shin to follow the guard there. */
const clothWeight = 0.35

/**
 * Moves the vertices bound to `bone` by `weight` or more. `move` gets each
 * place in the frame of `socket`, or of the bone in metres, changes it and
 * says whether it did. Returns a function that restores the original vertices.
 */
function reshape(
  model: Object3D,
  bone: string,
  weight: number,
  metresPerUnit: number,
  socket: Object3D | undefined,
  move: (p: Vector3) => boolean,
) {
  const undo: (() => void)[] = []
  const toLocal = new Matrix4()
  const toMesh = new Matrix4()
  const p = new Vector3()
  model.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    const index = mesh.skeleton.bones.findIndex((b) => b.name === bone)
    if (index < 0) return
    // Shared geometry belongs to every clone of the model: take a copy once.
    if (!mesh.userData.ownGeometry) {
      mesh.geometry = mesh.geometry.clone()
      mesh.userData.ownGeometry = true
    }
    const position = mesh.geometry.attributes.position!
    const joints = mesh.geometry.attributes.skinIndex!
    const weights = mesh.geometry.attributes.skinWeight!
    toLocal.multiplyMatrices(mesh.skeleton.boneInverses[index]!, mesh.bindMatrix)
    // Fit hair in the same translated and rotated frame as the brow band.
    const fit = new Matrix4().makeScale(metresPerUnit, metresPerUnit, metresPerUnit)
    if (socket) {
      socket.updateMatrix()
      fit.copy(socket.matrix).invert()
    }
    toLocal.premultiply(fit)
    toMesh.copy(toLocal).invert()
    const moved: [number, number, number, number][] = []
    for (let v = 0; v < position.count; v++) {
      let w = 0
      for (let k = 0; k < 4; k++)
        if (joints.getComponent(v, k) === index) w += weights.getComponent(v, k)
      if (w < weight || !move(p.fromBufferAttribute(position, v).applyMatrix4(toLocal))) continue
      moved.push([v, position.getX(v), position.getY(v), position.getZ(v)])
      p.applyMatrix4(toMesh)
      position.setXYZ(v, p.x, p.y, p.z)
    }
    if (!moved.length) return
    position.needsUpdate = true
    // Moved back by as much as they were moved, wherever his looks
    // (appearance.ts) have put them since.
    for (const place of moved) {
      const v = place[0]
      place[1] -= position.getX(v); place[2] -= position.getY(v); place[3] -= position.getZ(v)
    }
    undo.push(() => {
      for (const [v, x, y, z] of moved) position.setXYZ(v, position.getX(v) + x, position.getY(v) + y, position.getZ(v) + z)
      position.needsUpdate = true
    })
  })
  return () => {
    for (const restore of undo) restore()
  }
}

/**
 * Pulls hair inside `shell`. `metresPerUnit` is the head bone's world scale.
 * Returns a function that restores the original vertices.
 */
export function tuckHair(
  model: Object3D,
  headBone: string,
  shell: HairShell,
  metresPerUnit: number,
  socket?: Object3D,
) {
  const [cx, cy, cz] = shell.centre
  return reshape(model, headBone, hairWeight, metresPerUnit, socket, (p) => {
    const dz = p.z - cz
    const behind = shell.dropAt ? Math.min(1, Math.max(0, -dz) / shell.dropAt) : 0
    const limit = p.z < (shell.behind ?? -Infinity) ? shell.low! : shell.above - (shell.drop ?? 0) * behind
    if (p.y <= limit) return false
    const d = Math.hypot(
      (p.x - cx) / shell.radii.x,
      Math.max(0, p.y - cy) / shell.radii.up,
      dz / (dz > 0 ? shell.radii.front : shell.radii.back),
    )
    if (d <= 1) return false
    p.set(cx + (p.x - cx) / d, cy + Math.max(0, p.y - cy) / d + Math.min(0, p.y - cy), cz + dz / d)
    return true
  })
}

/** Draws the cloth round a limb into `tube`, a guard's own (frame of `socket`). */
export function tuckCloth(model: Object3D, bone: string, tube: Tube, socket: Object3D) {
  return reshape(model, bone, clothWeight, 1, socket, (p) => {
    const i = tube.findIndex(([y]) => y >= p.y)
    if (i < 1) return false
    const [from, to] = [tube[i - 1]!, tube[i]!], t = (p.y - from[0]) / (to[0] - from[0])
    const at = (k: 1 | 2 | 3 | 4) => from[k] + (to[k] - from[k]) * t
    const x = at(1), z = at(2), d = Math.hypot((p.x - x) / at(3), (p.z - z) / at(4))
    if (d <= 1) return false
    // The outside of a fold stays outside its inside.
    const k = (1 + 0.06 * (1 - Math.exp(1 - d))) / d
    p.set(x + (p.x - x) * k, p.y, z + (p.z - z) * k)
    return true
  })
}
