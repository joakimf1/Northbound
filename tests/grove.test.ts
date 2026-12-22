import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { grove, outlook, type Tree } from '../src/world/grove.ts'

const looking = (yaw: number, pitch = 0) => {
  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 400)
  camera.position.set(0, 2, 0)
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  return camera
}
const tree = (x: number, z: number, y = 0): Tree => ({ x, y, z, size: 8 })

test('trees behind the camera are left out, trees at its edge are not', () => {
  const view = outlook()
  view.turn(looking(0), false)
  assert.ok(view.sees(tree(0, -30)))
  assert.ok(!view.sees(tree(0, 30)))
  // 45.7° is where the picture ends to the side.
  assert.ok(view.sees(tree(-30, -29)) && view.sees(tree(30, -29)))
  assert.ok(view.sees(tree(0, 1)), 'one beside the lens may reach into the picture')
})

test('a small turn keeps the packing, a real one does not', () => {
  const view = outlook()
  assert.ok(view.turn(looking(0), false))
  assert.ok(!view.turn(looking(0.05), false))
  assert.ok(view.turn(looking(0.09), false))
  assert.ok(view.turn(looking(0.09), true), 'the fjord coming into view')
  // Whatever a small turn uncovers was packed already.
  const edge = new T.Vector3(-0.99, 0, -1).applyAxisAngle(new T.Vector3(0, 1, 0), 0.06).multiplyScalar(40)
  view.turn(looking(0), false)
  assert.ok(view.sees(tree(edge.x, edge.z)))
})

test('a tree above the picture still shows in the water', () => {
  const view = outlook()
  const down = looking(0, -0.7)
  view.turn(down, false)
  assert.ok(!view.sees(tree(0, -40, 30)))
  view.turn(down, true)
  assert.ok(view.sees(tree(0, -40, 30)))
})

test('trees out of view keep their shadows', () => {
  const shape = new T.BoxGeometry(), material = new T.MeshLambertMaterial()
  const { root, add, update } = grove({
    crown: [shape, shape], shade: shape, stem: [shape, shape],
    leaves: material, bark: new T.MeshLambertMaterial(), leafDepth: material, barkDepth: material,
  })
  add('here', [tree(0, -10), tree(0, 10), tree(3, 200)])
  const view = outlook(), counts = () => root.children.map((mesh) => (mesh as T.InstancedMesh).count)
  update(0, 0, 42, view, view.turn(looking(0), false))
  const [near, , stems, , shade] = counts()
  assert.deepEqual([near, stems, shade], [1, 2, 2])
  update(0, 0, 42, view, view.turn(looking(Math.PI), false))
  assert.equal(counts()[0], 1)
  assert.ok((root.children[0] as T.InstancedMesh).instanceMatrix.array[14]! > 0, 'the other tree now')
})
