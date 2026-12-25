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
// Across the fjord, East Landing pays more for fish and grain and sells salt
// and iron cheaper, which pays for the crossing.
import type { TraderDefinition } from './market.ts'
import { westGoods, westTraders } from './west-trade.ts'

export const eastLandingHarbour = 'eastlanding:trader/harbour'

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
  wool: 'northbound:wool',
  ...westGoods,
} as const

export const fishMarket = 'vikstrand:trader/quay'
/** The market-day traders, by their ids among the people (fair-folk.ts). */
export const fairTraders = {
  gyda: 'hrafnfjord:npc/gyda',
  thorgils: 'hrafnfjord:npc/thorgils',
  kolbein: 'hrafnfjord:npc/kolbein',
  hroald: 'hrafnfjord:npc/hroald',
} as const
export const pitMarket = 'ironwood:trader/foundry'
export const wagons = [
  { id:'salt', name:'Salt road', item:goods.salt, value:7, from:'ravnhavn:npc/merchant', to:fishMarket },
  { id:'fish', name:'High road', item:goods.driedFish, value:3, from:fishMarket, to:pitMarket },
  { id:'iron', name:'Iron road', item:goods.iron, value:7, from:pitMarket, to:'ravnhavn:npc/shipwright' },
] as const
export const cartId = (id:string) => 'hrafnfjord:caravan/'+id

