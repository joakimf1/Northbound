// The journal (L): today's date, silver, every job on hand, ideas for what to
// do next and how the people of Ravnhavn regard the player. Escape or L
// closes. DOM is built with textContent only.
import { roadNotes } from '../economy/caravans.ts'
import { journal } from '../npc/journal.ts'
import type { GameState } from '../save/session.ts'
import { stayOf } from '../westreach/passage.ts'
import './ledger.css'

export function journalPanel(
  game: GameState,
  canOpen: () => boolean,
  clearInput: () => void,
) {
  const panel = document.createElement('section')
  panel.id = 'journal'
  panel.hidden = true
  panel.className = 'ledger'
  panel.tabIndex = -1
  panel.setAttribute('aria-label', 'Journal')
  document.body.append(panel)
  const shortcut = document.querySelector<HTMLButtonElement>('#journal-shortcut')

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
    const node = document.createElement(tag)
    if (text) node.textContent = text
    if (className) node.className = className
    return node
  }
  const list = (items: string[], empty: string, className: string) => {
    if (!items.length) return make('p', empty, 'journal-empty')
    const ul = make('ul', '', className)
    for (const item of items) ul.append(make('li', item))
    return ul
  }
  const meter = (from: number, width: number, bipolar = false) => {
    const bar = make('span', '', bipolar ? 'journal-meter bipolar' : 'journal-meter')
    const fill = make('i')
    fill.style.left = `${from}%`
    fill.style.width = `${width}%`
    bar.append(fill)
    return bar
  }
  const section = (title: string, ...body: HTMLElement[]) => {
    const part = make('section')
    part.append(make('h3', title), ...body)
    return part
  }

  function render() {
    const view = journal(game)
    panel.replaceChildren()

    const head = make('header', '', 'ledger-head')
    const when = make('div')
    when.append(
      make('small', ['Journal', view.time].filter(Boolean).join(' · '), 'eyebrow'),
      make('h2', view.day),
      make('p', view.year, 'ledger-sub journal-facts'),
      make('p', view.rank, 'ledger-sub journal-rank'),
      make('p', view.weather, 'ledger-sub journal-weather'),
    )
    const purses = make('dl', '', 'ledger-purses')
    const purse = make('div')
    purse.append(make('dt', 'Silver'), make('dd', String(view.silver), 'coin'))
    purses.append(purse)
    head.append(when, purses)

    const skills = make('div', '', 'journal-skills')
    for (const k of view.skills) {
      const row = make('div', '', 'journal-row')
      row.append(make('b', k.name), meter(0, Math.round(k.rank * 100)), make('small', k.title))
      skills.append(row)
    }
    const people = make('div', '', 'journal-people')
    for (const p of view.people) {
      const row = make('div', '', 'journal-row journal-person ' + (p.met ? p.attitude : 'heard'))
      const name = make('b', p.name)
      name.append(make('small', p.role))
      const half = Math.abs(p.friendship) / 2
      row.append(
        name,
        meter(p.friendship < 0 ? 50 - half : 50, half, true),
        make('small', !p.met ? 'not met yet' : p.attitude === 'neutral' ? '' : p.attitude),
        make('small', p.where, 'journal-where'),
      )
      people.append(row)
    }

    const columns = make('div', '', 'journal-columns')
    const left = make('div')
    if (view.now) {
      const now = section('Now', make('p', view.now.heading, 'journal-now-step'), make('p', view.now.text, 'journal-now'))
      now.className = 'journal-now-section'
      left.append(now)
    }
    left.append(
      section('On hand', list(view.jobs, 'Nothing promised to anyone.', 'journal-jobs')),
      // No word of the roads crosses the sea.
      ...(stayOf(game) ? [] : [section('Roads', list(roadNotes(game), '', 'journal-roads'))]),
      section('Ideas', list(view.ideas, 'No ideas just now.', 'journal-ideas')),
    )
    const right = make('div')
    right.append(
      section('Skills', skills),
      ...(view.estate.length ? [section('Estate', list(view.estate, '', 'journal-estate'))] : []),
      ...(view.kit.length ? [section('Improvements', list(view.kit, '', 'journal-kit'))] : []),
    )
    const residents = make('div')
    residents.append(
      section(
        'People',
        view.people.length
          ? people
          : make('p', 'You have not met anyone yet. Ask anyone “Who else should I know here?”', 'journal-empty'),
      ),
    )
    const navigation = make('nav', '', 'book-pages')
    navigation.setAttribute('aria-label', 'Journal pages')
    const pages = [left, residents, right]
    const labels = ['Tasks', 'People', 'Skills & estate']
    pages.forEach((page, index) => {
      const button = make('button', labels[index])
      button.type = 'button'
      page.hidden = index !== 0
      button.setAttribute('aria-pressed', String(!page.hidden))
      button.onclick = () => {
        pages.forEach((other, i) => {
          other.hidden = i !== index
          navigation.children[i]!.setAttribute('aria-pressed', String(!other.hidden))
        })
        columns.scrollTop = 0
      }
      navigation.append(button)
      columns.append(page)
    })

    const foot = make('footer', '', 'ledger-foot')
    const close = make('button', 'Close')
    close.type = 'button'
    close.append(make('kbd', 'L'))
    close.onclick = hide
    foot.append(make('p', 'Jobs, people and skills change as you live in Ravnhavn.'), close)
    panel.append(head, navigation, columns, foot)
  }

  function show() {
    panel.hidden = false
    shortcut?.setAttribute('aria-expanded', 'true')
    clearInput()
    render()
    panel.focus({ preventScroll: true })
  }
  function hide() {
    const restoreFocus = panel.contains(document.activeElement)
    panel.hidden = true
    shortcut?.setAttribute('aria-expanded', 'false')
    clearInput()
    if (restoreFocus && shortcut?.getClientRects().length) shortcut.focus({ preventScroll: true })
  }
  if (shortcut) {
    shortcut.hidden = false
    shortcut.addEventListener('click', () => {
      if (!panel.hidden) hide()
      else if (canOpen()) show()
    })
  }

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
      if (event.repeat && (event.code === 'KeyL' || event.code === 'Escape')) return
      if (event.code === 'KeyL' && panel.hidden && canOpen()) show()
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
