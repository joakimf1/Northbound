import { SkinnedMesh, Vector3, type Object3D } from 'three'

/**
 * Where the lips are in the frame of the head's bone, measured on the figure's
 * own skin: a finger's breadth and a half under the tip of the nose and a
 * little behind it, as on any face.
 */
export function lipsOf(model: Object3D, head: Object3D) {
  const scale = head.getWorldScale(new Vector3()).x, p = new Vector3()
  const nose = new Vector3(0, 0.078, 0.02)
  model.traverse((node) => {
    const bone = node instanceof SkinnedMesh ? node.skeleton.bones.findIndex((b) => b === head) : -1
    if (!(node instanceof SkinnedMesh) || bone < 0) return
    const { position, skinIndex, skinWeight } = node.geometry.attributes, inside = node.skeleton.boneInverses[bone]!.clone().multiply(node.bindMatrix)
    for (let i = 0; i < position!.count; i++) {
      let share = 0
      for (let k = 0; k < 4; k++) if (skinIndex!.getComponent(i, k) === bone) share += skinWeight!.getComponent(i, k)
      if (share < 0.6) continue
      p.fromBufferAttribute(position!, i).applyMatrix4(inside).multiplyScalar(scale)
      if (Math.abs(p.x) < 0.02 && p.y > 0.05 && p.y < 0.13 && p.z > nose.z) nose.copy(p)
    }
  })
  return new Vector3(0, nose.y - 0.036, Math.max(0.06, nose.z - 0.013)).divideScalar(scale)
}
