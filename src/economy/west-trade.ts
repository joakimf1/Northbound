// Trade in Westreach (src/westreach/): a land with wool, down and walrus and
// hardly a tree. Kept apart from the traders of the fjord, whose values also
// set what a cargo or a toll is worth at home (voyage.ts, combat/outlaw.ts).
// ALL NUMBERS ARE PROPOSED BALANCE for playtesting, not approved values.
import type { TraderDefinition } from './market.ts'

export const westGoods = {
  cloth: 'northbound:homespun',
  down: 'northbound:eiderdown',
  ivory: 'northbound:walrus-ivory',
} as const
export const westHall = 'westreach:npc/thorhalla'
export const westRacks = 'westreach:npc/finn'

export const westTraders: readonly TraderDefinition[] = [
  {
    // The stores of the hall: what a treeless land wants, and what it has.
    id: westHall, name: 'Thorhalla', role: 'Fossavik · Stores of the hall', port: 'westreach',
    state: 'westreach:market/hall', purse: 160, purseRate: 20,
    listings: [
      { item: 'northbound:pine-timber', value: 7, target: 8, start: 1, restock: 1, buys: true, cap: 20 },
      { item: 'northbound:pine-board', value: 7.5, target: 18, start: 3, restock: 2, buys: true, cap: 40 },
      { item: 'northbound:barley', value: 5, target: 16, start: 3, restock: 2, buys: true, cap: 40 },
      { item: 'northbound:iron-bar', value: 14, target: 5, start: 1, restock: 0.6, buys: true, cap: 10 },
      { item: westGoods.cloth, value: 5, target: 12, start: 12, restock: 2, sells: true },
      { item: westGoods.down, value: 15, target: 6, start: 6, restock: 0.8, sells: true },
      { item: westGoods.ivory, value: 24, target: 4, start: 4, restock: 0.4, sells: true },
    ],
  },
  {
    id: westRacks, name: 'Finn', role: 'Fossavik · Drying racks', port: 'westreach',
    state: 'westreach:market/racks', purse: 40, purseRate: 8,
    listings: [
      { item: 'northbound:salt', value: 14, target: 5, start: 1, restock: 0.8, buys: true, cap: 10 },
      { item: 'northbound:fishing-line', value: 7, target: 2, start: 0, restock: 0.3, buys: true, cap: 4 },
      { item: 'northbound:dried-fish', value: 1.2, target: 24, start: 24, restock: 6, sells: true },
    ],
  },
]
