// Economy balance check. Run: node --experimental-strip-types tools/economy-sim.ts
// Prints a Markdown report (docs/ECONOMY_BALANCE.md is a saved copy):
// 1. buy-here-sell-there loops at normal stock, by terms (rival, neutral,
//    friend, friend with master trade), which should show little or no profit;
// 2. silver per real hour for steady activities, with each buyer's stock and
//    purse recovering as in the game;
// 3. expected request income per game day.
// Uses the same pure modules as the game; nothing here changes balance.
import {
  ask,
  bid,
  buyFrom,
  freshState,
  sellTo,
  settle,
  termsFor,
  type MarketState,
  type Terms,
  type TraderDefinition,
} from '../src/economy/market.ts'
import { requesters } from '../src/economy/requests.ts'
import { inSeason } from '../src/economy/seasons.ts'
import { goods, traders } from '../src/economy/traders.ts'
import { SECONDS_PER_DAY, SEASONS, type Season } from '../src/simulation/calendar.ts'

const realMinutesPerDay = 48
const gamePerRealMinute = SECONDS_PER_DAY / realMinutesPerDay
const short = (id: string) => id.split(/[:/]/).pop()!

const termSets: [string, Terms][] = [
  ['rival', termsFor(-100)],
  ['neutral', termsFor(0)],
  ['friend', termsFor(100)],
  ['friend + master trade', { pays: termsFor(100).pays + 0.05, asks: termsFor(100).asks - 0.05 }],
]

// 1. Loops at normal stock.
function loops() {
  const rows: string[] = []
  for (const season of SEASONS)
    for (const [label, terms] of termSets)
      for (const seller of traders.map((t) => inSeason(t, season)))
        for (const sold of seller.listings.filter((l) => l.sells))
          for (const buyer of traders.map((t) => inSeason(t, season))) {
            const bought = buyer.listings.find((l) => l.item === sold.item && l.buys)
            if (!bought) continue
            const cost = ask(sold, sold.target, terms)
            const pay = bid(bought, bought.target, terms)
            const crossing = seller.port === buyer.port ? '' : [seller.port, buyer.port].includes('fair') ? ' (market day)' : ' (crossing)'
            if (pay > cost)
              rows.push(`| ${season} | ${label} | ${short(sold.item)} | ${short(seller.id)} → ${short(buyer.id)}${crossing} | ${cost} | ${pay} | ${pay - cost} |`)
          }
  return rows
}

// 2. Steady activities over three real hours.
type Activity = {
  name: string
  /** Units produced per real minute (0 for pure trade routes). */
  rate: number
  item: string
  /** Where to sell; a route also buys from `source`. */
  buyer: string
  source?: string
}
const activities: Activity[] = [
  { name: 'Fishing cod (one catch per ~14 s), sold to Asmund', rate: 60 / 14, item: goods.cod, buyer: 'ravnhavn:npc/merchant' },
  { name: 'Barley plot (3 per 6 game hours), sold to Asmund', rate: 3 / 7.5, item: goods.barley, buyer: 'ravnhavn:npc/merchant' },
  { name: 'Salt route Asmund → Ottar', rate: 0, item: goods.salt, buyer: 'ravnhavn:npc/fisherman', source: 'ravnhavn:npc/merchant' },
  { name: 'Iron route Torstein → Eirik', rate: 0, item: goods.iron, buyer: 'ravnhavn:npc/shipwright', source: 'ravnhavn:npc/smith' },
  { name: 'Fishing cod, sold at East Landing (sailing over each trip)', rate: 60 / 14, item: goods.cod, buyer: 'eastlanding:trader/harbour' },
  { name: 'Salt route East Landing → Ottar', rate: 0, item: goods.salt, buyer: 'ravnhavn:npc/fisherman', source: 'eastlanding:trader/harbour' },
  { name: 'Boards: Gunnar’s timber planed for Eirik', rate: 0, item: goods.board, buyer: 'ravnhavn:npc/shipwright', source: 'ravnhavn:npc/labourer' },
  // Ottar keeps one fish in six for his racks (src/economy/curing.ts).
  { name: 'Fishing cod dried on Ottar’s racks, sold to Asmund', rate: (60 / 14) * (5 / 6), item: goods.driedFish, buyer: 'ravnhavn:npc/merchant' },
  { name: 'Fishing cod dried on Ottar’s racks, sold at East Landing', rate: (60 / 14) * (5 / 6), item: goods.driedFish, buyer: 'eastlanding:trader/harbour' },
]

