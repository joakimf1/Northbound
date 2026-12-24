import './ledger.css'
import { complete, plans, stage } from '../economy/farm.ts'
import { lots } from '../world/farm-layout.ts'
import { farmBook, type FarmPage } from './farm.ts'
import { barleyStatus, tendBarley } from '../world/barley-state.ts'
import type { GameState } from '../save/session.ts'
import { holdingTargets } from '../world/homestead-layout.ts'
import {
  board,
  chestInventory,
  collectWood,
  fixRoof,
  hasHolding,
  planeBoards,
  roofCost,
  roofFixed,
  timberLeft,
  transfer,
  wood,
} from '../world/holding-state.ts'

function yardTarget(game: GameState, pos: { x: number; z: number }) {
  for (const lot of lots) {
    const z = lot.id === 'pier' ? lot.z + lot.d / 2 : lot.z - lot.d / 2 - .85
    if (Math.hypot(pos.x - lot.x, pos.z - z) >= 1.38 || !stage(game, lot.id)) continue
    if (lot.id === 'storehouse' && complete(game, lot.id))
      return { id: 'chest' as const, label: 'Open storehouse' }
    const page: FarmPage = lot.id === 'hamlet' ? 'Settlement'
      : lot.id === 'stable' && complete(game, lot.id) ? 'Livestock' : 'Buildings'
    return { id: 'yard' as const, page, label: plans[lot.id].name + ' · ' + page }
  }
}

export function holdingPanel(
  game: GameState,
  clearInput: () => void,
  onInventory: () => void,
) {
  const hint = document.createElement('div')
  hint.id = 'holding-hint'
  hint.hidden = true
  const panel = document.createElement('section')
  panel.id = 'holding-panel'
  panel.className = 'ledger'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Smallholding')
  document.body.append(hint, panel)
  let mode: 'chest' | 'bench' | 'yard' | undefined
  let page: FarmPage | undefined
  let near: (typeof holdingTargets)[number] | ReturnType<typeof yardTarget>
  let note = ''
  let until = 0

  function button(text: string, run: () => void) {
    const control = document.createElement('button')
    control.type = 'button'
    control.textContent = text
    control.onclick = run
    return control
  }
  function close() {
    page = undefined
    mode = undefined
    panel.hidden = true
    note = ''
    clearInput()
  }
  function refresh(result: string) {
    note = result
    onInventory()
    render()
  }
  function render() {
    panel.replaceChildren()
    const title = document.createElement('h2')
    title.textContent =
      page ? 'Your smallholding' : mode === 'chest' ? 'Smallholding chest' : 'Timber workbench'
    panel.append(title)
    function turn(next?: FarmPage) {
      page = next
      note = ''
      render()
      panel.scrollTop = 0
      panel.querySelector<HTMLButtonElement>(next ? 'button[aria-current]' : 'button')?.focus()
    }
    if (page) {
      panel.append(farmBook(game, page, turn, refresh))
      if (mode !== 'yard') panel.append(button(mode === 'chest' ? 'Back to chest' : 'Back to bench', () => turn()))
    } else if (mode === 'chest') {
      try {
        const chest = chestInventory(game)
        const columns = document.createElement('div')
        columns.className = 'holding-columns'
        for (const [label, inventory, direction] of [
          ['Your bag', game.bag.inventory, 'store'],
          ['Chest', chest, 'withdraw'],
        ] as const) {
          const column = document.createElement('section')
          const head = document.createElement('h3')
          head.textContent =
            label +
            ' · ' +
            (inventory.capacity - inventory.freeSlots()) +
            '/' +
            inventory.capacity
          column.append(head)
          for (const { index, stack } of inventory.entries()) {
            const row = document.createElement('div')
            row.className = 'holding-item'
            const name = document.createElement('span')
            name.textContent =
              inventory.registry.get(stack.item).name +
              (stack.count > 1 ? ' ×' + stack.count : '')
            row.append(
              name,
              button(direction === 'store' ? 'Store one' : 'Take one', () =>
                refresh(transfer(game, direction, index)),
              ),
            )
            if (stack.count > 1)
              row.append(
                button('All', () =>
                  refresh(transfer(game, direction, index, true)),
                ),
              )
            column.append(row)
          }
          columns.append(column)
        }
        panel.append(columns)
      } catch {
        note = 'The saved chest contents cannot be read.'
      }
    } else {
      const help = document.createElement('p')
      const bag = game.bag.inventory
      help.textContent = `One pine timber makes two boards. You carry ${bag.count(wood)} timber and ${bag.count(board)} boards. The shed roof takes ${roofCost} boards.`
      panel.append(
        help,
        button('Make two boards', () => refresh(planeBoards(game))),
      )
    }
    if (!page) panel.append(button('Manage farm', () => turn('Buildings')))
    const status = document.createElement('p')
    status.setAttribute('aria-live', 'polite')
    status.textContent = note
    panel.append(status, button('Close (Esc)', close))
  }
  function act() {
    if (!near) return
    if (!hasHolding(game)) note = 'Ask Hallvard about this smallholding first.'
    else if (near.id === 'wood') note = collectWood(game)
    else if (near.id === 'roof') note = fixRoof(game)
    else if (near.id === 'barley') note = tendBarley(game)
    else {
      mode = near.id
      if (near.id === 'yard') page = near.page
      panel.hidden = false
      hint.hidden = true
      clearInput()
      note = ''
      render()
      panel.querySelector('button')?.focus()
      return
    }
    until = performance.now() + 2450
    onInventory()
  }

  window.addEventListener(
    'keydown',
    (event) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return
      if (mode && (event.code === 'Escape' || event.code === 'KeyF')) close()
      else if (!mode && near && event.code === 'KeyF' && !event.repeat) act()
      else if (!mode || !/^Key[WASDQEGCMITRHV]$/.test(event.code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    { capture: true },
  )
  return {
    get active() {
      return mode !== undefined
    },
    update(pos: { x: number; z: number }, enabled: boolean) {
      near = undefined
      if (enabled && !mode) {
        let distance = 1.38
        for (const candidate of holdingTargets) {
          const d = Math.hypot(pos.x - candidate.x, pos.z - candidate.z)
          if (d < distance) {
            distance = d
            near = candidate
          }
        }
        near ??= yardTarget(game, pos)
      }
      hint.hidden = !near
      if (near) {
        const label =
          near.id === 'barley'
            ? barleyStatus(game)
            : near.id === 'roof' && roofFixed(game)
              ? 'Inspect repaired roof'
              : near.id === 'wood' && timberLeft(game) < 1
                ? 'Inspect empty timber rack'
                : near.label
        const message = performance.now() < until ? note : 'F · ' + label
        if (hint.textContent !== message) hint.textContent = message
      }
    },
  }
}
