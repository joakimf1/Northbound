import type { Move } from '../combat/manoeuvres.ts'
import type { Stance } from './traversal.ts'
import type { Command } from './motor.ts'

/**
 * The on-screen stick (src/ui/touch.ts): x right, y forward, each −1…1.
 * While active it replaces W/A/S/D; how far it is pushed sets the pace.
 */
export const stick = { x: 0, y: 0, active: false }

/** Milliseconds the attack is held for a heavy blow. */
export const heavyHold = 280

export function keyboard(reset: (place: 'course' | 'pier' | 'trail') => void) {
  const keys = new Set<string>()
  let stance:Stance='stand'
  let move: Move | undefined
  let press: { id: number; x: number; y: number; at: number } | undefined
  let auto = false,
    jump = false,
    walk = false,
    draw = false,
    heavy = false,
    cast = false,
    kick = false,
    attack = false,
    guard = false,
    bow = false
  const clear = () => {
    move = undefined
    press = undefined
    guard = false
    bow = false
    auto = false
    jump = false
    draw = false
    attack = heavy = cast = kick = false
    stance='stand'
    keys.clear()
  }
  // A left click on the game view attacks; a drag still turns the camera.
  // Holding the right button on the game view guards.
  // Held still for a moment instead, it becomes a heavy blow.
  let holding: ReturnType<typeof setTimeout> | undefined
  const begin = (e: PointerEvent) => {
    clearTimeout(holding)
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }
    holding = setTimeout(() => {
      if (press) heavy = true
      press = undefined
    }, heavyHold)
  }
  window.addEventListener('contextmenu', (e) => {
    if (e.target instanceof HTMLCanvasElement) e.preventDefault()
  })
  // On a touch screen a drag turns the view and the buttons attack, so a
  // tap on the view does nothing.
  window.addEventListener('pointerdown', (e) => {
    if (e.button === 2 && e.target instanceof HTMLCanvasElement) guard = true
    if (e.button === 0 && e.pointerType !== 'touch' && e.target instanceof HTMLCanvasElement) begin(e)
    else press = undefined
  })
  const release = (e: PointerEvent) => {
    if (
      press?.id === e.pointerId &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6 &&
      e.timeStamp - press.at < heavyHold
    )
      attack = true
    press = undefined
  }
  // A second button pressed while another is down arrives as a move: the
  // guard (or a bow's draw) held with the right button, then a left click.
  window.addEventListener('pointermove', (e) => {
    if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 6)
      press = undefined
    if (e.button === 2) guard = (e.buttons & 2) !== 0
    if (e.button === 0) {
      if (!(e.buttons & 1)) release(e)
      else if (e.target instanceof HTMLCanvasElement) begin(e)
      else press = undefined
    }
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 2) guard = false
    release(e)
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
    if(e.code==='Digit1' && !api.flying) {
      auto=false
      stance=stance==='stand' ? 'sneak' : stance==='sneak' ? 'crawl' : 'stand'
    }
    if(['ShiftLeft','ShiftRight','KeyG','KeyC','Space'].includes(e.code))stance='stand'
    // In developer flight C sinks instead.
    if (e.code === 'KeyC' && !api.flying) walk = !walk
    if (e.code === 'Space') jump = true
    if (e.code === 'KeyX') draw = true
    if (e.code === 'Digit2') bow = true
    if (e.code === 'Digit3') heavy = true
    if (e.code === 'Digit4') cast = true
    if (e.code === 'Digit5') kick = true
    if (e.code === 'Digit8') move = e.shiftKey ? 'roll' : 'step'
    if (e.code === 'Digit9') move = e.shiftKey ? 'throw' : 'push'
    if (e.code === 'Digit0') move = 'strip'
    if (move) auto = false
    // Z stabs, for players without a mouse button to spare.
    if (e.code === 'KeyZ') attack = true
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  const api = {
    /** Developer flight (src/dev/tools.ts): Space rises and C sinks while held. */
    flying: false,
    clear,
    takeMove() {
      const pressed = move
      move = undefined
      return pressed
    },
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
    /** True once per press of 2 (take the bow in hand or put it away). */
    takeBow() {
      const pressed = bow
      bow = false
      return pressed
    },
    takeHeavy() { const pressed = heavy; heavy = false; return pressed },
    /** −1 (right) to 1 (left): where a guard leans and a stroke comes from. */
    get guardSide() {
      return stick.active ? -stick.x : Number(keys.has('KeyA')) - Number(keys.has('KeyD'))
    },
    takeKick() { const pressed=kick; kick=false; return pressed },
    takeCast() { const pressed = cast; cast = false; return pressed },
    /** True once per click on the game view or press of Z (attack). */
    takeAttack() {
      const pressed = attack
      attack = false
      return pressed
    },
    read(yaw: number): Command {
      let forward =
        Number(auto || keys.has('KeyW')) - Number(keys.has('KeyS'))
      let side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
      const pressed = jump
      jump = false
      const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight')
      let pace: Command['pace'] = sprinting ? 'sprint' : walk ? 'walk' : 'jog'
      const thumb = stick.active && Math.hypot(stick.x, stick.y) > 0.12
      if (thumb) {
        // A light push walks, further jogs; Run (Shift) sprints.
        const push = Math.min(1, Math.hypot(stick.x, stick.y))
        forward = stick.y / push
        side = stick.x / push
        pace = push < 0.55 ? 'walk' : sprinting ? 'sprint' : 'jog'
      }
      return {
        x: side * Math.cos(yaw) - forward * Math.sin(yaw),
        z: -forward * Math.cos(yaw) - side * Math.sin(yaw),
        jump: pressed, stance,
        pace,
        // Careful walking (C) keeps facing the view: A/D sidestep, S backs up.
        // A walk on the stick turns toward where it points.
        face: pace === 'walk' && !thumb ? yaw : undefined,
        rise: Number(keys.has('Space')) - Number(keys.has('KeyC')),
      }
    },
  }
  return api
}
