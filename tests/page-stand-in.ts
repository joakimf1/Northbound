// Just enough of a page for unit tests of modules that build their own DOM.
// Import it before the module under test, and import that one with `await
// import()`. Layout, styles and real focus are for the Playwright specs.
import { registerHooks } from 'node:module'

// Vite turns `import './x.css'` into a style; Node has nothing to do with it.
registerHooks({
  load: (url, context, next) =>
    url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})

export class Node {
  children: Node[] = []
  className = ''
  id = ''
  type = ''
  tabIndex = 0
  hidden = false
  disabled = false
  checked = false
  onclick?: () => void
  readonly tag: string
  private text = ''
  private readonly attributes = new Map<string, string>()
  readonly classList = {
    add: (name: string) => void (this.className = [...this.classes(), name].join(' ')),
    contains: (name: string) => this.classes().includes(name),
  }
  constructor(tag: string) {
    this.tag = tag
  }
  classes() {
    return this.className.split(' ').filter(Boolean)
  }
  get textContent(): string {
    return this.text + this.children.map((c) => c.textContent).join('')
  }
  set textContent(value: string) {
    this.children = []
    this.text = value
  }
  append(...nodes: (Node | string)[]) {
    for (const node of nodes) {
      if (node instanceof Node) this.children.push(node)
      else this.children.push(Object.assign(new Node('#text'), { textContent: node }))
    }
  }
  replaceChildren(...nodes: Node[]) {
    this.text = ''
    this.children = nodes
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }
  addEventListener() {}
  focus() {
    page.focused = this
  }
  /** Everything below this that fits. */
  all(fits: (node: Node) => boolean): Node[] {
    return this.children.flatMap((c) => [...(fits(c) ? [c] : []), ...c.all(fits)])
  }
  /** The button with this label, as a screen reader finds it. */
  button(label: string) {
    const found = this.all((n) => n.tag === 'button' && (n.getAttribute('aria-label') ?? n.textContent) === label)
    if (found.length !== 1) throw new Error(`${found.length} buttons are called ${label}`)
    return found[0]!
  }
  /** A click does nothing on a disabled button. */
  click() {
    if (!this.disabled) this.onclick?.()
  }
}

type Key = { code: string; repeat?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }
const listeners = new Map<string, ((event: unknown) => void)[]>()

export const page = {
  body: new Node('body'),
  focused: undefined as Node | undefined,
  /** Elements that the page itself has, by selector. */
  has: new Map<string, Node>(),
  /** Tells the window's listeners; an event is taken if one stops it. */
  send(type: string, event: object = {}) {
    let taken = false
    let prevented = false
    for (const listener of listeners.get(type) ?? [])
      listener({
        ...event,
        preventDefault: () => void (prevented = true),
        stopImmediatePropagation: () => void (taken = true),
      })
    return taken && prevented
  },
  /** Presses a key; true if it was kept from the rest of the game. */
  press(key: string | Key) {
    return page.send('keydown', typeof key === 'string' ? { code: key } : key)
  },
}

Object.assign(globalThis, {
  document: {
    body: page.body,
    createElement: (tag: string) => new Node(tag),
    querySelector: (selector: string) => page.has.get(selector) ?? null,
  },
  window: Object.assign(globalThis.window ?? {}, {
    addEventListener: (type: string, listener: (event: unknown) => void) =>
      void listeners.set(type, [...(listeners.get(type) ?? []), listener]),
  }),
})
