// The arrows in the traveller's quiver (tools/quiver-model.mjs), and the hand
// that takes one.
import { Color, InstancedMesh, Object3D, Vector3 } from 'three'
import { birch, feathers, goose, shaft } from '../items/arrow.ts'
import { smoothStep } from './traversal.ts'

/** The most it shows, and how far their nocks are from the foot of it in metres. */
const capacity = 40, nock = 0.745
const wood = shaft(0.4), vanes = feathers()
const loaded = new WeakMap<Object3D, InstancedMesh[]>()

const share = (i: number, by: number) => (0.5 + i * by) % 1
/** Where arrow `i` stands: at the mouth and at the foot, across and through the quiver. Any number of them from the first are spread all over it. */
function stand(i: number) {
  const angle = share(i, 0.5698403) * Math.PI * 2, r = Math.sqrt(share(i, 0.7548777)), lean = 0.2 + 0.4 * share(i, 0.3819)
  const [x, z] = [Math.cos(angle) * r * 0.056, Math.sin(angle) * r * 0.026 - 0.006]
  return { top: new Vector3(x, 0.5, z), foot: new Vector3(x * lean + 0.012 * (share(i, 0.618) - 0.5), 0, z * lean + 0.008 * (share(i, 0.4142) - 0.5)) }
}

/** Shows `count` arrows in the quiver `node`, in two draw calls whatever the number. */
export function fillQuiver(node: Object3D, count: number) {
  let parts = loaded.get(node)
  if (!parts) {
    parts = [new InstancedMesh(wood, birch, capacity), new InstancedMesh(vanes, goose, capacity)]
    const at = new Object3D(), up = new Vector3(0, 1, 0), way = new Vector3(), light = new Color()
    for (let i = 0; i < capacity; i++) {
      const { top, foot } = stand(i)
      at.quaternion.setFromUnitVectors(up, way.subVectors(top, foot).normalize())
      at.position.copy(foot).addScaledVector(way, nock + 0.03 * (share(i, 0.2361) - 0.6))
      at.rotateY(i * 2.39996)
      at.updateMatrix()
      for (const part of parts) {
        part.setMatrixAt(i, at.matrix)
        part.setColorAt(i, light.setScalar(0.86 + 0.22 * share(i, 0.7071)))
      }
    }
    for (const part of parts) {
      part.computeBoundingSphere()
      part.castShadow = part.receiveShadow = true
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
  node.localToWorld(grip.set(0, nock - 0.01, 0))
  grip.y += 0.23 * Math.sin(Math.PI * carry)
  grip.addScaledVector(right, 0.34 * Math.sin(Math.PI * carry))
  hand.lerp(grip, reach * (1 - carry))
  return reach
}
