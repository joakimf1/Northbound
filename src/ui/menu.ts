// The main menu (New Game, Continue) and the pause menu (Esc: Resume, Save
// game, Main menu). Both hold the player still while open. A small toast
// confirms saves. DOM is built with textContent only.
import { formatPlayTime } from '../save/session.ts'
import { line } from './hud.ts'
import { nameOf, tap } from './keys.ts'
import type { SaveFile } from '../save/format.ts'

export interface MenuActions {
  appearance?: (panel: HTMLElement, back: () => void) => void
  newGame: () => void
  /** Loads the save; resolves false if it could not be loaded. */
  continueGame: (file: SaveFile) => Promise<boolean>
  save: () => Promise<boolean>
  /** Saves, then returns to the main menu. */
  toMain: () => Promise<void>
  latest: () => Promise<SaveFile | undefined>
  /** Longer games kept when another tab or a new game took their place. */
  earlier?: (latest: SaveFile | undefined) => Promise<SaveFile[]>
  /** The economy preset of the current game: its name, and a way to change it. */
  economy?: { label(): string; cycle(): string }
  /** The running game as a file to keep (pause menu). */
  exportSave?: () => { name: string; text: string }
  /** Reads a chosen file into a save; throws with a message fit to show. */
  readSave?: (text: string) => SaveFile
  /** A note about the saves, such as a damaged one passed over. */
  notice?: () => string | undefined
  /**
   * Builds the Settings page into `panel`; `back` returns to the menu,
   * `paused` is true in the pause menu (a game is running).
   */
  settings?: (panel: HTMLElement, back: () => void, paused: boolean) => void
  /** Opens the View panel beside the running world (src/ui/lab.ts). */
  view?: () => void
}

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

