// Keyboard and mouse sampling for desktop browsers. Produces device-independent
// MoveIntent values and camera look deltas; owns no simulation state.
import type { MoveIntent, Pace } from '../characters/locomotion.ts'

export type Action =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'sprint'
  | 'walkToggle'
  | 'jump'
  | 'autoRun'

// Physical key codes so layouts such as Norwegian QWERTY keep WASD positions.
export const defaultBindings: Record<Action, readonly string[]> = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  walkToggle: ['KeyZ'],
  jump: ['Space'],
  autoRun: ['KeyR'],
}

export class DesktopInput {
  autoRun = false
  walk = false
  private readonly held = new Set<Action>()
  private readonly lookup = new Map<string, Action>()
  private jumpQueued = false
  private lookX = 0
  private lookY = 0
  private zoom = 0
  private dragging = false
  private readonly surface: HTMLElement

  constructor(surface: HTMLElement, bindings = defaultBindings) {
    this.surface = surface
    for (const [action, codes] of Object.entries(bindings)) {
      for (const code of codes) this.lookup.set(code, action as Action)
    }
    window.addEventListener('keydown', this.keydown)
    window.addEventListener('keyup', this.keyup)
    window.addEventListener('blur', this.release)
    surface.addEventListener('pointerdown', this.pointerdown)
    window.addEventListener('pointermove', this.pointermove)
    window.addEventListener('pointerup', this.pointerup)
    surface.addEventListener('wheel', this.wheel, { passive: false })
    surface.addEventListener('contextmenu', (event) => event.preventDefault())
  }

  /** Movement request relative to the camera heading. */
  sample(heading: number): MoveIntent {
    const forward =
      (this.held.has('forward') || this.autoRun ? 1 : 0) -
      (this.held.has('back') ? 1 : 0)
    const right =
      (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0)
    let pace: Pace = this.walk ? 'walk' : 'jog'
    if (this.held.has('sprint') && forward > 0) pace = 'sprint'
    return { forward, right, heading, pace, jump: this.jumpQueued }
  }

  /** Call after a simulation step has consumed the sampled intent. */
  consumeJump() {
    this.jumpQueued = false
  }

  takeLook() {
    const look = { x: this.lookX, y: this.lookY, zoom: this.zoom }
    this.lookX = this.lookY = this.zoom = 0
    return look
  }

  get pointerLocked() {
    return document.pointerLockElement === this.surface
  }

  private readonly keydown = (event: KeyboardEvent) => {
    const action = this.lookup.get(event.code)
    if (!action || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    if (event.repeat) return
    this.held.add(action)
    if (action === 'jump') this.jumpQueued = true
    if (action === 'walkToggle') this.walk = !this.walk
    if (action === 'autoRun') this.autoRun = !this.autoRun
    else if (action === 'forward' || action === 'back') this.autoRun = false
  }

  private readonly keyup = (event: KeyboardEvent) => {
    const action = this.lookup.get(event.code)
    if (action) this.held.delete(action)
  }

  private readonly release = () => {
    this.held.clear()
    this.dragging = false
  }

  private readonly pointerdown = (event: PointerEvent) => {
    if (event.button !== 0 && event.button !== 2) return
    this.dragging = true
    // Pointer lock gives unbounded mouse look; dragging still works without it.
    if (event.pointerType === 'mouse' && !this.pointerLocked) {
      this.surface.requestPointerLock?.()?.catch?.(() => {})
    }
  }

  private readonly pointermove = (event: PointerEvent) => {
    if (!this.pointerLocked && !this.dragging) return
    this.lookX += event.movementX
    this.lookY += event.movementY
  }

  private readonly pointerup = () => {
    this.dragging = false
  }

  private readonly wheel = (event: WheelEvent) => {
    event.preventDefault()
    this.zoom += Math.sign(event.deltaY)
  }
}
