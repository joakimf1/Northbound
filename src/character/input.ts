import type { Command } from './motor.ts'

export function keyboard(reset: (place: 'course' | 'pier' | 'trail') => void) {
  const keys = new Set<string>()
  let auto = false,
    jump = false,
    walk = false,
    draw = false,
    attack = false,
    guard = false
  const clear = () => {
    guard = false
    auto = false
    jump = false
    draw = false
    attack = false
    keys.clear()
  }
  // A left click on the game view attacks; a drag still turns the camera.
  // Holding the right button on the game view guards.
  let press: { id: number; x: number; y: number; at: number } | undefined
  window.addEventListener('contextmenu', (e) => {
    if (e.target instanceof HTMLCanvasElement) e.preventDefault()
  })
  window.addEventListener('pointerdown', (e) => {
    if (e.button === 2 && e.target instanceof HTMLCanvasElement) guard = true
    press =
      e.button === 0 && e.target instanceof HTMLCanvasElement
        ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }
        : undefined
  })
  // A second button pressed while another is down arrives as a move.
  window.addEventListener('pointermove', (e) => {
    if (e.button === 2) guard = (e.buttons & 2) !== 0
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 2) guard = false
    if (
      press?.id === e.pointerId &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6 &&
      e.timeStamp - press.at < 400
    )
      attack = true
    press = undefined
  })
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Space') {
      if (
        e.target instanceof HTMLButtonElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      e.preventDefault()
    }
    if (e.repeat) return
    if (e.code === 'KeyT' || e.code === 'KeyR' || e.code === 'KeyH') {
      clear()
      reset(e.code === 'KeyT' ? 'course' : e.code === 'KeyR' ? 'pier' : 'trail')
      return
    }
    if (e.code === 'KeyS' || e.code === 'KeyW' || e.code === 'Escape')
      auto = false
    if (e.code === 'KeyG') auto = !auto
    if (e.code === 'KeyC') walk = !walk
    if (e.code === 'Space') jump = true
    if (e.code === 'KeyX') draw = true
    // Z stabs, for players without a mouse button to spare.
    if (e.code === 'KeyZ') attack = true
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  return {
    clear,
    get auto() {
      return auto
    },
    get walk() {
      return walk
    },
    /** True once per press of X (draw or sheathe the weapon). */
    takeDraw() {
      const pressed = draw
      draw = false
      return pressed
    },
    /** True while the right button (or B) is held: guard. */
    get guarding() {
      return guard || keys.has('KeyB')
    },
    /** True once per click on the game view or press of Z (attack). */
    takeAttack() {
      const pressed = attack
      attack = false
      return pressed
    },
    read(yaw: number): Command {
      const forward =
        Number(auto || keys.has('KeyW')) - Number(keys.has('KeyS'))
      const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
      const pressed = jump
      jump = false
      const pace =
        keys.has('ShiftLeft') || keys.has('ShiftRight')
          ? 'sprint'
          : walk
            ? 'walk'
            : 'jog'
      return {
        x: side * Math.cos(yaw) - forward * Math.sin(yaw),
        z: -forward * Math.cos(yaw) - side * Math.sin(yaw),
        jump: pressed,
        pace,
        // Careful walking (C) keeps facing the view: A/D sidestep, S backs up.
        face: pace === 'walk' ? yaw : undefined,
      }
    },
  }
}
