// The village at work. Traders' stores do not just drift back to normal: each
// day, what the village can do in that day's weather sets where each store is
// heading. After a gale no boat has been out, so Asmund and the East Landing
// harbour have no cod and pay more for it. A wet week leaves Ottar's racks
// full of damp fish. Gunnar fells little timber in a storm. Eirik builds in dry
// weather and wants boards for it. Prices still measure against the normal
// level (Listing.target), so a short store means a better price for the
// player who fills it.
//
// `supplyLevel` is a factor on a listing's target for one game day, used by
// market.ts `settle`. `marketNews` is the line a trader says about it, and
// `shortageOn` makes a resident certainly ask for the good that day
// (src/economy/requests.ts). Everything is a pure function of the day, from
// src/simulation/weather.ts. All factors are PROPOSED balance.
import { patternOn, type Pattern } from '../simulation/weather.ts'
import { eastLandingHarbour, goods } from './traders.ts'

const asmund = 'ravnhavn:npc/merchant'
const ottar = 'ravnhavn:npc/fisherman'
const gunnar = 'ravnhavn:npc/labourer'
const eirik = 'ravnhavn:npc/shipwright'
const torstein = 'ravnhavn:npc/smith'

type Factors = Record<Pattern, number>
/** Fish landed: the boats stay in during a gale. */
export const catchOf: Factors = { fair: 1.3, mist: 1, changeable: 1, wet: 0.75, storm: 0.25 }
/** Fish dried on the racks. */
export const dryingOf: Factors = { fair: 1.15, mist: 1, changeable: 1, wet: 0.8, storm: 0.7 }
/** Timber felled and carried down. */
export const fellingOf: Factors = { fair: 1.1, mist: 1, changeable: 1, wet: 0.8, storm: 0.5 }
/** Boatbuilding uses boards and timber in dry weather; stock piles up in wet. */
export const buildingOf: Factors = { fair: 0.8, mist: 0.9, changeable: 0.95, wet: 1.1, storm: 1.25 }

/** Which village activity moves each trader's store of each good. */
const drivers: Record<string, Partial<Record<string, Factors>>> = {
  [asmund]: { [goods.cod]: catchOf, [goods.driedFish]: dryingOf },
  [eastLandingHarbour]: { [goods.cod]: catchOf, [goods.driedFish]: dryingOf },
  [ottar]: { [goods.driedFish]: dryingOf },
  [gunnar]: { [goods.timber]: fellingOf },
  [eirik]: { [goods.board]: buildingOf, [goods.timber]: buildingOf },
  [torstein]: { [goods.timber]: fellingOf },
}

/** Factor on a trader's normal stock of `item` on game day `day`. */
export function supplyLevel(trader: string, item: string, day: number) {
  const factors = drivers[trader]?.[item]
  return factors ? factors[patternOn(day)] : 1
}

/** A sentence about today's trade, when the weather has moved it. */
export function marketNews(trader: string, day: number): string | undefined {
  const today = patternOn(day)
  const yesterday = patternOn(day - 1)
  switch (trader) {
    case asmund:
    case eastLandingHarbour:
      if (today === 'storm') return 'No boat goes out in a gale: fresh cod is short and dear.'
      if (yesterday === 'storm') return 'The boats lost a day to the gale. Cod is still short.'
      if (today === 'fair') return 'The boats came in heavy today. Cod is plentiful.'
      return
    case ottar:
      if (today === 'wet' || today === 'storm') return 'Wet weather: the racks dry nothing, so dried fish is short.'
      return
    case gunnar:
      if (today === 'storm') return 'Nobody fells in a gale. Timber is short.'
      return
    case eirik:
      if (today === 'fair') return 'Good building weather. I will take every board you bring.'
      if (today === 'storm' || today === 'wet') return 'Too wet to build. Boards are piling up.'
      return
    case torstein:
      if (today === 'storm') return 'Gunnar brought no timber in the gale. My forge is hungry.'
      return
  }
}

/** A good the resident is certainly short of on `day`, from the weather. */
export function shortageOn(resident: string, day: number): string | undefined {
  const today = patternOn(day)
  const yesterday = patternOn(day - 1)
  if (resident === asmund && (today === 'storm' || yesterday === 'storm')) return goods.cod
  if (resident === torstein && today === 'storm') return goods.timber
}
