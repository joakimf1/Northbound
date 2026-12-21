// Tucks hair under a helmet. Hair is part of the character mesh, so a rigid
// helmet alone lets strands poke through. While a helmet is worn, every
// vertex bound to the head bone above the helmet's rim that lies outside a
// shell inside the helmet is pulled onto that shell; taking the helmet off
// puts them back. Works on the character's own copy of the geometry, so other
// instances of the model are not affected.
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
}

/** Bone weight a vertex needs on the head to count as hair or scalp. */
const minWeight = 0.6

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
  const undo: (() => void)[] = []
  const toLocal = new Matrix4()
  const toMesh = new Matrix4()
  const p = new Vector3()
  const [cx, cy, cz] = shell.centre
  model.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    const index = mesh.skeleton.bones.findIndex((b) => b.name === headBone)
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
      if (w < minWeight) continue
      p.fromBufferAttribute(position, v).applyMatrix4(toLocal)
      const dz = p.z - cz
      const behind = shell.dropAt ? Math.min(1, Math.max(0, -dz) / shell.dropAt) : 0
      if (p.y <= shell.above - (shell.drop ?? 0) * behind) continue
      const d = Math.hypot(
        (p.x - cx) / shell.radii.x,
        Math.max(0, p.y - cy) / shell.radii.up,
        dz / (dz > 0 ? shell.radii.front : shell.radii.back),
      )
      if (d <= 1) continue
      moved.push([v, position.getX(v), position.getY(v), position.getZ(v)])
      p.set(cx + (p.x - cx) / d, cy + Math.max(0, p.y - cy) / d + Math.min(0, p.y - cy), cz + dz / d)
      p.applyMatrix4(toMesh)
      position.setXYZ(v, p.x, p.y, p.z)
    }
    if (!moved.length) return
    position.needsUpdate = true
    undo.push(() => {
      for (const [v, x, y, z] of moved) position.setXYZ(v, x, y, z)
      position.needsUpdate = true
    })
  })
  return () => {
    for (const restore of undo) restore()
  }
}
