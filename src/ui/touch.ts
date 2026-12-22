// Touch controls for phones and tablets. A thumb on the left half moves the
// traveller with a stick that appears where it lands; a finger on the rest
// of the view turns the camera and two fingers pinch it in and out. Buttons
// on the right stand in for keys: each press is sent as the same key event
// the keyboard makes, so every part of the game that listens for a key works
// unchanged. Shown on the first touch (or at once on a touch-only device).
import { heavyHold, stick } from '../character/input.ts'

interface View {
  turn(dx: number, dy: number): void
  dolly(scale: number): void
}

/** A key event as the keyboard would send it, from the page body. */
function key(type: 'keydown' | 'keyup', code: string) {
  const name =
    code === 'Space' ? ' ' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code
  document.body.dispatchEvent(new KeyboardEvent(type, { code, key: name, bubbles: true, cancelable: true }))
}

interface Action {
  id: string
  label: string
  code: string
  /** Held down while the finger stays (guard); otherwise a tap. */
  hold?: boolean
  /** Stays on until pressed again (run). */
  toggle?: boolean
  /** The key when the finger stays instead of tapping. */
  long?: string
  /** Only shown while this hint is on screen. */
  when?: string
}

const actions: Action[] = [
  { id: 'jump', label: 'Jump', code: 'Space' },
  { id: 'attack', label: 'Strike', code: 'KeyZ', long: 'Digit3' },
  { id: 'guard', label: 'Guard', code: 'KeyB', hold: true },
  { id: 'use', label: 'Use', code: 'KeyF' },
  { id: 'draw', label: 'Draw', code: 'KeyX' },
  { id: 'bow', label: 'Bow', code: 'Digit2' },
  { id: 'run', label: 'Run', code: 'ShiftLeft', toggle: true },
  { id: 'sail', label: 'Sail', code: 'KeyJ', when: '#boat-hint' },
  { id: 'cargo', label: 'Cargo', code: 'KeyK', when: '#boat-hint' },
]

const menus: Action[] = [
  { id: 'back', label: 'Back', code: 'Escape' },
  { id: 'map', label: 'Map', code: 'KeyM' },
  { id: 'bag', label: 'Bag', code: 'KeyI' },
  { id: 'journal', label: 'Journal', code: 'KeyL' },
]

/** Panels that take the screen: the controls step aside while one is open. */
const panels = ['#inventory', '#local-map', '#menu', '#holding-panel', '#settings', '#dialogue', '#trade-panel', '#journal']
const shown = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector)
  return !!el && !el.hidden && el.getClientRects().length > 0
}

