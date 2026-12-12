import type { GameState } from '../save/session.ts'
import { asmund, sigrid } from '../world/market-day.ts'

export const deliveryId = 'ravnhavn:quest/barley-delivery'
export const crate = 'northbound:barley-basket'
export const silver = 'northbound:silver-penny'
export const meal = 'northbound:barley-stew'
const supper = 'ravnhavn:player/well-fed'
const stockId = 'ravnhavn:market/barley-stew'

export function marketReply(game: GameState, speaker: string, topic: string) {
  const status = game.standing.quest(deliveryId)
  const inventory = game.bag.inventory
  if (speaker === sigrid && topic === 'barley-job') {
    if (status !== 'none') return 'The basket has already been spoken for.'
    if (!inventory.addAll({ item: crate, count: 1 }))
      return 'Your bag is full. Make room for the basket and come back.'
    game.standing.apply(speaker, {
      kind: 'quest',
      id: deliveryId,
      state: 'active',
    })
    return 'Take the barley to Asmund at the market. He owes you four silver pennies. The market is marked on your map.'
  }
  if (speaker !== asmund) return
  if (topic === 'deliver-barley') {
    if (status !== 'active') return 'I have no delivery to pay for.'
    const next = inventory.clone()
    if (!next.take(crate, 1))
      return 'Bring me Sigrid’s basket and I’ll pay you.'
    if (!next.addAll({ item: silver, count: 4 }))
      return 'Make room for the silver and I’ll settle up.'
    inventory.adopt(next)
    game.standing.apply(speaker, {
      kind: 'quest',
      id: deliveryId,
      state: 'done',
    })
    return 'Good barley. That’s four silver pennies, as promised.'
  }
  if (topic === 'trade') {
    const saved = game.deltas.get(stockId)
    const stock = typeof saved === 'number' ? saved : 3
    if (stock < 1) return 'The pot is empty.'
    const next = inventory.clone()
    if (!next.take(silver, 2)) return 'The stew costs two silver pennies.'
    if (!next.addAll({ item: meal, count: 1 }))
      return 'Make room in your bag for the stew.'
    inventory.adopt(next)
    game.deltas.set(stockId, stock - 1)
    return 'Barley stew, still warm. Eat it from your belongings when you’re ready.'
  }
}

export function eatStew(game: GameState, slot: number) {
  const bag = game.bag.inventory
  if (bag.at(slot)?.item !== meal) return false
  bag.takeAt(slot, 1)
  game.deltas.set(supper, game.playSeconds + 90)
  return true
}
export function wellFed(game: GameState) {
  const until = game.deltas.get(supper)
  return typeof until === 'number' && until > game.playSeconds
}
