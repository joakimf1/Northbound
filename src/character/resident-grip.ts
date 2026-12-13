import { Float32BufferAttribute, Matrix4, SkinnedMesh, Vector3, type Object3D } from 'three'

// The original resident rigs end at the wrist. Curl only the fingers holding
// permanent props on this instance, in the hand's rest frame. Packed GLBs
// have quantized positions, so keep the modified positions as floats.
export function residentGrip(root: Object3D, shield: boolean) {
  const point = new Vector3()
  const curled = new Vector3()
  root.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh)) return
    const { geometry, skeleton, bindMatrix } = mesh
    const joints = geometry.getAttribute('skinIndex')
    const weights = geometry.getAttribute('skinWeight')
    const coords = geometry.getAttribute('position')
    const positions = new Float32BufferAttribute(new Float32Array(coords.count * 3), 3)
    for (let i = 0; i < coords.count; i++) {
      point.fromBufferAttribute(coords, i)
      positions.setXYZ(i, point.x, point.y, point.z)
    }
    for (const side of shield ? ['Right', 'Left'] : ['Right']) {
      const index = skeleton.bones.findIndex((b) => b.name === 'mixamorig' + side + 'Hand')
      if (index < 0) continue
      const scale = skeleton.bones[index]!.getWorldScale(point).x
      const local = new Matrix4().multiplyMatrices(skeleton.boneInverses[index]!, bindMatrix)
      const inverse = local.clone().invert()
      for (let i = 0; i < coords.count; i++) {
        let weight = 0
        for (let k = 0; k < 4; k++) {
          if (joints.getComponent(i, k) === index) weight += weights.getComponent(i, k)
        }
        if (weight < 0.45) continue
        point.fromBufferAttribute(coords, i).applyMatrix4(local).multiplyScalar(scale)
        if (point.y <= .1) continue
        const thumb = (side === 'Right' ? -1 : 1) * point.x > .042
        const angle = Math.min(Math.PI, (point.y - .1) / .038)
        const radius = .038 + point.z
        curled.set(point.x, .1 + radius * Math.sin(angle), radius * Math.cos(angle) - .038)
        if (thumb) curled.set(point.x * .78, point.y - .01, point.z - .026)
        point.lerp(curled, weight).divideScalar(scale).applyMatrix4(inverse)
        positions.setXYZ(i, point.x, point.y, point.z)
      }
    }
    const fitted = geometry.clone()
    fitted.setAttribute('position', positions)
    mesh.geometry = fitted
  })
}
