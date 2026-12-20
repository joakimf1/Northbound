import { itemDrawing } from './pack-art.ts'
import { finishNames } from '../items/palettes.ts'
import { finishFor } from '../items/finishes.ts'
import { serving } from '../npc/market-job.ts'
// The inventory panel. I opens and closes it; click a stack or a worn item to
// select it, then Equip / Unequip (double-click does the same). Escape closes.
// While it is open the keyboard belongs to the panel and the player stands
// still. DOM is built with textContent only.
import { SLOT_KINDS, type SlotKind } from '../items/definitions.ts'
import type { Position } from '../items/equipment.ts'
import type { Bag } from '../items/kit.ts'

const reasons = {
  'not-equippable': 'That cannot be worn.',
  'inventory-full': 'No room in the bag for what it would replace.',
  'empty-slot': 'Nothing there.',
} as const

const slotLabel: Record<SlotKind, string> = {
  head: 'Head',
  shoulders: 'Shoulders',
  torso: 'Body',
  hands: 'Hands',
  legs: 'Legs',
  feet: 'Feet',
  cloak: 'Cloak',
  belt: 'Belt',
  mainHand: 'Main hand',
  offHand: 'Off hand',
  ranged: 'Ranged',
  quiver: 'Quiver',
  accessory: 'Ring',
}

/** Rows to list: each kind's first position, plus anything else worn. */
export function equipmentRows(worn: readonly Position[]): Position[] {
  const rows = new Set<Position>(SLOT_KINDS.map((k) => `${k}/0` as Position))
  rows.add('accessory/1')
  for (const p of worn) rows.add(p)
  const key = (p: Position) => {
    const [slot, layer] = p.split('/')
    return SLOT_KINDS.indexOf(slot as SlotKind) * 10 + Number(layer)
  }
  return [...rows].sort((a, b) => key(a) - key(b))
}

export function positionLabel(position: Position) {
  const [slot, layer] = position.split('/') as [SlotKind, string]
  const base = slotLabel[slot]
  return slot === 'torso' || slot === 'accessory'
    ? `${base} ${Number(layer) + 1}`
    : base
}

type Selection =
  | { kind: 'slot'; index: number }
  | { kind: 'worn'; position: Position }
  | undefined

