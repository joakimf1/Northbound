// What Ravnhavn's sheet shows of the day's business: where the basket is to
// go, and your own holding.
import { deliveryId } from '../../npc/market-job.ts'
import type { Standing } from '../../npc/standing.ts'
import { house } from '../../world/homestead-layout.ts'
import { ownHolding } from '../../world/holding-state.ts'
import type { Live } from './marks.ts'

export function fjordSpots(standing: Standing): Pick<Live, 'errands' | 'own'> {
  return {
    errands: standing.quest(deliveryId) === 'active' ? [{ x: 3.6, z: 14 }] : [],
    own: standing.has(ownHolding) ? [{
      id: 'holding', x: house.x, z: house.z, kind: 'plain', name: 'Your smallholding', from: 1.6, rank: 1, half: [house.w / 2, house.d / 2],
    }] : [],
  }
}

/** What the notes beside the sheet say of the same. */
export function fjordNotes(standing: Standing, plot: string) {
  return [
    standing.quest(deliveryId) === 'active' ? 'Barley delivery · Take the basket to Asmund at the market.' : '',
    standing.has(ownHolding) && plot ? `Barley plot · ${plot}.` : '',
  ]
}
