// Touch controls for phones and tablets. A thumb on the left half moves the
// traveller with a stick that appears where it lands; a finger on the rest
// of the view turns the camera and two fingers pinch it in and out. Buttons
// on the right stand in for keys: each press is sent as the same key event
// the keyboard makes, so every part of the game that listens for a key works
// unchanged. Shown on the first touch (or at once on a touch-only device).
import { heavyHold, stick } from '../character/input.ts'
import { drawnKeys, press, tap } from './keys.ts'

interface View {
  turn(dx: number, dy: number): void
  dolly(scale: number): void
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
  /** Strokes of its picture, in a square of 24. */
  icon: string
}

const actions: Action[] = [
  { id: 'jump', label: 'Jump', code: 'Space', icon: 'M12 18V6M7 11l5-5 5 5M6 21h12' },
  { id: 'attack', label: 'Strike', code: 'KeyZ', long: 'Digit3', icon: 'M19 4l-1 5-8 8-3-3 8-8zM5 13l6 6M8 16l-4 4' },
  { id: 'guard', label: 'Guard', code: 'KeyB', hold: true, icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 9a3 3 0 100 6 3 3 0 000-6z' },
  { id: 'use', label: 'Use', code: 'KeyF', icon: 'M8 12V6a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-5a1.5 1.5 0 013 0v8c0 4-2 7-6 7-3 0-4-1-6-5l-1-3c0-1 1-2 2-1z' },
  { id: 'draw', label: 'Draw', code: 'KeyX', icon: 'M4 4l12 12M20 4L8 16M13 19l6-6M5 13l6 6M17 17l3 3M7 17l-3 3' },
  { id: 'bow', label: 'Bow', code: 'Digit2', icon: 'M6 3c9 1 14 6 15 15M6 3l15 15M3 21L15 9M15 13V9h-4' },
  { id: 'run', label: 'Run', code: 'ShiftLeft', toggle: true, icon: 'M5 6l6 6-6 6M13 6l6 6-6 6' },
]

const menus: Action[] = [
  { id: 'back', label: 'Back', code: 'Escape', icon: 'M6 6l12 12M18 6L6 18' },
  { id: 'map', label: 'Map', code: 'KeyM', icon: 'M9 4L3 6.5v13L9 17l6 3 6-2.5v-13L15 7zM9 4v13M15 7v13' },
  { id: 'bag', label: 'Bag', code: 'KeyI', icon: 'M6 9h12l2 11H4zM9 9c0-6 6-6 6 0' },
  { id: 'journal', label: 'Journal', code: 'KeyL', icon: 'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14' },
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
    b.setAttribute('aria-label', action.label)
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${action.icon}"/></svg>`
    b.dataset.code = action.code
    let on = false
    let holding: ReturnType<typeof setTimeout> | undefined
    const down = (e: PointerEvent) => {
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      if (action.toggle) {
        on = !on
        b.classList.toggle('on', on)
        press(on ? 'keydown' : 'keyup', action.code)
        return
      }
      b.classList.add('pressed')
      if (action.long) {
        holding = setTimeout(() => {
          holding = undefined
          tap(action.long!)
        }, heavyHold)
      } else if (action.hold) press('keydown', action.code)
      else tap(action.code)
    }
    const up = () => {
      if (action.toggle || !b.classList.contains('pressed')) return
      b.classList.remove('pressed')
      if (action.hold) press('keyup', action.code)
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
  for (const a of actions) button(a, pad)
  for (const a of menus) button(a, top).hidden = a.id === 'back'
  // The words of a prompt ("Trade", "Cut a hole") are its button, and so are
  // those of a thing no button does ("Throw").
  window.addEventListener('pointerdown', (e) => {
    const part = e.pointerType === 'touch' ? (e.target as HTMLElement).closest?.<HTMLElement>('.hud .part[data-code]') : undefined
    if (!part) return
    e.preventDefault()
    tap(part.dataset.code!, part.dataset.shift !== undefined)
  })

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

  function arrange() {
    if (root.hidden) return
    const talking = shown('#dialogue')
    const open = talking || panels.some(shown)
    document.body.classList.toggle('touch-panel', open)
    document.body.classList.toggle('touch-talk', talking)
    // The way back takes the place of the ways in.
    const crossed = shown('#menu') || shown('#settings')
    for (const { id } of menus) buttons.get(id)!.hidden = id === 'back' ? !open || crossed : open
    if (open && thumb) release()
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
    drawnKeys(new Map([...actions, ...menus].map((a) => [a.code, a.icon])))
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
        tap('KeyF')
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
