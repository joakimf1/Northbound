import { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export function createView(canvas: HTMLCanvasElement) {
  const camera = new PerspectiveCamera(54, 1, 0.1, 3200)
  camera.position.set(0, 2.45, 3)
  const controls = new OrbitControls(camera, canvas)
  controls.target.set(0, 1.95, -4)
  controls.enablePan = false
  controls.enableDamping = true
  controls.minDistance = 3
  controls.maxDistance = 12
  controls.minPolarAngle = 0.95
  controls.maxPolarAngle = Math.PI / 2
  controls.minAzimuthAngle = -0.46
  controls.maxAzimuthAngle = 0.46
  controls.update()
  controls.saveState()
  document
    .querySelector('#reset')!
    .addEventListener('click', () => controls.reset())
  return { camera, controls }
}
