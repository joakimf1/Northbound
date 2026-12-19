// The Settings page of the main and pause menus: interface size, captions
// and the keys. Built with textContent only; every change is kept at once.
import './settings-panel.css'
import { actions, bind, keyName, keyOf, type Action } from './keymap.ts'
import { applyScale, saveSettings, scales, type Settings } from './settings.ts'

export interface SettingsHost {
  settings: Settings
  /** The key layer, to hand it the next key press and to refresh it. */
  keymap: { capture(take: (code: string) => void): void; cancel(): void; refresh(): void }
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  return node
}

/** `extra` builds a section shown after the keys (the Developer tools in a dev build). */
export function settingsPage(panel: HTMLElement, host: SettingsHost, back: () => void, extra?: () => HTMLElement) {
  const commit = (next: Partial<Settings>) => {
    host.settings = { ...host.settings, ...next }
    saveSettings(host.settings)
    host.keymap.refresh()
  }

  function choice<T>(label: string, options: readonly T[], current: () => T, name: (o: T) => string, pick: (o: T) => void) {
    const row = el('div', '', 'settings-choice')
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', label)
    const buttons = options.map((option) => {
      const b = el('button', name(option))
      b.type = 'button'
      b.addEventListener('click', () => {
        pick(option)
        sync()
      })
      return b
    })
    const sync = () =>
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i] === current())))
    sync()
    row.append(...buttons)
    const line = el('div', '', 'settings-line')
    line.append(el('span', label, 'settings-label'), row)
    return line
  }

  function render() {
    host.keymap.cancel()
    const head = el('div', '', 'settings-head')
    head.append(el('span', 'Settings', 'eyebrow'), el('h2', 'Comfort and keys'))
    const comfort = el('section', '', 'settings-comfort')
    comfort.append(
      el('h3', 'Reading'),
      choice('Interface size', scales, () => host.settings.scale, (s) => `${Math.round(s * 100)}%`, (s) => {
        commit({ scale: s })
        applyScale(s)
      }),
      choice('Captions for sounds', [false, true], () => host.settings.captions, (on) => (on ? 'On' : 'Off'), (on) =>
        commit({ captions: on })),
      choice('Objective line', [false, true], () => host.settings.objectives, (on) => (on ? 'On' : 'Off'), (on) =>
        commit({ objectives: on })),
      choice('Tips', [false, true], () => host.settings.tips, (on) => (on ? 'On' : 'Off'), (on) =>
        commit({ tips: on })),
    )
    const keys = el('section', '', 'settings-keys')
    keys.append(el('h3', 'Keys'))
    // Three columns of about equal height: Move; Act over Panels; Fight over View.
    const columns: Action['group'][][] = [['Move'], ['Act', 'Panels'], ['Fight', 'View']]
    const grid = el('div', '', 'settings-groups')
    for (const groups of columns) {
      const column = el('div', '', 'settings-column')
      for (const group of groups) {
        const list = el('div', '', 'settings-group')
        list.append(el('span', group, 'eyebrow'))
        for (const action of actions.filter((a) => a.group === group)) list.append(keyRow(action))
        column.append(list)
      }
      grid.append(column)
    }
    const note = el('p', 'Choose a key, then press the new one. Esc cancels. A key already in use swaps places.', 'settings-note')
    keys.append(grid, note)
    const foot = el('div', '', 'settings-foot')
    const reset = el('button', 'Usual keys')
    reset.type = 'button'
    reset.addEventListener('click', () => {
      commit({ keys: {} })
      render()
    })
    const done = el('button', 'Back')
    done.type = 'button'
    done.append(el('kbd', 'Esc'))
    done.addEventListener('click', () => {
      host.keymap.cancel()
      back()
    })
    foot.append(reset, done)
    panel.replaceChildren(head, comfort, keys, ...(extra ? [extra()] : []), foot)
    panel.scrollTop = 0
    done.focus({ preventScroll: true })
  }

  function keyRow(action: Action) {
    const row = el('div', '', 'settings-key')
    const label = el('span', action.label)
    const key = el('button', keyName(keyOf(host.settings.keys, action)), 'settings-kbd')
    key.type = 'button'
    key.setAttribute('aria-label', `${action.label}: ${keyName(keyOf(host.settings.keys, action))}. Change`)
    if (keyOf(host.settings.keys, action) !== action.code) key.classList.add('changed-key')
    key.addEventListener('click', () => {
      key.textContent = 'Press a key'
      key.classList.add('listening')
      host.keymap.capture((code) => {
        if (code) commit({ keys: bind(host.settings.keys, action.id, code) })
        render()
        panel.querySelector<HTMLButtonElement>(`[data-action="${action.id}"]`)?.focus()
      })
    })
    key.dataset.action = action.id
    row.append(label, key)
    return row
  }

  render()
}