function perHour(activity: Activity, terms: Terms, season: Season) {
  const byId = new Map(traders.map((t) => [t.id, inSeason(t, season)]))
  const buyer = byId.get(activity.buyer)!
  const source = activity.source ? byId.get(activity.source)! : undefined
  let buyerState: MarketState = freshState(buyer, 0)
  let sourceState: MarketState | undefined = source && freshState(source, 0)
  let carried = 0
  let silver = 0
  const minutes = 180
  for (let m = 1; m <= minutes; m++) {
    const now = m * gamePerRealMinute
    buyerState = settle(buyer, buyerState, now)
    if (source && sourceState) sourceState = settle(source, sourceState, now)
    carried += activity.rate
    if (m % 10) continue
    // A trip every ten real minutes.
    if (source && sourceState) {
      const sourceItem = activity.item === goods.board ? goods.timber : activity.item
      const per = activity.item === goods.board ? 2 : 1
      // Buy one at a time while the next unit still sells at a profit.
      for (;;) {
        const l = source.listings.find((x) => x.item === sourceItem)!
        const cost = ask(l, sourceState.stock[sourceItem] ?? 0, terms)
        const out = buyer.listings.find((x) => x.item === activity.item)!
        const stock = (buyerState.stock[activity.item] ?? 0) + carried
        let pay = 0
        for (let k = 0; k < per; k++) pay += bid(out, stock + k, terms)
        if (!cost || pay <= cost) break
        const bought = buyFrom(source, sourceState, sourceItem, 1, Infinity, terms)
        if (!bought.bought) break
        sourceState = bought.state
        silver -= bought.cost
        carried += per
      }
    }
    const whole = Math.floor(carried)
    if (!whole) continue
    const sale = sellTo(buyer, buyerState, activity.item, whole, terms)
    buyerState = sale.state
    silver += sale.paid
    carried -= sale.sold
    // What the buyer will not take is left over (thrown back, stored, eaten).
    if (activity.rate) carried = Math.min(carried, 1)
  }
  return Math.round(silver / (minutes / 60))
}

function requestIncome() {
  return requesters.map((r) => {
    const mean = r.needs.reduce((sum, n) => sum + ((n.count[0] + n.count[1]) / 2) * n.pay, 0) / r.needs.length
    return `| ${short(r.id)} | ${Math.round(r.chance * 100)} % | ${Math.round(mean)} | ${Math.round(r.chance * mean)} |`
  })
}

const out: string[] = []
out.push('# Economy balance report', '')
out.push('Generated by `node --experimental-strip-types tools/economy-sim.ts`. All values are PROPOSED balance from src/economy; one game day is 48 real minutes.', '')
out.push('## Loops at normal stock', '')
out.push('Buying from one trader and selling to another when both sit at their normal stock. Within a harbour a profit here comes without any shortage, so it should be small and only with friendship and skill. Routes marked (crossing) cross the fjord: they pay 1 silver fare each way, or the time to sail, and are meant to pay.', '')
const found = loops()
if (found.length) out.push('| Season | Terms | Good | Route | Buy | Sell | Profit |', '|---|---|---|---|---|---|---|', ...found)
else out.push('None at any terms.')
out.push('', '## Silver per real hour', '')
out.push('Three real hours, a trip every ten minutes, buyers recovering as in the game. Routes stop buying once the next unit would not sell at a profit.', '')
out.push('| Activity | Season | ' + termSets.map(([l]) => l).join(' | ') + ' |', '|---|---|' + termSets.map(() => '---|').join(''))
for (const a of activities)
  for (const season of ['spring', 'autumn'] as const)
    out.push(`| ${a.name} | ${season} | ` + termSets.map(([, t]) => perHour(a, t, season)).join(' | ') + ' |')
out.push('', '## Requests per game day', '')
out.push('| Resident | Chance | Mean pay | Expected silver per day |', '|---|---|---|---|', ...requestIncome())
console.log(out.join('\n'))

// Exit non-zero if a neutral loop pays: that would be a balance bug.
if (found.some((row) => !row.includes('(crossing)') && (row.includes('| neutral |') || row.includes('| rival |'))))
  process.exitCode = 1
