// Rebindable keys. The game's systems listen for their usual codes (KeyF,
// KeyX…); this layer sits in front of all of them and turns the key a
// player chose into the code the game expects, the way the touch buttons
// do. A rebound action's old key is freed: it does nothing unless another
// action now uses it. Escape, Tab, Enter and the F-keys are never rebound.

export interface Action {
  id: string
  label: string
  /** The code the game listens for. */
  code: string
  group: 'Move' | 'Act' | 'Fight' | 'Panels' | 'View'
}

export const actions: readonly Action[] = [
  { id: 'forward', label: 'Forward', code: 'KeyW', group: 'Move' },
  { id: 'back', label: 'Back', code: 'KeyS', group: 'Move' },
  { id: 'left', label: 'Left', code: 'KeyA', group: 'Move' },
  { id: 'right', label: 'Right', code: 'KeyD', group: 'Move' },
  { id: 'stance', label: 'Sneak / crawl / stand', code: 'Digit1', group: 'Move' },
  { id: 'jump', label: 'Jump / climb (fight: step aside)', code: 'Space', group: 'Move' },
  { id: 'sprint', label: 'Sprint (hold)', code: 'ShiftLeft', group: 'Move' },
  { id: 'walk', label: 'Walk (toggle)', code: 'KeyC', group: 'Move' },
  { id: 'auto', label: 'Auto-run', code: 'KeyG', group: 'Move' },
  { id: 'rest', label: 'Sit / rise', code: 'Digit6', group: 'Act' },
  { id: 'drink', label: 'Drink (Shift: waterskin)', code: 'Digit7', group: 'Act' },
  { id: 'use', label: 'Use, talk, pay', code: 'KeyF', group: 'Act' },
  { id: 'work', label: 'Cargo and trade', code: 'KeyK', group: 'Act' },
  { id: 'sail', label: 'Raise or lower sail', code: 'KeyJ', group: 'Act' },
  { id: 'road-work', label: 'Local work and markets', code: 'KeyN', group: 'Act' },
  { id: 'wagon', label: 'Wagon trade and pay', code: 'KeyY', group: 'Act' },
  { id: 'escort', label: 'Escort a wagon (Shift: rob)', code: 'KeyP', group: 'Act' },
  { id: 'draw', label: 'Draw or sheathe', code: 'KeyX', group: 'Fight' },
  { id: 'strike', label: 'Strike (again: string)', code: 'KeyZ', group: 'Fight' },
  { id: 'guard', label: 'Guard (hold)', code: 'KeyB', group: 'Fight' },
  { id: 'evade', label: 'Dodge (Shift: roll)', code: 'Digit8', group: 'Fight' },
  { id: 'clinch', label: 'Shove (Shift: takedown)', code: 'Digit9', group: 'Fight' },
  { id: 'disarm', label: 'Disarm', code: 'Digit0', group: 'Fight' },
  { id: 'heavy', label: 'Heavy blow (or hold click)', code: 'Digit3', group: 'Fight' },
  { id: 'kick', label: 'Front kick', code: 'Digit5', group: 'Fight' },
  { id: 'throw', label: 'Throw or recover spear', code: 'Digit4', group: 'Fight' },
  { id: 'bow', label: 'Bow', code: 'Digit2', group: 'Fight' },
  { id: 'bag', label: 'Bag', code: 'KeyI', group: 'Panels' },
  { id: 'journal', label: 'Journal', code: 'KeyL', group: 'Panels' },
  { id: 'map', label: 'Map', code: 'KeyM', group: 'Panels' },
  { id: 'turn-left', label: 'Turn view left', code: 'KeyQ', group: 'View' },
  { id: 'turn-right', label: 'Turn view right', code: 'KeyE', group: 'View' },
  { id: 'camera', label: 'Camera', code: 'KeyV', group: 'View' },
  { id: 'interface', label: 'Hide interface', code: 'KeyU', group: 'View' },
]

/** Keys the menus and the browser need; never bound. */
export const reserved = /^(Escape|Tab|Enter|NumpadEnter|F\d+|Meta.*|Control.*|Alt.*|OS.*|ContextMenu)$/

