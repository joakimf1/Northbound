import {
  BufferAttribute,
  Matrix4,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type Object3D,
} from 'three'
import grip from './oar-grip.json' with { type: 'json' }

/** Installs the Blender shape on this traveller only. Other rigs keep their hand pose. */
export function oarGrip(model?: Object3D) {
  let skin: SkinnedMesh | undefined
  model?.traverse((node) => {
    if (
      skin ||
      !(node instanceof SkinnedMesh) ||
      node.geometry.morphAttributes.position?.length
    )
      return
    const position = node.geometry.getAttribute('position')
    if (
      position.count !== grip.count ||
      !grip.probes.every(
        ([i, x, y, z]) =>
          Math.hypot(
            position.getX(i!) - x!,
            position.getY(i!) - y!,
            position.getZ(i!) - z!,
          ) < 1e-5,
      )
    )
      return
    skin = node
  })
  if (!skin) return
  const mesh = skin
  const geometry = mesh.geometry.clone()
  const offsets = new Float32Array(grip.count * 3)
  for (const [i, x, y, z] of grip.deltas) offsets.set([x!, y!, z!], i! * 3)
  // Include different surface normals at full curl for close camera views.
  const posed = geometry.clone()
  const rest = geometry.getAttribute('position')
  const absolute = (rest.array as Float32Array).slice()
  for (let i = 0; i < absolute.length; i++) absolute[i]! += offsets[i]!
  posed.setAttribute('position', new BufferAttribute(absolute, 3))
  posed.computeVertexNormals()
  const normals = posed.getAttribute('normal')
  const base = geometry.getAttribute('normal')
  const normalOffsets = new Float32Array(offsets.length)
  for (const [i] of grip.deltas)
    normalOffsets.set(
      [
        normals.getX(i!) - base.getX(i!),
        normals.getY(i!) - base.getY(i!),
        normals.getZ(i!) - base.getZ(i!),
      ],
      i! * 3,
    )
  posed.dispose()
  // The authored curl contains both hands. Split it in bind space so a free
  // hand can swing naturally when only one slot is occupied.
  function splitHands(data: Float32Array) {
    const left = new Float32Array(data.length)
    for (const [i] of grip.deltas) {
      if (rest.getX(i!) <= 0) continue
      const start = i! * 3
      left.set(data.subarray(start, start + 3), start)
      data.fill(0, start, start + 3)
    }
    return [new BufferAttribute(data, 3), new BufferAttribute(left, 3)]
  }
  geometry.morphAttributes.position = splitHands(offsets)
  geometry.morphAttributes.normal = splitHands(normalOffsets)
  geometry.morphTargetsRelative = true
  mesh.geometry = geometry
  mesh.updateMorphTargets()

  const right = new Vector3(),
    out = new Vector3(),
    palm = new Vector3()
  const frame = new Matrix4()
  const flip = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
  return {
    weight(right: number, left = right) {
      mesh.morphTargetInfluences![0] = right
      mesh.morphTargetInfluences![1] = left
    },
    boneFrame(index: number, hand: Object3D) {
      const axes = grip.frames[index]!
      frame.makeBasis(
        right.fromArray(axes, 0),
        out.fromArray(axes, 3),
        palm.fromArray(axes, 6),
      )
      return hand
        .getWorldQuaternion(new Quaternion())
        .invert()
        .multiply(
          new Quaternion().setFromRotationMatrix(frame).premultiply(flip),
        )
        .invert()
    },
  }
}
