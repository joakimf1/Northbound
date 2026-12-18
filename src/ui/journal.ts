// The journal (L): today's date, silver, every job on hand, ideas for what to
// do next and how the people of Ravnhavn regard the player. Escape or L
// closes. DOM is built with textContent only.
import { journal } from '../npc/journal.ts'
import type { GameState } from '../save/session.ts'
import './journal.css'

export function journalPanel(
  game: GameState,
  canOpen: () => boolean,
  clearInput: () => void,
) {
  const panel = document.createElement('section')
  panel.id = 'journal'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Journal')
  document.body.append(panel)

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
    const node = document.createElement(tag)
    if (text) node.textContent = text
    if (className) node.className = className
    return node
  }
  const list = (items: string[], empty: string) => {
    if (!items.length) return make('p', empty, 'journal-empty')
    const ul = make('ul')
    for (const item of items) ul.append(make('li', item))
    return ul
  }

  function render() {
    const view = journal(game)
    panel.replaceChildren()
    const title = make('h2', 'Journal')
    const facts = make('p', `${view.date} · ${view.silver} silver`, 'journal-facts')
    const people = make('div', '', 'journal-people')
    for (const p of view.people) {
      const row = make('div', '', 'journal-person ' + p.attitude)
      const meter = make('span', '', 'journal-meter')
      const fill = make('i')
      fill.style.width = `${Math.abs(p.friendship) / 2}%`
      fill.style.left = p.friendship < 0 ? `${50 - Math.abs(p.friendship) / 2}%` : '50%'
      meter.append(fill)
      row.append(make('b', p.name), make('small', p.role), meter, make('span', p.attitude === 'neutral' ? '' : p.attitude, 'journal-attitude'))
      people.append(row)
    }
    const skills = make('div', '', 'journal-skills')
    for (const k of view.skills) {
      const meter = make('span', '', 'journal-meter skill')
      const fill = make('i')
      fill.style.left = '0'
      fill.style.width = `${Math.round(k.rank * 100)}%`
      meter.append(fill)
      skills.append(make('b', k.name), make('small', k.title), meter)
    }
    const close = make('button', 'Close (L)')
    close.type = 'button'
    close.onclick = hide
    panel.append(
      title,
      facts,
      make('h3', 'On hand'),
      list(view.jobs, 'Nothing promised to anyone.'),
      make('h3', 'Ideas'),
      list(view.ideas, ''),
      make('h3', 'Skills'),
      skills,
      make('h3', 'People'),
      view.people.length ? people : make('p', 'You have not spoken with anyone yet.', 'journal-empty'),
      close,
    )
  }

  function show() {
    panel.hidden = false
    clearInput()
    render()
    panel.querySelector('button')?.focus()
  }
  function hide() {
    panel.hidden = true
    clearInput()
  }

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
      if (event.code === 'KeyL' && !event.repeat && panel.hidden && canOpen()) show()
      else if (!panel.hidden && (event.code === 'KeyL' || event.code === 'Escape')) hide()
      else if (panel.hidden || !/^(Key[A-Z]|Shift|Digit)/.test(event.code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    { capture: true },
  )

  return {
    get active() {
      return !panel.hidden
    },
    close: hide,
  }
}
