import { finishNames } from '../items/palettes.ts'
import { finishFor } from '../items/finishes.ts'
import { meal } from '../npc/market-job.ts'
// The inventory panel. I opens and closes it; click a stack or a worn item to
// select it, then Equip / Unequip (double-click does the same). Escape closes.
// While it is open the keyboard belongs to the panel and the player stands
// still. DOM is built with textContent only.
import { SLOT_KINDS, type SlotKind } from '../items/definitions.ts'
import type { Position } from '../items/equipment.ts'
import type { Bag } from '../items/kit.ts'

const columns = 6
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
    appearance?: (panel: HTMLElement, back: () => void) => void
    changed: () => void
    canOpen: () => boolean
    use?: (slot: number) => boolean
  },
) {
  const panel = document.createElement('section')
  panel.id = 'inventory'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Inventory')
  document.body.append(panel)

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
    box.append(make('b', item.name))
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
          if (equipment.setVariant(position, select.value)) options.changed()
          select.blur()
        })
        label.append(select)
        box.append(label)
      }
    } else if (item.equip) {
      const b = make('button', 'Equip')
      b.type = 'button'
      b.addEventListener('click', () => equip())
      box.append(b)
    }
    if (
      !worn &&
      selected?.kind === 'slot' &&
      stack.item === meal &&
      options.use
    ) {
      const slot = selected.index
      const button = make('button', 'Eat')
      button.type = 'button'
      button.addEventListener('click', () => {
        if (!options.use?.(slot)) return
        selected = undefined
        message = 'Well fed · Move 8% faster for 90 seconds of play.'
        render()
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
  }

  function unequip() {
    if (selected?.kind !== 'worn') return
    const result = bag.equipment.unequip(bag.inventory, selected.position)
    message = result.ok ? '' : reasons[result.reason]
    if (result.ok) selected = undefined
    options.changed()
    render()
  }

  function render() {
    panel.replaceChildren()
    const { inventory, equipment } = bag
    const head = make('div', '', 'head')
    head.append(make('b', 'Belongings'))
    if (options.appearance) {
      const edit = make('button', 'Appearance')
      edit.onclick = () => options.appearance?.(panel, render)
      head.append(edit)
    }
    const kg = inventory.weight() + equipment.weight()
    head.append(make('span', `Carrying ${kg.toFixed(1)} kg`, 'facts'))
    panel.append(head)

    const body = make('div', '', 'body')
    const worn = make('ul', '', 'worn')
    for (const position of equipmentRows(
      equipment.entries().map((e) => e.position),
    )) {
      const stack = equipment.at(position)
      const li = make('li')
      const b = make('button', '', stack ? 'filled' : '')
      b.type = 'button'
      b.append(
        make('small', positionLabel(position)),
        make('span', stack ? inventory.registry.get(stack.item).name : '—'),
      )
      if (stack) {
        if (selected?.kind === 'worn' && selected.position === position)
          b.classList.add('selected')
        b.addEventListener('click', () => {
          selected = { kind: 'worn', position }
          message = ''
          render()
        })
        b.addEventListener('dblclick', () => {
          selected = { kind: 'worn', position }
          unequip()
        })
      } else b.disabled = true
      li.append(b)
      worn.append(li)
    }
    const grid = make('div', '', 'grid')
    grid.style.setProperty('--columns', String(columns))
    for (let i = 0; i < inventory.capacity; i++) {
      const stack = inventory.at(i)
      const b = make('button', '', 'slot' + (stack ? ' filled' : ''))
      b.type = 'button'
      if (stack) {
        const item = inventory.registry.get(stack.item)
        b.append(make('span', item.name))
        if (stack.count > 1) b.append(make('small', '×' + stack.count))
        const finish = finishFor(item.id, stack.variant)
        if (finish && finish !== 'Original') b.append(make('small', finish))
        b.title = item.name
        if (selected?.kind === 'slot' && selected.index === i)
          b.classList.add('selected')
        b.addEventListener('click', () => {
          selected = { kind: 'slot', index: i }
          message = ''
          render()
        })
        b.addEventListener('dblclick', () => {
          selected = { kind: 'slot', index: i }
          equip()
        })
      } else b.setAttribute('aria-label', 'Empty slot')
      grid.append(b)
    }
    body.append(worn, grid)
    panel.append(
      body,
      describe(),
      make('div', 'I  Close   ·   Esc  Close', 'keys'),
    )
  }

  function open() {
    selected = undefined
    message = ''
    render()
    panel.hidden = false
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
