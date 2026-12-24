import { cameraReach } from '../character/camera-clearance.ts'
import { FightView, within } from '../character/fight-view.ts'
import { house } from '../world/homestead-layout.ts'
import { hall } from '../world/hall-layout.ts'

/** Walk-in rooms where the camera boom shortens and levels. */
const rooms = [
  { x: house.x, z: house.z, w: house.w, d: house.d, boom: 2.45 },
  { x: hall.x, z: hall.z, w: hall.w, d: hall.d, boom: 3.3 },
]
import { preferences } from '../ui/preferences.ts'
import { PerspectiveCamera, Vector3, MathUtils } from 'three'
import type { Motor, Pose } from '../character/motor.ts'

export function followWeight(dt: number, rate: number) {
  return 1 - Math.exp(-Math.max(0, dt) * rate)
}
export function createView(canvas: HTMLCanvasElement) {
  const { save, lower } = preferences()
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
    boom = distance,
    // How far off the camera really is, with a wall behind it perhaps.
    seen = distance,
    offset = 0
  const boomReach = cameraReach()
  const shoulderReach = cameraReach()
  let shoulderSign = 0
  // Combat: a shake that fades, and an opponent the view keeps in sight
  // unless the player has turned the camera just now.
  let shake = 0,
    shakeTime = 0,
    opponent: { x: number; z: number } | undefined,
    from: 'beside' | 'above' | 'behind' = 'beside',
    shielded = false,
    lift = 0,
    sinceDrag = Infinity
  const fight = new FightView()
  // 0–1 drawing a bow (zoom).
  let aiming = 0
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
    // Fingers are handled by src/ui/touch.ts (turn() and dolly()).
    if (e.pointerType === 'touch') return
    if (!canvas.hasPointerCapture(e.pointerId) || !e.buttons) return
    yaw -= e.movementX * 0.006
    if (e.movementX || e.movementY) sinceDrag = 0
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
    boom = distance = 3.86
    phase = landing = offset = lift = 0
    fight.reset()
    opponent = undefined
    from = 'beside'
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
    /**
     * Which way "forward" is for the keys and for a stroke. The view's own
     * way, but in a fight toward the opponent, whom the view sees from the
     * side: W goes to him, A and D go round him.
     */
    get heading() {
      return yaw + fight.course
    },
    /** Shakes the view; 0–1, set each frame (Impact.shake). */
    shake(amount: number) {
      shake = amount
    },
    /** 0–1 drawing a bow: a closer boom over the right shoulder, narrower view. */
    zoom(weight: number) {
      aiming += (weight - aiming) * 0.2
      if (Math.abs(aiming - weight) < 0.001) aiming = weight
    },
    /** Points the view at once (review views; radians, as in the stats). */
    /** Turns the view by a drag of (dx, dy) pixels (a finger on the screen). */
    turn(dx: number, dy: number) {
      yaw -= dx * 0.008
      if (dx || dy) sinceDrag = 0
      pitch = MathUtils.clamp(pitch + dy * 0.0065, -0.22, 1.24)
    },
    /** Moves the camera in (< 1) or out (> 1), as a pinch does. */
    dolly(scale: number) {
      distance = MathUtils.clamp(distance * scale, 1.35, 7)
    },
    aim(toYaw: number, toPitch: number) {
      yaw = toYaw
      pitch = MathUtils.clamp(toPitch, -0.22, 1.24)
    },
    /**
     * Keeps this opponent in sight, or nobody: from beside the traveller, from
     * above for a low animal, or straight from behind to aim at him. `shield`
     * with one on the traveller's arm, which hides more.
     */
    watch(at?: { x: number; z: number }, where: typeof from = 'beside', shield = false) {
      opponent = at
      from = where
      shielded = shield
    },
    get enhanced() {
      return effects.checked
    },
    /** Steps the picture down one level unless the player has chosen it. */
    lower,
    follow(p: Pose, motor: Motor, dt: number) {
      // Ease in and out over about a tenth of a second; 2 rad/s at full turn.
      const wanted = Number(turning.has('KeyQ')) - Number(turning.has('KeyE'))
      spin += (wanted - spin) * followWeight(dt, 14)
      if (Math.abs(spin) < 0.001 && !wanted) spin = 0
      yaw += spin * 2 * dt
      sinceDrag += dt
      // See an opponent past the traveller's back: a low one from above, one
      // who stands from the side (fight-view.ts). Keep the user's pitch and
      // shoulder preference intact, and yield to manual camera input.
      const foe = opponent && {
        way: Math.atan2(p.x - opponent.x, p.z - opponent.z),
        gap: Math.hypot(p.x - opponent.x, p.z - opponent.z),
      }
      const free = !!wanted || sinceDrag <= 1.2
      const ahead = from === 'beside' || free ? undefined : foe
      lift += (Number(!!ahead && from === 'above') - lift) * followWeight(dt, 6)
      if (ahead) yaw += within(ahead.way - yaw) * followWeight(dt, 3)
      yaw += fight.step(dt, yaw, seen, from === 'beside' ? foe : undefined, { free, left: framing.value === '-1', shield: shielded })
      const first =
        Number.isNaN(lastY) || Math.hypot(p.x - pivot.x, p.z - pivot.z) > 2
      if (first) phase = landing = 0
      else if (air && p.grounded) landing = 0.065
      air = !p.grounded
      landing *= Math.exp(-dt * 10)
      phase += dt * Math.min(p.speed * 4.7, 20)
      const sway =
        motion.checked && p.grounded
          ? Math.sin(phase) * 0.016 * Math.min(1, p.speed / 4) - landing
          : 0
      lastY = first ? p.y : lastY + (p.y - lastY) * followWeight(dt, 17)
      const level=1.14-.23*(p.travel?.sneak ?? 0)-.36*(p.travel?.crawl ?? 0)
      const desired = anchor.set(p.x, lastY + level + sway, p.z)
      if (first) pivot.copy(desired)
      else pivot.lerp(desired, followWeight(dt, 21))
      anchor.y = p.y + level + sway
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
      // Drawing a bow pulls the view over the right shoulder.
      const shoulder = Number(framing.value)
      // In a fight it moves toward the opponent, so both stand about the middle.
      const lateral = MathUtils.lerp(
        MathUtils.lerp(shoulder * 0.64, (shoulder || 1) * 0.78, lift),
        fight.side * (shoulder ? 0.4 : 0.25),
        fight.weight,
      )
      const wantedOffset = MathUtils.lerp(lateral, 0.62, aiming)
      offset += (wantedOffset - offset) * followWeight(dt, 10)
      side
        .set(Math.cos(yaw), 0, -Math.sin(yaw))
        .multiplyScalar(Math.sign(offset))
      const shiftLimit =
        Math.abs(offset) < 0.001
          ? 0
          : motor.cameraDistance(pivot, side, Math.abs(offset))
      const sign = Math.sign(offset)
      const shift = shoulderReach(Math.abs(offset), shiftLimit, dt, first || sign !== shoulderSign)
      shoulderSign = sign
      target.copy(pivot).addScaledVector(side, shift)
      // Shorten and level the boom on the approach to the smallholding's
      // doorway, then retain the swept-sphere limit inside the room.
      // The longhouse is larger and taller, so its boom stays longer.
      let interior = 0,
        roomCap = distance
      for (const room of rooms) {
        const edge = Math.max(
          Math.abs(p.x - room.x) - room.w / 2,
          Math.abs(p.z - room.z) - room.d / 2,
        )
        const inside = 1 - MathUtils.smoothstep(edge, -0.22, 1.28)
        if (inside > interior) {
          interior = inside
          roomCap = room.boom
        }
      }
      const roomDistance = MathUtils.lerp(
        MathUtils.lerp(distance, Math.min(distance, 2.1), aiming),
        Math.min(distance, roomCap),
        interior,
      )
      boom = first
        ? roomDistance
        : MathUtils.lerp(boom, roomDistance, followWeight(dt, 8))
      const raised = MathUtils.lerp(
        MathUtils.lerp(pitch, Math.max(pitch, 0.72), lift),
        Math.max(pitch, 0.24),
        fight.weight,
      )
      const angle = MathUtils.lerp(raised, Math.min(pitch, 0.26), interior)
      direction.set(
        Math.sin(yaw) * Math.cos(angle),
        Math.sin(angle),
        Math.cos(yaw) * Math.cos(angle),
      )
      const wantFov = fov.valueAsNumber - 12 * aiming
      if (Math.abs(camera.fov - wantFov) > 0.01) {
        camera.fov = wantFov
        camera.updateProjectionMatrix()
      }
      const limit = motor.cameraDistance(target, direction, boom)
      const actual = (seen = boomReach(boom, limit, dt, first))
      camera.position.copy(target).addScaledVector(direction, actual)
      camera.lookAt(target)
      if (shake > 0 && motion.checked) {
        // Smooth noise from a few sines, strongest for fresh hits.
        shakeTime += dt
        const n = (a: number, b: number) =>
          Math.sin(shakeTime * a) * 0.6 + Math.sin(shakeTime * b + 1.3) * 0.4
        camera.rotateX(n(47, 71) * 0.018 * shake)
        camera.rotateY(n(53, 37) * 0.018 * shake)
        camera.rotateZ(n(31, 59) * 0.012 * shake)
      }
      return actual
    },
  }
}
