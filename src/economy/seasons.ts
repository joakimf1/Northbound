// How the season moves local values. Salt is dear in autumn when everyone
// salts for winter; barley is cheap after the harvest and dear before the
// next one; winter cod comes in thick while dried fish and hauled timber
// cost more. Factors multiply a listing's value. PROPOSED balance.
import type { Season } from '../simulation/calendar.ts'
import type { TraderDefinition } from './market.ts'
import { goods } from './traders.ts'

export const seasonal: Partial<Record<string, Partial<Record<Season, number>>>> = {
  [goods.salt]: { autumn: 1.3, spring: 0.9 },
  [goods.barley]: { spring: 1.25, autumn: 0.8, winter: 1.1 },
  [goods.seed]: { spring: 1.3, autumn: 0.8 },
  [goods.cod]: { winter: 0.85, summer: 1.15 },
  [goods.driedFish]: { winter: 1.2, summer: 0.9 },
  [goods.timber]: { winter: 1.15 },
  [goods.board]: { winter: 1.1 },
  // Plenty after the summer shearing, wanted for winter spinning.
  [goods.wool]: { summer: 0.9, autumn: 1.1, winter: 1.2 },
}

export const seasonFactor = (item: string, season: Season) =>
  seasonal[item]?.[season] ?? 1

/** The trader with this season's values; stock and targets are unchanged. */
export function inSeason(trader: TraderDefinition, season: Season): TraderDefinition {
  return {
    ...trader,
    listings: trader.listings.map((l) => ({
      ...l,
      value: l.value * seasonFactor(l.item, season),
    })),
  }
}

/** Items this trader deals in whose price the season raises or lowers. */
export function seasonShifts(trader: TraderDefinition, season: Season) {
  const dearer: string[] = []
  const cheaper: string[] = []
  for (const l of trader.listings) {
    const f = seasonFactor(l.item, season)
    if (f > 1) dearer.push(l.item)
    else if (f < 1) cheaper.push(l.item)
  }
  return { dearer, cheaper }
}
