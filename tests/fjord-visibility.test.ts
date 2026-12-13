import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { landGrid, radius } from '../src/world/cove.ts'
import { fjordVisibility } from '../src/world/fjord-visibility.ts'

const land = landGrid()
const visible = fjordVisibility(land)
function view(x: number, y: number, z: number, yaw: number, pitch = 0.2) {
  const camera = new PerspectiveCamera(58, 1000 / 630, 0.05, 3200)
  camera.position.set(x, y, z)
  camera.lookAt(x - Math.sin(yaw), y - Math.tan(pitch), z - Math.cos(yaw))
  return camera
}

test('inland views skip the sea and turning back immediately restores it', () => {
  const camera = view(-4.6, 13.4, 60.6, 2.76)
  assert.equal(visible(camera), false)
  camera.lookAt(0, 0, -10)
  assert.equal(visible(camera), true)
  assert.equal(visible(view(0, 3, 16, Math.PI)), false)
  assert.equal(visible(view(0, 2.8, -1, Math.PI)), true)
  assert.equal(visible(view(8, 1.8, 9, 0)), true)
  assert.equal(visible(view(radius, 32, 55, Math.PI)), true)
})
test('a low inland patch or a view over the rim keeps the mirror', () => {
  const hollow = fjordVisibility({
    height: (x, z) => (x === 0 && z === 45 ? 0.19 : land.height(x, z)),
  })
  assert.equal(hollow(view(0, 4, 16, Math.PI)), true)
  assert.equal(visible(view(0, 70, 16, Math.PI)), true)
})
