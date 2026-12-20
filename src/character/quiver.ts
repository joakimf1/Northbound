import {
  CylinderGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from 'three'
import { smoothStep } from './traversal.ts'

const capacity = 40
const shaft = new CylinderGeometry(0.004, 0.004, 0.23, 8).translate(0, 0.615, 0)
const feather = new SphereGeometry(1, 12, 8)
  .scale(0.012, 0.045, 0.002)
  .translate(0, 0.677, 0)
const birch = new MeshStandardMaterial({ color: 0xad845b })
const goose = new MeshStandardMaterial({ color: 0xc4b69e })
const loaded = new WeakMap<Object3D, InstancedMesh[]>()

// Replace the seven fixed tufts in the worn asset. Keep the shafts and
// fletchings in two draw calls, whatever the size of the equipped stack.
export function fillQuiver(node: Object3D, count: number) {
  let parts = loaded.get(node)
  if (!parts) {
    node.traverse((child) => {
      if (child.name.startsWith('quiver_fletch')) child.visible = false
    })
    parts = [
      new InstancedMesh(shaft, birch, capacity),
      new InstancedMesh(feather, goose, capacity),
    ]
    const place = new Object3D()
    for (let i = 0; i < capacity; i++) {
      const angle = i * 2.39996,
        r = 0.049 * Math.sqrt(i / capacity)
      place.position.set(
        Math.cos(angle) * r,
        0.026 * Math.sin(i * 17),
        Math.sin(angle) * r * 0.82,
      )
      place.rotation.y = angle
      place.updateMatrix()
      for (const part of parts) part.setMatrixAt(i, place.matrix)
    }
    for (const part of parts) {
      part.computeBoundingSphere()
      part.castShadow = true
      node.add(part)
    }
    loaded.set(node, parts)
  }
  for (const part of parts) part.count = Math.max(0, Math.min(capacity, count))
}

const grip = new Vector3()
export const grasp = 0.31
/** Reach behind the shoulder, pull clear of the rim, then bring the nock forward. */
export function retrieve(
  node: Object3D,
  phase: number,
  hand: Vector3,
  right: Vector3,
) {
  const reach = smoothStep(phase / grasp)
  const carry = smoothStep((phase - grasp) / (1 - grasp))
  node.localToWorld(grip.set(0, 0.69, 0))
  grip.y += 0.23 * Math.sin(Math.PI * carry)
  grip.addScaledVector(right, 0.34 * Math.sin(Math.PI * carry))
  hand.lerp(grip, reach * (1 - carry))
  return reach
}
