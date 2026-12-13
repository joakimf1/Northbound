import { house } from '../world/homestead-layout.ts'
import { preferences } from '../ui/preferences.ts'
import { PerspectiveCamera, Vector3, MathUtils } from 'three'
import type { Motor, Pose } from '../character/motor.ts'

export function followWeight(dt: number, rate: number) {
  return 1 - Math.exp(-Math.max(0, dt) * rate)
}
export function createView(canvas: HTMLCanvasElement) {
  const save = preferences()
  const fov = document.querySelector<HTMLInputElement>('#fov')!
  const framing = document.querySelector<HTMLSelectElement>('#framing')!
  const effects = document.querySelector<HTMLInputElement>('#effects')!
  const motion = document.querySelector<HTMLInputElement>('#sway')!
  const camera = new PerspectiveCamera(fov.valueAsNumber, 1, 0.05, 3200)
  const anchor = new Vector3(),
    lag = new Vector3()
  const target = new Vector3(),
    direction = new Vector3(),
    pivot = new Vector3(),
    side = new Vector3()
  let yaw = 0,
    pitch = 0.122,
    distance = 3.86,
    actual = distance,
    boom = distance,
    offset = 0
  let lastY = NaN,
    phase = 0,
    landing = 0,
    air = false
  function syncFov() {
    camera.fov = fov.valueAsNumber
    camera.updateProjectionMatrix()
    document.querySelector('#degrees')!.textContent = fov.value + '°'
  }
  fov.oninput = syncFov
  syncFov()
  const modes = ['0', '1', '-1']
  function toggle() {
    framing.value = modes[(modes.indexOf(framing.value) + 1) % 3]!
    save()
  }
  // Q and E swing the camera round the traveller while held.
  const turning = new Set<string>()
  let spin = 0
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'KeyV' && !e.repeat) toggle()
    if (
      (e.code === 'KeyQ' || e.code === 'KeyE') &&
      !(e.target instanceof HTMLInputElement) &&
      !(e.target instanceof HTMLSelectElement)
    )
      turning.add(e.code)
  })
  window.addEventListener('keyup', (e) => turning.delete(e.code))
  window.addEventListener('blur', () => turning.clear())
  canvas.addEventListener('pointerdown', (e) =>
    canvas.setPointerCapture(e.pointerId),
  )
  canvas.addEventListener('pointermove', (e) => {
    if (!canvas.hasPointerCapture(e.pointerId) || !e.buttons) return
    yaw -= e.movementX * 0.006
    pitch = MathUtils.clamp(pitch + e.movementY * 0.005, -0.22, 1.24)
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      distance = MathUtils.clamp(distance * Math.exp(e.deltaY * 0.001), 1.35, 7)
    },
    { passive: false },
  )
  function reset() {
    yaw = 0
    pitch = 0.122
    boom = actual = distance = 3.86
    phase = landing = offset = 0
    lastY = NaN
    air = false
  }
  document.querySelector('#reset')!.addEventListener('click', () => {
    reset()
    framing.value = '0'
    fov.value = '58'
    syncFov()
    save()
  })
  return {
    camera,
    reset,
    get yaw() {
      return yaw
    },
    get enhanced() {
      return effects.checked
    },
    follow(p: Pose, motor: Motor, dt: number) {
      // Ease in and out over about a tenth of a second; 2 rad/s at full turn.
      const wanted = Number(turning.has('KeyQ')) - Number(turning.has('KeyE'))
      spin += (wanted - spin) * followWeight(dt, 14)
      if (Math.abs(spin) < 0.001 && !wanted) spin = 0
      yaw += spin * 2 * dt
      const first =
        Number.isNaN(lastY) || Math.hypot(p.x - pivot.x, p.z - pivot.z) > 2
      if (air && p.grounded) landing = 0.065
      air = !p.grounded
      landing *= Math.exp(-dt * 10)
      phase += dt * Math.min(p.speed * 4.7, 20)
      const sway =
        motion.checked && p.grounded
          ? Math.sin(phase) * 0.016 * Math.min(1, p.speed / 4) - landing
          : 0
      lastY = first ? p.y : lastY + (p.y - lastY) * followWeight(dt, 17)
      const desired = anchor.set(p.x, lastY + 1.14 + sway, p.z)
      if (first) pivot.copy(desired)
      else pivot.lerp(desired, followWeight(dt, 21))
      anchor.y = p.y + 1.14 + sway
      lag.subVectors(pivot, anchor)
      const length = lag.length()
      if (length > 0.001) {
        lag.normalize()
        pivot
          .copy(anchor)
          .addScaledVector(lag, motor.cameraDistance(anchor, lag, length))
      }
      // Sweep the lateral pivot before the backward boom to prevent peeking
      // around a corner with the camera embedded in the wall.
      offset += (Number(framing.value) * 0.64 - offset) * followWeight(dt, 10)
      side
        .set(Math.cos(yaw), 0, -Math.sin(yaw))
        .multiplyScalar(Math.sign(offset))
      const shift =
        Math.abs(offset) < 0.001
          ? 0
          : motor.cameraDistance(pivot, side, Math.abs(offset))
      target.copy(pivot).addScaledVector(side, shift)
      // Shorten and level the boom on the approach to the smallholding's
      // doorway, then retain the swept-sphere limit inside the room.
      const edge = Math.max(
        Math.abs(p.x - house.x) - house.w / 2,
        Math.abs(p.z - house.z) - house.d / 2,
      )
      const interior = 1 - MathUtils.smoothstep(edge, -0.22, 1.28)
      const roomDistance = MathUtils.lerp(
        distance,
        Math.min(distance, 2.45),
        interior,
      )
      boom = first
        ? roomDistance
        : MathUtils.lerp(boom, roomDistance, followWeight(dt, 8))
      const angle = MathUtils.lerp(pitch, Math.min(pitch, 0.26), interior)
      direction.set(
        Math.sin(yaw) * Math.cos(angle),
        Math.sin(angle),
        Math.cos(yaw) * Math.cos(angle),
      )
      const limit = Math.min(
        motor.cameraDistance(target, direction, boom),
        motor.cameraClearance(target, direction, boom),
      )
      actual = Math.min(limit, actual + (limit - actual) * followWeight(dt, 12))
      camera.position.copy(target).addScaledVector(direction, actual)
      camera.lookAt(target)
      return actual
    },
  }
}
