import {
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three'
import { smoothStep } from './traversal.ts'

const capacity = 40
const shaft = new CylinderGeometry(0.0034, 0.0034, 0.23, 12).translate(0, 0.615, 0)
/** Three vanes of a goose feather round the shaft, low toward the point. */
function vanes() {
  const position: number[] = [], index: number[] = [], rows = 9
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, first = position.length / 3
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, y = 0.632 + 0.088 * t
      const high = 0.003 + 0.0105 * Math.sin(Math.PI * Math.min(1, 0.08 + 0.78 * t)) ** 0.8
      for (const r of [0.003, high * 0.6 + 0.003, high + 0.003]) position.push(Math.cos(a + r * 9) * r, y - r * 0.5, Math.sin(a + r * 9) * r)
      if (i) for (const j of [0, 1]) {
        const p = first + i * 3 + j
        index.push(p - 3, p, p - 2, p - 2, p, p + 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
const feather = vanes()
const birch = new MeshStandardMaterial({ color: 0xad845b })
const goose = new MeshStandardMaterial({ color: 0xc4b69e, roughness: 0.8, side: DoubleSide })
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
/** How far into the time for a new arrow the hand has it. */
export const taken = 0.31
/** Reach behind the shoulder, pull clear of the rim, then bring the nock forward. */
export function retrieve(
  node: Object3D,
  phase: number,
  hand: Vector3,
  right: Vector3,
) {
  const reach = smoothStep(phase / taken)
  const carry = smoothStep((phase - taken) / (1 - taken))
  node.localToWorld(grip.set(0, 0.69, 0))
  grip.y += 0.23 * Math.sin(Math.PI * carry)
  grip.addScaledVector(right, 0.34 * Math.sin(Math.PI * carry))
  hand.lerp(grip, reach * (1 - carry))
  return reach
}
