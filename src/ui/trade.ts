// The trade panel. A trader's "trade" topic opens it: what they buy from the
// player on the left, what they sell on the right, each at the current price,
// which moves as stock changes. Escape or F closes. While it is open the
// keyboard belongs to the panel and the player stands still. DOM is built
// with textContent only.
import { roadNews } from '../npc/road-news.ts'
import { fishMarket,pitMarket } from '../economy/traders.ts'
import { buyGoods, sellGoods, tradeView, type Offer } from '../economy/trade.ts'
import type { GameState } from '../save/session.ts'
import './ledger.css'

const listed = (names: string[]) =>
  names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1)

export function tradePanel(
  game: GameState,
  clearInput: () => void,
  onInventory: () => void,
) {
  const panel = document.createElement('section')
  panel.id = 'trade-panel'
  panel.hidden = true
  panel.className = 'ledger'
  panel.tabIndex = -1
  panel.setAttribute('aria-label', 'Trade')
  document.body.append(panel)
  let trader: string | undefined
  let note = ''
  let shown: number | undefined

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
  function button(text: string, label: string, enabled: boolean, run: () => string) {
    const control = make('button', text)
    control.type = 'button'
    control.disabled = !enabled
    control.setAttribute('aria-label', label)
    control.onclick = () => {
      note = run()
      onInventory()
      render()
    }
    return control
  }

  function row(offer: Offer, side: 'sell' | 'buy', silver: number) {
    const line = make('div', '', 'trade-item')
    const name = make('span', offer.name)
    name.append(
      make('small', side === 'sell' ? `you have ${offer.count}` : `${offer.count} in stock`),
    )
    const price = offer.price
      ? make('b', String(offer.price), 'trade-price coin')
      : make('b', side === 'sell' ? 'full' : 'sold out', 'trade-price none')
    const actions = make('span', '', 'trade-actions')
    const id = trader!
    const what = offer.name.toLowerCase()
    if (side === 'sell') {
      const can = offer.price > 0 && offer.count > 0
      actions.append(
        button('Sell', `Sell 1 ${what}`, can, () => sellGoods(game, id, offer.item, 1)),
        button('All', `Sell all ${what}`, can && offer.count > 1, () =>
          sellGoods(game, id, offer.item, offer.count),
        ),
      )
    } else {
      const can = offer.price > 0 && offer.price <= silver
      actions.append(
        button('Buy', `Buy 1 ${what}`, can, () => buyGoods(game, id, offer.item, 1)),
        button('×5', `Buy 5 ${what}`, can && offer.count >= 5, () =>
          buyGoods(game, id, offer.item, 5),
        ),
      )
    }
    line.append(name, price, actions)
    return line
  }

  function render() {
    const view = trader ? tradeView(game, trader) : undefined
    if (!view) {
      panel.hidden = true
      return
    }
    const before = shown
    shown = view.silver
    panel.replaceChildren()

    const head = make('header', '', 'ledger-head')
    const who = make('div')
    who.append(make('small', view.role, 'eyebrow'), make('h2', view.name))
    if (view.attitude !== 'neutral')
      who.append(
        make(
          'p',
          view.attitude === 'friend' ? 'A friend · better prices' : 'A rival · hard prices',
          'ledger-sub ' + view.attitude,
        ),
      )
    const purses = make('dl', '', 'ledger-purses trade-purse')
    const mine = make('div')
    const carry = make('dd', String(view.silver), 'coin')
    if (before !== undefined && before !== view.silver) carry.classList.add('changed')
    mine.append(make('dt', 'You carry'), carry)
    const theirs = make('div')
    theirs.append(make('dt', 'Can pay'), make('dd', String(view.purse), 'coin'))
    purses.append(mine, theirs)
    purses.setAttribute(
      'aria-label',
      `You carry ${view.silver} silver. ${view.name} can pay ${view.purse} silver.`,
    )
    head.append(who, purses)

    const seasonLine = make('p', '', 'trade-season')
    if (view.dearer.length || view.cheaper.length) {
      const season = view.season[0]!.toUpperCase() + view.season.slice(1)
      const parts = [
        view.dearer.length ? listed(view.dearer) + ' dearer' : '',
        view.cheaper.length ? listed(view.cheaper) + ' cheaper' : '',
      ].filter(Boolean)
      seasonLine.textContent = `${season}: ${parts.join('; ')}.`
    }
    if (view.news) seasonLine.textContent = [seasonLine.textContent, view.news].filter(Boolean).join(' ')

    if(trader===fishMarket || trader===pitMarket)seasonLine.textContent=[seasonLine.textContent,roadNews(game)].filter(Boolean).join(' ')
    const columns = make('div', '', 'trade-columns')
    for (const [label, offers, side] of [
      ['Buys from you', view.sell, 'sell'],
      ['Sells to you', view.buy, 'buy'],
    ] as const) {
      if (!offers.length) continue
      const column = make('section')
      column.append(make('h3', label))
      for (const offer of offers) column.append(row(offer, side, view.silver))
      columns.append(column)
    }

    const foot = make('footer', '', 'ledger-foot')
    const status = make(
      'p',
      note ||
        'Prices follow supply and demand: they fall as stores fill and recover day by day. Friends get better terms.',
      note ? 'trade-note said' : 'trade-note',
    )
    status.setAttribute('aria-live', 'polite')
    const close = make('button', 'Leave')
    close.type = 'button'
    close.append(make('kbd', 'Esc'))
    close.onclick = () => hide()
    foot.append(status, close)
    panel.append(head, seasonLine, columns, foot)
    panel.hidden = false
  }

  function hide() {
    trader = undefined
    note = ''
    shown = undefined
    panel.hidden = true
    clearInput()
  }

  window.addEventListener(
    'keydown',
    (event) => {
      if (!trader || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.code === 'Escape' || (event.code === 'KeyF' && !event.repeat))
        hide()
      else if (!/^(Key[A-Z]|Shift|Digit)/.test(event.code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    { capture: true },
  )

  return {
    get active() {
      return trader !== undefined
    },
    open(id: string) {
      if (!tradeView(game, id)) return false
      trader = id
      note = ''
      clearInput()
      render()
      panel.focus({ preventScroll: true })
      return true
    },
    close: hide,
    /** Redraws prices, e.g. after a save loads or time passes. */
    refresh() {
      if (trader) render()
    },
  }
}