export function touchControls(view: View, canvas: HTMLCanvasElement) {
  const root = document.createElement('div')
  root.id = 'touch'
  root.hidden = true
  const zone = document.createElement('div')
  zone.className = 'stick-zone'
  const base = document.createElement('div')
  base.className = 'stick'
  const knob = document.createElement('div')
  knob.className = 'knob'
  base.append(knob)
  zone.append(base)
  const pad = document.createElement('div')
  pad.className = 'pad'
  const top = document.createElement('div')
  top.className = 'touch-menu'
  root.append(zone, pad, top)
  document.body.append(root)

  const buttons = new Map<string, HTMLButtonElement>()
  function button(action: Action, parent: HTMLElement) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'touch-button ' + action.id
    b.textContent = action.label
    b.dataset.code = action.code
    let on = false
    let holding: ReturnType<typeof setTimeout> | undefined
    const tap = (code: string) => {
      key('keydown', code)
      key('keyup', code)
    }
    const down = (e: PointerEvent) => {
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      if (action.toggle) {
        on = !on
        b.classList.toggle('on', on)
        key(on ? 'keydown' : 'keyup', action.code)
        return
      }
      // Escape does not close the View panel (it would open the pause menu
      // over it), so Back closes it the way the View button does.
      if (action.id === 'back' && shown('#settings')) {
        document.querySelector<HTMLButtonElement>('#view')?.click()
        return
      }
      b.classList.add('pressed')
      if (action.long) {
        holding = setTimeout(() => {
          holding = undefined
          tap(action.long!)
        }, heavyHold)
      } else if (action.hold) key('keydown', action.code)
      else tap(action.code)
    }
    const up = () => {
      if (action.toggle || !b.classList.contains('pressed')) return
      b.classList.remove('pressed')
      if (action.hold) key('keyup', action.code)
      if (holding !== undefined) tap(action.code)
      clearTimeout(holding)
      holding = undefined
    }
    b.addEventListener('pointerdown', down)
    b.addEventListener('pointerup', up)
    b.addEventListener('pointercancel', up)
    b.addEventListener('lostpointercapture', up)
    // Keep the browser from treating a press as a click or a long-press menu.
    b.addEventListener('click', (e) => e.preventDefault())
    b.addEventListener('contextmenu', (e) => e.preventDefault())
    parent.append(b)
    buttons.set(action.id, b)
    return b
  }
  for (const a of actions) button(a, a.when ? top : pad).hidden = !!a.when
  for (const a of menus) button(a, top).hidden = a.id === 'back'
  // The settings panel (time, weather, graphics) behind the same View button.
  const settings = document.createElement('button')
  settings.type = 'button'
  settings.className = 'touch-button settings'
  settings.textContent = 'View'
  settings.addEventListener('click', () => document.querySelector<HTMLButtonElement>('#view')?.click())
  top.append(settings)

  // The stick: appears under the thumb, the knob follows up to its rim.
  const reach = 52
  let thumb: { id: number; x: number; y: number } | undefined
  function release() {
    thumb = undefined
    stick.x = stick.y = 0
    stick.active = false
    base.classList.remove('held')
    knob.style.transform = ''
  }
  zone.addEventListener('pointerdown', (e) => {
    if (thumb) return
    e.preventDefault()
    zone.setPointerCapture(e.pointerId)
    const r = zone.getBoundingClientRect()
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY }
    base.style.left = e.clientX - r.left + 'px'
    base.style.top = e.clientY - r.top + 'px'
    base.classList.add('held')
    stick.active = true
  })
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== thumb?.id) return
    let dx = e.clientX - thumb.x,
      dy = e.clientY - thumb.y
    const d = Math.hypot(dx, dy)
    if (d > reach) {
      dx *= reach / d
      dy *= reach / d
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`
    stick.x = dx / reach
    stick.y = -dy / reach
  })
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    zone.addEventListener(end, (e) => {
      if (e.pointerId === thumb?.id) release()
    })

  // The view: one finger turns it, two pinch.
  const fingers = new Map<number, { x: number; y: number }>()
  let spread = 0
  const gap = () => {
    const [a, b] = [...fingers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    spread = gap()
  })
  canvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId)
    if (e.pointerType !== 'touch' || !was) return
    const now = { x: e.clientX, y: e.clientY }
    fingers.set(e.pointerId, now)
    if (fingers.size === 1) view.turn(now.x - was.x, now.y - was.y)
    else if (fingers.size === 2) {
      const next = gap()
      if (spread > 0 && next > 0) view.dolly(spread / next)
      spread = next
    }
  })
  for (const end of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(end, (e) => {
      fingers.delete(e.pointerId)
      spread = gap()
    })

  // Buttons that belong to a place (the boat's sail and cargo) come and go
  // with its hint.
  const contextual = actions.filter((a) => a.when)
  function arrange() {
    if (root.hidden) return
    const talking = shown('#dialogue')
    const open = talking || panels.some(shown)
    document.body.classList.toggle('touch-panel', open)
    document.body.classList.toggle('touch-talk', talking)
    buttons.get('back')!.hidden = !open || shown('#menu')
    if (open && thumb) release()
    for (const a of contextual) {
      const hint = document.querySelector<HTMLElement>(a.when!)
      const letter = new RegExp(`\\b${a.code.slice(3)}\\b`)
      const visible = !!hint && !hint.hidden && letter.test(hint.textContent ?? '')
      buttons.get(a.id)!.hidden = !visible
    }
  }
  // Letters in labels name keys (Hide UI (U), Close map (M)); a finger has
  // no use for them.
  const hinted = '#hide, #local-map button, #holding-panel button, #settings label'
  function plain() {
    for (const el of document.querySelectorAll(hinted))
      for (const node of el.childNodes)
        if (node.nodeType === Node.TEXT_NODE && /\s\((?:[A-Z]|Esc)\)/.test(node.nodeValue ?? ''))
          node.nodeValue = node.nodeValue!.replace(/\s*\((?:[A-Z]|Esc)\)/, '')
  }
  setInterval(() => {
    arrange()
    if (document.body.classList.contains('touch')) plain()
  }, 250)

  function show() {
    if (!root.hidden) return
    root.hidden = false
    document.body.classList.add('touch')
    arrange()
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') show()
    },
    { capture: true },
  )
  // In a conversation a tap on the panel (not on a reply) moves it on. On
  // the click, not the lift: the replies drawn by moving on must not take
  // the same tap.
  window.addEventListener(
    'click',
    (e) => {
      if (!document.body.classList.contains('touch-talk')) return
      const target = e.target as HTMLElement
      if (target.closest?.('#dialogue') && !target.closest('button')) {
        key('keydown', 'KeyF')
        key('keyup', 'KeyF')
      }
    },
    { capture: true },
  )
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', release)
  // A device with only a touch screen gets the controls from the start.
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) show()
  // The whole game is one view: no page scrolling or zooming by touch.
  canvas.style.touchAction = 'none'
  return {
    root,
    show,
    /** Lifts the thumb (a menu opened, the window lost focus). */
    release,
  }
}