export function inventoryPanel(
  bag: Bag,
  options: {
    portrait?: () => HTMLCanvasElement
    appearance?: (panel: HTMLElement, back: () => void) => void
    changed: () => void
    canOpen: () => boolean
    use?: (slot: number) => boolean
  },
) {
  const panel = document.createElement('section')
  panel.id = 'inventory'
  panel.hidden = true
  panel.tabIndex = -1
  panel.setAttribute('aria-label', 'Inventory')
  document.body.append(panel)

  let filter = 'All'
  let selected: Selection
  let message = ''

  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text = '',
    className = '',
  ) => {
    const node = document.createElement(tag)
    if (text) node.textContent = text
    if (className) node.className = className
    return node
  }

  function describe() {
    const box = make('div', '', 'detail')
    const { inventory, equipment } = bag
    let stack, worn
    if (selected?.kind === 'slot') stack = inventory.at(selected.index)
    if (selected?.kind === 'worn') {
      stack = equipment.at(selected.position)
      worn = true
    }
    if (!stack) {
      box.append(make('span', message || 'Select an item.', 'hint'))
      return box
    }
    const item = inventory.registry.get(stack.item)
    box.append(make('h3', item.name))
    const facts = [
      item.category,
      stack.count > 1 ? `×${stack.count}` : '',
      `${(item.weight * stack.count).toFixed(1)} kg`,
      item.equip?.twoHanded ? 'two-handed' : '',
    ].filter(Boolean)
    box.append(make('span', facts.join(' · '), 'facts'))
    if (worn) {
      const b = make('button', 'Unequip')
      b.type = 'button'
      b.addEventListener('click', () => unequip())
      box.append(b)
      const finish = finishFor(item.id, stack.variant)
      if (finish && selected?.kind === 'worn') {
        const position = selected.position
        const label = make('label', 'Finish ')
        const select = make('select')
        for (const name of finishNames) select.append(new Option(name, name))
        select.value = finish
        select.addEventListener('change', () => {
          if (equipment.setVariant(position, select.value)) {
            options.changed()
            options.portrait?.()
          }
          select.blur()
        })
        label.append(select)
        box.append(label)
      }
    } else if (item.equip) {
      if (item.equip.twoHanded && equipment.at('offHand/0')) {
        box.append(make('span', 'Your off-hand item goes back in the bag.', 'hint'))
      }
      const b = make('button', 'Equip')
      b.type = 'button'
      b.addEventListener('click', () => equip())
      box.append(b)
    }
    if (
      !worn &&
      selected?.kind === 'slot' &&
      serving(stack.item) &&
      options.use
    ) {
      const slot = selected.index
      const button = make('button', 'Eat')
      button.type = 'button'
      button.addEventListener('click', () => {
        if (!options.use?.(slot)) {
          message='Stand still on land to eat.'
          render()
          return
        }
        selected = undefined
        message = ''
        close()
      })
      box.append(button)
    }
    if (message) box.append(make('span', message, 'hint'))
    return box
  }

  function equip() {
    if (selected?.kind !== 'slot') return
    const result = bag.equipment.equip(bag.inventory, selected.index)
    message = result.ok ? '' : reasons[result.reason]
    selected = undefined
    options.changed()
    render()
    panel.focus({ preventScroll: true })
  }

  function unequip() {
    if (selected?.kind !== 'worn') return
    const result = bag.equipment.unequip(bag.inventory, selected.position)
    message = result.ok ? '' : reasons[result.reason]
    if (result.ok) selected = undefined
    options.changed()
    render()
    panel.focus({ preventScroll: true })
  }

  function render() {
    panel.replaceChildren()
    const { inventory, equipment } = bag
    const packed = inventory.entries()
    const equipped = equipment.entries()
    const head = make('div', '', 'head')
    const title = make('div')
    const kg = inventory.weight() + equipment.weight()
    title.append(
      make('h2', 'Belongings'),
      make('span', `${packed.length} of ${inventory.capacity} pack spaces · ${kg.toFixed(1)} kg carried`, 'facts'),
    )
    head.append(title)
    const controls = make('div', '', 'bag-controls')
    if (options.appearance) {
      const edit = make('button', 'Appearance')
      edit.onclick = () => options.appearance?.(panel, render)
      controls.append(edit)
    }
    const closeButton = make('button', 'Close')
    closeButton.type = 'button'
    closeButton.onclick = close
    controls.append(closeButton)
    head.append(controls)
    panel.append(head)

    const body = make('div', '', 'body')
    let detail = describe()
    function select(next: Selection, button: HTMLButtonElement) {
      selected = next
      message = ''
      body.querySelector('.slot[aria-pressed=true], .worn [aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
      button.setAttribute('aria-pressed', 'true')
      const updated = describe()
      detail.replaceWith(updated)
      detail = updated
    }
    const outfit = make('section')
    if (options.portrait) outfit.append(options.portrait())
    outfit.append(make('h3', 'Equipped'))
    const worn = make('ul', '', 'worn')
    for (const position of equipmentRows(equipped.map((e) => e.position))) {
      const stack = equipment.at(position)
      if (!stack) continue
      const li = make('li')
      const b = make('button')
      b.type = 'button'
      b.append(
        make('span', positionLabel(position), 'facts'),
        make('span', inventory.registry.get(stack.item).name),
      )
      b.setAttribute('aria-pressed', String(selected?.kind === 'worn' && selected.position === position))
      b.addEventListener('click', () => select({ kind: 'worn', position }, b))
      b.addEventListener('dblclick', unequip)
      li.append(b)
      worn.append(li)
    }
    outfit.append(equipped.length ? worn : make('div', 'Nothing equipped.', 'hint'))
    const pack = make('section')
    const filters = make('div', '', 'pack-filters')
    const categories = ['All', 'Gear', 'Supplies']
    for (const category of categories) {
      const button = make('button', category)
      button.setAttribute('aria-pressed', String(category === filter))
      button.onclick = () => {
        filter = category
        selected = undefined
        message = ''
        render()
        panel.querySelector<HTMLButtonElement>('.pack-filters [aria-pressed=true]')?.focus()
      }
      filters.append(button)
    }
    pack.append(filters)
    const grid = make('div', '', 'grid')
    for (const { index, stack } of packed) {
      const b = make('button', '', 'slot filled')
      b.type = 'button'
      const item = inventory.registry.get(stack.item)
      if (filter === 'Gear' && !item.equip) continue
      if (filter === 'Supplies' && item.equip) continue
      b.append(itemDrawing(item), make('span', item.name))
      if (stack.count > 1) b.append(make('span', '×' + stack.count, 'facts'))
      const finish = finishFor(item.id, stack.variant)
      if (finish && finish !== 'Original') b.append(make('span', finish, 'facts'))
      b.title = item.name
      b.setAttribute('aria-pressed', String(selected?.kind === 'slot' && selected.index === index))
      b.addEventListener('click', () => select({ kind: 'slot', index }, b))
      if (item.equip) b.addEventListener('dblclick', equip)
      grid.append(b)
    }
    pack.append(grid.childElementCount ? grid : make('div', packed.length ? 'No items in this group.' : 'Your pack is empty.', 'hint'))
    body.append(outfit, pack)
    panel.append(body, detail)
  }

  function open() {
    filter = 'All'
    selected = undefined
    message = ''
    render()
    panel.hidden = false
    panel.focus({ preventScroll: true })
  }

  function close() {
    panel.hidden = true
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (panel.hidden) {
        if (e.code === 'KeyI' && !e.repeat && options.canOpen()) {
          e.preventDefault()
          open()
        }
        return
      }
      if (e.target instanceof HTMLButtonElement && panel.contains(e.target) &&
          (e.code === 'Space' || e.code === 'Enter')) {
        e.stopImmediatePropagation()
        return
      }
      if (e.code === 'KeyI' || e.code === 'Escape') {
        if (!e.repeat) close()
      } else if (!/^(Key[WASDQEGCF]|Shift|Space|Enter)/.test(e.code)) return
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    { capture: true },
  )

  return {
    get active() {
      return !panel.hidden
    },
    close,
    /** Re-draws after the bag changed elsewhere (e.g. a loaded save). */
    refresh() {
      if (!panel.hidden) render()
    },
  }
}