export const traders: readonly TraderDefinition[] = [
  {
    id:fishMarket, name:'Torleif', role:'Vikstrand · Salt house', port:'vikstrand',
    state:'vikstrand:market/quay', purse:75, purseRate:38,
    listings:[
      {item:goods.driedFish,value:2,target:14,start:16,restock:7,sells:true},
      {item:goods.iron,value:10,target:5,start:2,restock:2,buys:true},
      {item:goods.salt,value:11,target:8,start:4,restock:2,buys:true,sells:true},
      {item:goods.cod,value:3,target:6,start:4,restock:3,buys:true},
    ],
  },
  {
    id:pitMarket, name:'Runa', role:'Ironwood · Pit stores', port:'ironwood',
    state:'ironwood:market/pit', purse:82, purseRate:44,
    listings:[
      {item:goods.driedFish,value:6,target:9,start:6,restock:2,buys:true,sells:true},
      {item:goods.iron,value:5,target:10,start:11,restock:5,sells:true},
      {item:goods.timber,value:2,target:10,start:8,restock:4,sells:true},
      {item:goods.board,value:3,target:6,start:2,restock:2,buys:true},
    ],
  },
  ...wagons.map((w):TraderDefinition=>({
    id:cartId(w.id),name:w.name,role:'Caravan · goods in transit',port:'road',
    state:'hrafnfjord:load/'+w.id,purse:12,purseRate:0,
    listings:[{item:w.item,value:w.value,target:3,start:0,restock:0,sells:true}],
  })),
  {
    id: 'ravnhavn:npc/merchant',
    port: 'ravnhavn',
    state: 'ravnhavn:market/asmund',
    purse: 60,
    purseRate: 40,
    listings: [
      { item: 'northbound:game-meat', value: 3, target: 6, start: 1, restock: 4, buys: true },
      { item: 'northbound:smoked-game', value: 7, target: 7, start: 1, restock: 5, buys: true },
      { item: 'northbound:venison', value: 4, target: 5, start: 1, restock: 4, buys: true },
      { item: 'northbound:boar-meat', value: 5, target: 4, start: 1, restock: 3, buys: true },
      { item: goods.cod, value: 4, target: 4, start: 1, restock: 6, buys: true, cap: 12 },
      { item: goods.barley, value: 2, target: 10, start: 4, restock: 6, buys: true, cap: 30 },
      { item: goods.driedFish, value: 3, target: 8, start: 8, restock: 4, buys: true, sells: true },
      { item: goods.salt, value: 8, target: 6, start: 6, restock: 2, sells: true },
      { item: goods.stew, value: 1.5, target: 3, start: 3, restock: 3, sells: true },
      { item: goods.seed, value: 1, target: 6, start: 6, restock: 3, sells: true },
      { item: goods.wool, value: 3, target: 8, start: 2, restock: 4, buys: true, cap: 20 },
      { item: 'northbound:battered-shield', value: 3, target: 1, start: 1, restock: 0.5, sells: true },
      // From Westreach (west-trade.ts), a voyage away.
      { item: goods.cloth, value: 9, target: 8, start: 2, restock: 1, buys: true, cap: 20 },
      { item: goods.down, value: 27, target: 4, start: 0, restock: 0.5, buys: true, cap: 10 },
    ],
  },
  {
    id: 'ravnhavn:npc/fisherman',
    port: 'ravnhavn',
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
    port: 'ravnhavn',
    state: 'ravnhavn:market/torstein',
    purse: 50,
    purseRate: 25,
    listings: [
      { item: goods.timber, value: 3, target: 6, start: 2, restock: 3, buys: true, cap: 14 },
      { item:'northbound:bearded-axe', value:12, target:2, start:2, restock:1, sells:true },
      { item:'northbound:dane-axe', value:24, target:2, start:2, restock:1, sells:true },
      { item:'northbound:hunting-spear', value:14, target:2, start:2, restock:1, sells:true },
      { item:'northbound:javelin', value:5, target:3, start:3, restock:2, sells:true },
      { item: goods.iron, value: 6, target: 8, start: 8, restock: 2, sells: true },
      { item: 'northbound:nasal-helmet', value: 18, target: 2, start: 2, restock: 1, sells: true },
      { item: 'northbound:spectacle-helmet', value: 30, target: 1, start: 1, restock: 0.5, sells: true },
      { item: 'northbound:iron-bound-shield', value: 16, target: 2, start: 2, restock: 1, sells: true },
      { item: 'northbound:splinted-bracers', value: 11, target: 2, start: 2, restock: 1, sells: true },
      { item: 'northbound:splinted-greaves', value: 14, target: 2, start: 2, restock: 1, sells: true },
    ],
  },
  {
    id: 'ravnhavn:npc/shipwright',
    port: 'ravnhavn',
    state: 'ravnhavn:market/eirik',
    purse: 70,
    purseRate: 30,
    listings: [
      { item: goods.board, value: 3.2, target: 20, start: 6, restock: 8, buys: true, cap: 40 },
      { item: goods.timber, value: 3, target: 8, start: 3, restock: 4, buys: true },
      { item: goods.iron, value: 10, target: 3, start: 0, restock: 1.5, buys: true, cap: 8 },
      { item: 'northbound:ship-shield', value: 8, target: 3, start: 3, restock: 1, sells: true },
    ],
  },
  {
    id: 'ravnhavn:npc/labourer',
    port: 'ravnhavn',
    state: 'ravnhavn:market/gunnar',
    purse: 20,
    purseRate: 10,
    listings: [
      { item: goods.timber, value: 3, target: 10, start: 10, restock: 6, sells: true },
    ],
  },
  {
    id: 'ravnhavn:npc/hunter',
    port: 'ravnhavn',
    state: 'ravnhavn:market/ketil',
    purse: 30,
    purseRate: 10,
    listings: [
      { item: 'northbound:tanned-leather', value: 9, target: 4, start: 1, restock: 3, buys: true },
      { item: 'northbound:stag-antlers', value: 4, target: 2, start: 0, restock: 1, buys: true },
      { item: 'northbound:game-hide', value: 5, target: 3, start: 0, restock: 2, buys: true },
      { item: goods.arrow, value: 1, target: 24, start: 24, restock: 12, sells: true },
      { item: 'northbound:leather-cap', value: 5, target: 2, start: 2, restock: 1, sells: true },
      { item: 'northbound:leather-bracers', value: 4, target: 2, start: 2, restock: 1, sells: true },
      { item: 'northbound:hide-targe', value: 6, target: 2, start: 2, restock: 1, sells: true },
    ],
  },
  // The strangers of the three market days a season (src/npc/fair-time.ts).
  // They do not undercut each other (one harbour, tests/economy.test.ts), but come from
  // where prices differ from Ravnhavn's, so carrying between them and the
  // village pays for as long as a small stock and purse last.
  {
    id: fairTraders.gyda, name: 'Gyda', role: 'Hill farms · Food and wool', port: 'fair',
    state: 'ravnhavn:fair/gyda', purse: 45, purseRate: 8,
    listings: [
      { item: goods.wool, value: 2, target: 10, start: 10, restock: 2, sells: true },
      { item: goods.stew, value: 1.2, target: 6, start: 6, restock: 2, sells: true },
      { item: goods.seed, value: 0.8, target: 10, start: 10, restock: 2, sells: true },
      { item: goods.salt, value: 9, target: 4, start: 0, restock: 1, buys: true, cap: 6 },
      { item: goods.driedFish, value: 4.5, target: 6, start: 1, restock: 2, buys: true, cap: 12 },
    ],
  },
  {
    id: fairTraders.thorgils, name: 'Thorgils', role: 'Vikstrand · Salt and fish', port: 'fair',
    state: 'ravnhavn:fair/thorgils', purse: 80, purseRate: 12,
    listings: [
      { item: goods.salt, value: 6.5, target: 10, start: 10, restock: 2, sells: true },
      { item: goods.line, value: 3, target: 3, start: 3, restock: 1, sells: true },
      { item: goods.barley, value: 3, target: 10, start: 2, restock: 2, buys: true, cap: 24 },
      { item: goods.board, value: 4.2, target: 10, start: 2, restock: 2, buys: true, cap: 24 },
      { item: 'northbound:smoked-game', value: 9, target: 5, start: 0, restock: 1, buys: true, cap: 10 },
    ],
  },
  {
    id: fairTraders.kolbein, name: 'Kolbein', role: 'High pass · Furs and skins', port: 'fair',
    state: 'ravnhavn:fair/kolbein', purse: 90, purseRate: 12,
    listings: [
      { item: 'northbound:game-hide', value: 7, target: 5, start: 1, restock: 1, buys: true, cap: 10 },
      { item: 'northbound:tanned-leather', value: 12, target: 5, start: 1, restock: 1, buys: true, cap: 10 },
      { item: 'northbound:stag-antlers', value: 6, target: 3, start: 0, restock: 1, buys: true, cap: 6 },
      { item: goods.arrow, value: 0.8, target: 24, start: 24, restock: 6, sells: true },
      { item: 'northbound:fur-hat', value: 6, target: 3, start: 3, restock: 1, sells: true },
    ],
  },
  {
    id: fairTraders.hroald, name: 'Hroald', role: 'Ironwood · Iron', port: 'fair',
    state: 'ravnhavn:fair/hroald', purse: 60, purseRate: 10,
    listings: [
      { item: goods.iron, value: 4.8, target: 10, start: 10, restock: 2, sells: true },
      { item: 'northbound:bearded-axe', value: 11, target: 2, start: 2, restock: 1, sells: true },
      { item: 'northbound:hunting-spear', value: 13, target: 2, start: 2, restock: 1, sells: true },
      { item: 'northbound:mail-coif', value: 34, target: 1, start: 1, restock: 0.5, sells: true },
      { item: 'northbound:crested-helmet', value: 52, target: 1, start: 1, restock: 0.5, sells: true },
      { item: 'northbound:gilded-shield', value: 44, target: 1, start: 1, restock: 0.5, sells: true },
      { item: 'northbound:venison', value: 5, target: 6, start: 1, restock: 2, buys: true, cap: 12 },
      { item: 'northbound:boar-meat', value: 6, target: 5, start: 1, restock: 2, buys: true, cap: 10 },
    ],
  },
  {
    // The harbour at East Landing: inland buyers pay well for fish and grain,
    // and Saltvik salt and Ironwood iron land here cheaper than in Ravnhavn.
    // Traded with K at the pier (fjord-crossing.ts) until a trader model exists.
    id: eastLandingHarbour,
    name: 'East Landing harbour',
    role: 'Trading post',
    port: 'east-landing',
    state: 'eastlanding:market/harbour',
    purse: 80,
    purseRate: 40,
    listings: [
      { item: goods.cod, value: 6, target: 6, start: 1, restock: 5, buys: true, cap: 14 },
      { item: goods.barley, value: 3.5, target: 10, start: 2, restock: 5, buys: true },
      { item: goods.driedFish, value: 4, target: 8, start: 2, restock: 3, buys: true },
      { item: goods.salt, value: 6, target: 10, start: 10, restock: 3, sells: true },
      { item: goods.iron, value: 5, target: 10, start: 10, restock: 3, sells: true },
      { item: goods.wool, value: 5, target: 10, start: 2, restock: 4, buys: true },
      { item: goods.down, value: 32, target: 5, start: 0, restock: 0.5, buys: true, cap: 10 },
      { item: goods.ivory, value: 46, target: 5, start: 0, restock: 0.5, buys: true, cap: 10 },
    ],
  },
]

export const traderFor = (id: string) => traders.find((t) => t.id === id) ?? westTraders.find((t) => t.id === id)