export type Bindings = Readonly<Record<string, string>>

/** The key an action is on: the player's choice, else its usual code. */
export const keyOf = (bindings: Bindings, action: Action) => bindings[action.id] ?? action.code

/**
 * Rebinds `id` to `code`, keeping every key on one action: an action that
 * had `code` takes `id`'s old key. Returns new bindings, or the same ones
 * when the code is reserved or the action unknown.
 */
export function bind(bindings: Bindings, id: string, code: string): Bindings {
  const action = actions.find((a) => a.id === id)
  if (!action || reserved.test(code)) return bindings
  const old = keyOf(bindings, action)
  const next: Record<string, string> = { ...bindings }
  const other = actions.find((a) => a.id !== id && keyOf(bindings, a) === code)
  if (other) next[other.id] = old
  next[id] = code
  // Store only what differs from the usual keys.
  for (const a of actions) if (next[a.id] === a.code) delete next[a.id]
  return next
}

/** Drops unknown actions, reserved or duplicate keys; keeps the rest. */
export function clean(value: unknown): Bindings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  let out: Bindings = {}
  for (const a of actions) {
    const code = (value as Record<string, unknown>)[a.id]
    if (typeof code === 'string' && /^[A-Za-z0-9]{2,20}$/.test(code)) out = bind(out, a.id, code)
  }
  return out
}

/**
 * Physical code → the code the game should see, or null to swallow it.
 * Codes not in the map pass through unchanged.
 */
export function remap(bindings: Bindings): ReadonlyMap<string, string | null> {
  const map = new Map<string, string | null>()
  const bound = new Set(actions.map((a) => keyOf(bindings, a)))
  for (const a of actions) {
    const key = keyOf(bindings, a)
    if (key === a.code) continue
    map.set(key, a.code)
    if (!bound.has(a.code)) map.set(a.code, null)
  }
  return map
}

/** A key's name for the player: "F", "Space", "Left shift", "2". */
export function keyName(code: string) {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (/^Numpad\d$/.test(code)) return 'Num ' + code.slice(6)
  const named: Record<string, string> = {
    Space: 'Space', ShiftLeft: 'Left shift', ShiftRight: 'Right shift',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Semicolon: ';', Quote: "'", Backslash: '\\', Comma: ',', Period: '.', Slash: '/',
    CapsLock: 'Caps lock', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
    Home: 'Home', End: 'End', PageUp: 'Page up', PageDown: 'Page down',
  }
  return named[code] ?? code
}

const synthetic = new WeakSet<Event>()

/**
 * Installs the layer. Call before anything else listens for keys, so it sees
 * every key first. `capture` hands the next key press to a rebinding prompt.
 */
export function installKeymap(read: () => Bindings) {
  let map = remap(read())
  let grab: ((code: string) => void) | undefined
  const translate = (event: KeyboardEvent) => {
    if (synthetic.has(event)) return
    if (grab && event.type === 'keydown') {
      event.preventDefault()
      event.stopImmediatePropagation()
      const take = grab
      grab = undefined
      take(event.code)
      return
    }
    const target = event.target
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return
    if (!map.has(event.code)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const code = map.get(event.code)
    if (!code) return
    const copy = new KeyboardEvent(event.type, {
      code,
      key: code.startsWith('Key') ? code.slice(3).toLowerCase() : code === 'Space' ? ' ' : code.startsWith('Digit') ? code.slice(5) : event.key,
      repeat: event.repeat,
      shiftKey: event.shiftKey,
      bubbles: true,
      cancelable: true,
    })
    synthetic.add(copy)
    ;(target ?? window).dispatchEvent(copy)
  }
  addEventListener('keydown', translate, { capture: true })
  addEventListener('keyup', translate, { capture: true })
  return {
    /** Call after the bindings change. */
    refresh() {
      map = remap(read())
    },
    /** The next key pressed goes to `take` instead of the game; Escape cancels with ''. */
    capture(take: (code: string) => void) {
      grab = (code) => take(code === 'Escape' ? '' : code)
    },
    cancel() {
      grab = undefined
    },
  }
}
