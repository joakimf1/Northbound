// Who trades in Ravnhavn, what they buy and sell, and at what local value.
// ALL NUMBERS ARE PROPOSED BALANCE for playtesting, not approved values.
//
// The listings are set up so that carrying goods between people pays a
// little while stock is out of balance:
// - salt from Asmund's stall to Ottar, who salts his catch;
// - iron bars from Torstein's forge to Eirik, who needs nails;
// - pine timber planed into boards is worth more to Eirik than the timber;
// - fresh cod and barley sell best before a buyer's stock fills up;
// - Gunnar sells stormfall pine, so timber and boards can always be had.
// Each trader's demand recovers over a game day and their purse refills.
import type { TraderDefinition } from './market.ts'

export const goods = {
  cod: 'northbound:fresh-cod',
  driedFish: 'northbound:dried-fish',
  barley: 'northbound:barley',
  seed: 'northbound:barley-seed',
  stew: 'northbound:barley-stew',
  salt: 'northbound:salt',
  iron: 'northbound:iron-bar',
  timber: 'northbound:pine-timber',
  board: 'northbound:pine-board',
  line: 'northbound:fishing-line',
  arrow: 'northbound:arrow',
} as const

export const traders: readonly TraderDefinition[] = [
  {
    id: 'ravnhavn:npc/merchant',
    state: 'ravnhavn:market/asmund',
    purse: 60,
    purseRate: 40,
    listings: [
      { item: goods.cod, value: 4, target: 4, start: 1, restock: 6, buys: true, cap: 12 },
      { item: goods.barley, value: 2, target: 10, start: 4, restock: 6, buys: true, cap: 30 },
      { item: goods.driedFish, value: 3, target: 8, start: 8, restock: 4, buys: true, sells: true },
      { item: goods.salt, value: 8, target: 6, start: 6, restock: 2, sells: true },
      { item: goods.stew, value: 1.5, target: 3, start: 3, restock: 3, sells: true },
      { item: goods.seed, value: 1, target: 6, start: 6, restock: 3, sells: true },
    ],
  },
  {
    id: 'ravnhavn:npc/fisherman',
    state: 'ravnhavn:market/ottar',
    purse: 40,
    purseRate: 20,
    listings: [
      { item: goods.salt, value: 14, target: 4, start: 1, restock: 2, buys: true, cap: 8 },
      { item: goods.driedFish, value: 2, target: 10, start: 10, restock: 4, sells: true },
      { item: goods.line, value: 4, target: 2, start: 2, restock: 1, sells: true },
    ],
  },
  {
    id: 'ravnhavn:npc/smith',
    state: 'ravnhavn:market/torstein',
    purse: 50,
    purseRate: 25,
    listings: [
      { item: goods.timber, value: 3, target: 6, start: 2, restock: 3, buys: true, cap: 14 },
      { item: goods.iron, value: 6, target: 8, start: 8, restock: 2, sells: true },
    ],
  },
  {
    id: 'ravnhavn:npc/shipwright',
    state: 'ravnhavn:market/eirik',
    purse: 70,
    purseRate: 30,
    listings: [
      { item: goods.board, value: 3.2, target: 20, start: 6, restock: 8, buys: true, cap: 40 },
      { item: goods.timber, value: 3, target: 8, start: 3, restock: 4, buys: true },
      { item: goods.iron, value: 10, target: 3, start: 0, restock: 1.5, buys: true, cap: 8 },
    ],
  },
  {
    id: 'ravnhavn:npc/labourer',
    state: 'ravnhavn:market/gunnar',
    purse: 20,
    purseRate: 10,
    listings: [
      { item: goods.timber, value: 3, target: 10, start: 10, restock: 6, sells: true },
    ],
  },
  {
    id: 'ravnhavn:npc/hunter',
    state: 'ravnhavn:market/ketil',
    purse: 30,
    purseRate: 10,
    listings: [
      { item: goods.arrow, value: 1, target: 24, start: 24, restock: 12, sells: true },
    ],
  },
]

export const traderFor = (id: string) => traders.find((t) => t.id === id)
