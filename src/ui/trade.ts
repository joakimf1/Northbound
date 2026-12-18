// The trade panel. A trader's "trade" topic opens it: what they buy from the
// player on the left, what they sell on the right, each at the current price,
// which moves as stock changes. Escape or F closes. While it is open the
// keyboard belongs to the panel and the player stands still. DOM is built
// with textContent only.
import { buyGoods, sellGoods, tradeView, type Offer } from '../economy/trade.ts'
import type { GameState } from '../save/session.ts'
import './trade.css'

export function tradePanel(
  game: GameState,
  clearInput: () => void,
  onInventory: () => void,
) {
  const panel = document.createElement('section')
  panel.id = 'trade-panel'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Trade')
  document.body.append(panel)
  let trader: string | undefined
  let note = ''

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
  function button(text: string, enabled: boolean, run: () => string) {
    const control = make('button', text)
    control.type = 'button'
    control.disabled = !enabled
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
    const count = make(
      'small',
      side === 'sell' ? `you have ${offer.count}` : `${offer.count} in stock`,
    )
    const price = make(
      'b',
      offer.price ? `${offer.price} silver` : side === 'sell' ? 'full' : 'none',
    )
    line.append(name, count, price)
    const id = trader!
    if (side === 'sell') {
      const can = offer.price > 0 && offer.count > 0
      line.append(
        button('Sell 1', can, () => sellGoods(game, id, offer.item, 1)),
        button('All', can && offer.count > 1, () =>
          sellGoods(game, id, offer.item, offer.count),
        ),
      )
    } else {
      const can = offer.price > 0 && offer.price <= silver
      line.append(
        button('Buy 1', can, () => buyGoods(game, id, offer.item, 1)),
        button('5', can && offer.count >= 5, () =>
          buyGoods(game, id, offer.item, 5),
        ),
      )
    }
    return line
  }

  function render() {
    const view = trader ? tradeView(game, trader) : undefined
    if (!view) {
      panel.hidden = true
      return
    }
    panel.replaceChildren()
    const title = make('h2', view.name + ' ')
    title.append(make('small', view.role))
    const purse = make(
      'p',
      `You carry ${view.silver} silver · ${view.name} can pay ${view.purse} silver`,
      'trade-purse',
    )
    if (view.attitude !== 'neutral')
      purse.append(
        make(
          'span',
          view.attitude === 'friend'
            ? ` · A friend: better prices`
            : ` · A rival: hard prices`,
          'trade-' + view.attitude,
        ),
      )
    const seasonLine = make('p', '', 'trade-season')
    if (view.dearer.length || view.cheaper.length) {
      const season = view.season[0]!.toUpperCase() + view.season.slice(1)
      const parts = [
        view.dearer.length ? view.dearer.join(', ') + ' dearer' : '',
        view.cheaper.length ? view.cheaper.join(', ') + ' cheaper' : '',
      ].filter(Boolean)
      seasonLine.textContent = `${season}: ${parts.join('; ')}.`
    }
    const columns = make('div', '', 'trade-columns')
    for (const [label, offers, side] of [
      [`${view.name} buys`, view.sell, 'sell'],
      [`${view.name} sells`, view.buy, 'buy'],
    ] as const) {
      if (!offers.length) continue
      const column = make('section')
      column.append(make('h3', label))
      for (const offer of offers) column.append(row(offer, side, view.silver))
      columns.append(column)
    }
    const status = make('p', note, 'trade-note')
    status.setAttribute('aria-live', 'polite')
    const help = make(
      'p',
      'Prices follow supply and demand: they fall as a trader’s stores fill and recover over the day. Friends trade on better terms.',
      'trade-help',
    )
    const close = make('button', 'Close (Esc)')
    close.type = 'button'
    close.onclick = () => hide()
    panel.append(title, purse, seasonLine, columns, status, help, close)
    panel.hidden = false
  }

  function hide() {
    trader = undefined
    note = ''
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
      panel.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
      return true
    },
    close: hide,
    /** Redraws prices, e.g. after a save loads or time passes. */
    refresh() {
      if (trader) render()
    },
  }
}
