import { PerspectiveCamera, Vector3 } from 'three'
import type { Motor, Pose } from '../character/motor.ts'

export function createView(canvas: HTMLCanvasElement) {
  const camera = new PerspectiveCamera(54, 1, 0.05, 3200)
  let yaw = 0,
    pitch = 0.127,
    distance = 4.65,
    actual = distance
  let lastY = NaN
  const target = new Vector3(),
    direction = new Vector3()
  canvas.addEventListener('pointerdown', (e) =>
    canvas.setPointerCapture(e.pointerId),
  )
  canvas.addEventListener('pointermove', (e) => {
    if (!canvas.hasPointerCapture(e.pointerId) || !e.buttons) return
    yaw -= e.movementX * 0.006
    pitch = Math.min(1.24, Math.max(-0.22, pitch + e.movementY * 0.005))
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      distance = Math.max(
        1.35,
        Math.min(7, distance * Math.exp(e.deltaY * 0.001)),
      )
    },
    { passive: false },
  )
  function reset() {
    yaw = 0
    pitch = 0.127
    actual = distance = 4.65
    lastY = NaN
  }
  document.querySelector('#reset')!.addEventListener('click', reset)
  return {
    camera,
    reset,
    get yaw() {
      return yaw
    },
    follow(p: Pose, motor: Motor, dt: number) {
      lastY = Number.isNaN(lastY)
        ? p.y
        : lastY + (p.y - lastY) * (1 - Math.exp(-dt * 18))
      target.set(p.x, lastY + 1.18, p.z)
      direction.set(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      )
      const limit = motor.cameraDistance(target, direction, distance)
      actual = Math.min(
        limit,
        actual + (limit - actual) * (1 - Math.exp(-dt * 12)),
      )
      camera.position.copy(target).addScaledVector(direction, actual)
      camera.lookAt(target)
      return actual
    },
  }
}
