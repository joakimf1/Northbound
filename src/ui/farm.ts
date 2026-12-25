import './farm.css'
import type { GameState } from '../save/session.ts'
import {
  charter, commission, complete, farmDay, feed, flock, forgeArrows, gestation,
  hireJoiner, joinerTerm, joinerWage, lambLimit, nursing, outbuildings, plans,
  project, ramCost, shiftsLeft, silver, stage, tendFlock, type Site,
} from '../economy/farm.ts'
import { hand, handNote, hire, jobs, setJob, works, contractDays, wage } from '../economy/farmhand.ts'
import { buy, improvements, owns } from '../economy/improvements.ts'
import { holdingCount } from '../economy/longhouse.ts'
import { settleEstate, settledId } from '../economy/estate.ts'
import { goods } from '../economy/traders.ts'

const pages = ['Buildings', 'Workers', 'Livestock', 'Settlement'] as const
export type FarmPage = typeof pages[number]
const ewes = improvements.find(i => i.id === 'flock')!

export function farmBook(game: GameState, page: FarmPage, turn: (page: FarmPage) => void,
  refresh: (message: string) => void) {
  const book = document.createElement('div')
  book.className = 'farm-book'
  function button(label: string, run: () => void) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.onclick = run
    return b
  }
  function action(label: string, run: () => string) {
    return button(label, () => {
      // Clear any days still pending after a long absence before changing jobs.
      settleEstate(game)
      if (game.deltas.get(settledId) !== farmDay(game) - 1) return refresh('Still counting past days. Try again shortly.')
      refresh(run())
    })
  }
  const nav = document.createElement('nav')
  for (const name of pages) {
    const tab = button(name, () => turn(name))
    if (name === page) tab.setAttribute('aria-current', 'page')
    nav.append(tab)
  }
  const totals = document.createElement('p')
  totals.textContent = 'Purse · ' + game.bag.inventory.count(silver) + ' silver     /     Bag & chest · ' +
    holdingCount(game, goods.board) + ' boards · ' + holdingCount(game, goods.iron) + ' iron · ' +
    holdingCount(game, goods.barley) + ' barley'
  book.append(nav, totals)

  function row(title: string, note: string, ...buttons: HTMLButtonElement[]) {
    const entry = document.createElement('section')
    const copy = document.createElement('div')
    const head = document.createElement('strong')
    head.textContent = title
    const text = document.createElement('p')
    text.textContent = note
    copy.append(head, text)
    entry.append(copy, ...buttons)
    book.append(entry)
  }

  const current = project(game)
  function building(id: Site) {
    const p = plans[id]
    if (complete(game, id)) {
      row(p.name + ' · Standing', p.effect)
      if (id === 'smithy') row('Twelve arrows', '1 board · 1 iron', action('Forge', () => forgeArrows(game)))
    } else if (current?.id === id) {
      const steps = ['Posts', 'Frame', 'Finished']
      row(p.name + ' · ' + current.done + ' of ' + p.shifts + ' shifts', p.effect)
      const line = document.createElement('ol')
      steps.forEach((text, i) => {
        const li = document.createElement('li')
        li.textContent = text
        if (stage(game, id) > i) li.className = 'built'
        line.append(li)
      })
      book.append(line)
    } else {
      const build = action(id === 'hamlet' ? 'Found settlement' : 'Build', () => commission(game, id))
      build.setAttribute('aria-label', 'Build ' + p.name)
      build.disabled = !!current || (id === 'hamlet' && charter(game).some(r => !r.met))
      row(p.name, p.effect + '  ' + [p.cost + ' silver', p.boards + ' boards',
        ...(p.iron ? [p.iron + ' iron'] : []), p.shifts + ' shifts'].join(' · '), build)
    }
  }
  if (page === 'Buildings') {
    for (const id of outbuildings) building(id)
    row('Above the sheep pasture', 'One project at a time. One shift each day, two with Inga. Payment is due up front.')
  } else if (page === 'Workers') {
    const hired = works(game, farmDay(game))
    row('Arne · Farmhand', handNote(game) || 'Work the field, fish with your boat or cut timber.',
      action((hired ? 'Extend' : 'Hire') + ' · ' + wage * contractDays + ' silver / 10 days', () => hire(game)))
    if (hired) {
      const labels = { field: 'Field', fish: 'Fish', timber: 'Timber' }
      const choices = jobs.map(job => {
        const b = action(labels[job], () => setJob(game, job))
        b.disabled = hand(game)?.job === job
        return b
      })
      row('Assignment', 'Deliveries go to your chest.', ...choices)
    }
    const left = shiftsLeft(game)
    row('Inga · Joiner', 'Two building shifts per day. Paid days run even between projects.' +
      (left ? ' Days left · ' + left : ''), ...left ? [] : [
      action('Hire · ' + joinerWage + ' silver / ' + joinerTerm + ' days', () => hireJoiner(game))])
  } else if (page === 'Livestock') {
    const { ram, grown, days } = flock(game)
    if (!owns(game, 'flock')) {
      row('Sigrid’s six ewes', ewes.effect, action('Buy · ' + ewes.silver + ' silver', () => buy(game, ewes) ?? 'Already purchased.'))
    } else {
      row((6 + grown) + ' ewes' + (ram ? ' · 1 ram' : '') + (days && days <= nursing ? ' · 1 lamb' : ''),
        (1 + Math.ceil(grown / 2)) + ' wool per shearing day. Leave one barley per winter day in the chest to protect spring fleece.')
      if (!complete(game, 'stable')) row('Breeding', 'Build a stable to house a ram and raise lambs.')
      else if (!ram) row('Breeding ram', 'One ram serves the whole flock.', action('Buy · ' + ramCost + ' silver', () => tendFlock(game)))
      else if (days > nursing) row('Ewe in lamb', 'Days until birth · ' + (days - nursing))
      else if (days) row('Nursing lamb', 'Days until weaning · ' + days)
      else if (grown === lambLimit) row('Stable full', 'All four young ewes have joined the flock.')
      else row('Pair a ewe', gestation + ' days to birth, then ' + nursing + ' to weaning. Young ewes add wool.',
        action('Breed · ' + feed + ' barley', () => tendFlock(game)))
    }
  } else {
    if (!complete(game, 'hamlet')) {
      for (const r of charter(game)) row((r.met ? '✓  ' : '○  ') + r.label, '')
    }
    building('hamlet')
  }
  return book
}