export function menus(actions: MenuActions, options: { canPause: () => boolean }) {
  const screen = make('section', '', 'menu')
  screen.id = 'menu'
  screen.setAttribute('role', 'dialog')
  document.body.append(screen)
  const toast = line('toast', 'top')
  // The one button on the screen: everything else is behind it.
  const opener = make('button')
  opener.id = 'menu-button'
  opener.type = 'button'
  opener.title = 'Menu (Esc)'
  opener.setAttribute('aria-label', 'Menu')
  opener.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12"/></svg>'
  opener.addEventListener('click', () => {
    opener.blur()
    if (mode === 'closed' && options.canPause()) pause()
  })
  document.body.append(opener)

  let mode: 'main' | 'pause' | 'closed' = 'main'
  let toastTimer = 0

  /** A message under the compass: longer up the more there is to read. */
  function say(text: string) {
    toast.show(text)
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => toast.show(), Math.max(2200, 900 + 48 * text.length))
  }

  function button(label: string, run: () => void | Promise<void>, disabled = false) {
    const b = make('button', label)
    b.type = 'button'
    b.disabled = disabled
    b.addEventListener('click', () => void run())
    return b
  }

  async function main(note = '') {
    mode = 'main'
    screen.hidden = false
    screen.replaceChildren(make('small', 'Hrafnfjord'), make('h2', 'Northbound'))
    const latest = await actions.latest()
    const earlier = (await actions.earlier?.(latest)) ?? []
    // A second click on New Game confirms it when a save exists.
    let sure = false
    const list = make('div', '', 'choices')
    const loader = (label: string, file: SaveFile | undefined) => {
      const load = button(
        label,
        async () => {
          load.disabled = true
          if (!(await actions.continueGame(file!))) {
            load.disabled = false
            screen.append(make('p', 'That save could not be loaded.', 'note'))
            return
          }
          close()
        },
        !file,
      )
      return load
    }
    const resume = loader('Continue', latest)
    const fresh = button('New Game', () => {
      if (latest && !sure) {
        sure = true
        fresh.textContent = 'Start over? Your autosave will be replaced'
        return
      }
      actions.newGame()
      close()
    })
    list.append(resume)
    for (const file of earlier) list.append(loader(`Earlier game: ${file.gameDate}, ${formatPlayTime(file.playSeconds)}`, file))
    if (actions.appearance) {
      list.append(button('Create character', () => {
        const editor = make('div', '', 'character-editor')
        screen.replaceChildren(editor)
        actions.appearance?.(editor, () => void main(note))
      }))
    }
    list.append(fresh)
    if (actions.readSave) list.append(importer(actions.readSave))
    if (actions.settings) list.append(settingsButton(() => void main(note)))
    screen.append(list)
    if (latest)
      screen.append(
        make(
          'p',
          `${latest.label} · ${latest.gameDate} · ${formatPlayTime(latest.playSeconds)} played`,
          'note',
        ),
      )
    const notice = actions.notice?.()
    if (notice) screen.append(make('p', notice, 'note'))
    if (note) screen.append(make('p', note, 'note'))
    resume.focus()
  }

  /** Opens the Settings page in place of the menu; Esc or Back returns. */
  function settingsButton(back: () => void) {
    return button('Settings', () => {
      const page = make('div', '', 'settings subpage')
      page.setAttribute('role', 'document')
      const paused = mode === 'pause'
      screen.replaceChildren(page)
      actions.settings?.(page, back, paused)
    })
  }

  /** "Import save": a file from the player's disk, loaded and kept as the manual save. */
  function importer(read: (text: string) => SaveFile) {
    const picker = make('input')
    picker.type = 'file'
    picker.accept = '.json,application/json'
    picker.hidden = true
    const open = button('Import save', () => picker.click())
    const status = make('p', '', 'note')
    picker.addEventListener('change', async () => {
      const chosen = picker.files?.[0]
      picker.value = ''
      if (!chosen) return
      let file: SaveFile
      try {
        file = read(await chosen.text())
      } catch (error) {
        status.textContent = (error as Error).message + '.'
        screen.append(status)
        return
      }
      if (!(await actions.continueGame(file))) {
        status.textContent = 'That save could not be loaded.'
        screen.append(status)
        return
      }
      const kept = await actions.save()
      close()
      say(kept ? 'Save imported' : 'Save imported, but not stored')
    })
    screen.append(picker)
    return open
  }

  function pause() {
    mode = 'pause'
    screen.hidden = false
    const saved = make('p', '', 'note')
    screen.replaceChildren(
      make('h2', 'Paused'),
      make('div', '', 'choices'),
      saved,
    )
    // The sheets, for whoever would rather point than remember a key.
    const sheets = make('div', '', 'sheets')
    for (const [label, code] of [['Map', 'KeyM'], ['Journal', 'KeyL'], ['Bag', 'KeyI']] as const) {
      const sheet = button(label, () => {
        close()
        tap(code)
      })
      sheet.title = `${label} (${nameOf(code)})`
      sheets.append(sheet)
    }
    screen.children[1]!.append(
      button('Resume', close),
      sheets,
      button('Save game', async () => {
        const ok = await actions.save()
        saved.textContent = ok ? 'Game saved.' : 'Saving failed.'
        if (ok) say('Game saved')
      }),
      ...(actions.exportSave
        ? [button('Export save', () => {
            const { name, text } = actions.exportSave!()
            const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
            const link = make('a')
            link.href = url
            link.download = name
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
            saved.textContent = 'Exported ' + name
          })]
        : []),
      ...(actions.settings ? [settingsButton(pause)] : []),
      ...(actions.view
        ? [button('View', () => {
            close()
            actions.view!()
          })]
        : []),
      button('Main menu', async () => {
        await actions.toMain()
        void main()
      }),
    )
    if (actions.economy) {
      const economy = actions.economy
      const level = button(`Economy: ${economy.label()}`, () => {
        level.textContent = `Economy: ${economy.cycle()}`
      })
      level.title = 'Easy: better margins and request pay. Hard: thinner margins, less pay.'
      screen.children[1]!.append(level)
    }
    ;(screen.querySelector('button') as HTMLButtonElement).focus()
  }

  function close() {
    mode = 'closed'
    screen.hidden = true
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }

  // While a menu is open it owns the keyboard (Escape, Tab and the keys that
  // press buttons still work); nothing reaches movement, talking or the bag.
  window.addEventListener(
    'keydown',
    (e) => {
      if (mode === 'closed' || e.ctrlKey || e.metaKey || e.altKey) return
      if (/^(Escape|Tab|Enter|Space|F\d+)$/.test(e.code)) return
      // A field in the menu (the Developer tools' count) types as usual.
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        e.stopImmediatePropagation()
        return
      }
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    { capture: true },
  )

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    // Dialogue and inventory capture Escape first, so reaching here means
    // nothing else is open.
    if (screen.querySelector('.subpage')) {
      if (mode === 'main') void main()
      else pause()
    } else if (mode === 'main' && screen.querySelector('.character-editor')) void main()
    else if (mode === 'pause') close()
    else if (mode === 'closed' && options.canPause()) pause()
    else return
    e.preventDefault()
  })

  void main()
  return {
    get active() {
      return mode !== 'closed'
    },
    say,
    /** Shows the main menu (after a failed start, for instance). */
    main,
    /** Closes whichever menu is open and returns to play. */
    close,
  }
}
