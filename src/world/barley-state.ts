import type { GameState } from '../save/session.ts'
import { hasHolding } from './holding-state.ts'
import { asmund, sigrid } from './market-day.ts'
import { silver } from '../npc/market-job.ts'

export const seed = 'northbound:barley-seed'
export const grain = 'northbound:barley'
export const seedGift = 'ravnhavn:farm/sigrid-seed-gift'
const field = 'ravnhavn:property/holding-barley-plot'
export const sproutAfter = 2 * 3600
export const harvestAfter = 6 * 3600
export const cropYield = 3
export const barleyPrice = 2
export type BarleyStage = 'empty' | 'sown' | 'sprout' | 'ripe' | 'cut'

function sowTime(game: GameState) {
  const state = game.deltas.get(field)
  return typeof state === 'number' ? state : undefined
}

export function barleyStage(game: GameState): BarleyStage {
  const planted = sowTime(game)
  if (planted === undefined)
    return game.deltas.get(field) === 'cut' ? 'cut' : 'empty'
  const hours = game.clock.state.seconds - planted
  return hours >= harvestAfter
    ? 'ripe'
    : hours >= sproutAfter
      ? 'sprout'
      : 'sown'
}

function remainingTime(game: GameState) {
  const minutes = Math.max(
    0,
    Math.ceil(
      ((sowTime(game) ?? game.clock.state.seconds) +
        harvestAfter -
        game.clock.state.seconds) /
        60,
    ),
  )
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && h + ' h', m && m + ' min'].filter(Boolean).join(' ')
}
export function barleyStatus(game: GameState) {
  switch (barleyStage(game)) {
    case 'sown':
      return 'Freshly sown · Harvest in ' + remainingTime(game) + ' game time'
    case 'sprout':
      return 'Green shoots · Harvest in ' + remainingTime(game) + ' game time'
    case 'ripe':
      return 'Ready to harvest'
    case 'cut':
      return 'Harvested · Ready to sow'
    default:
      return 'Ready to sow'
  }
}

export function barleyPrompt(game: GameState, speaker: string, topic: string) {
  if (
    speaker !== asmund ||
    (topic !== 'sell-barley' && topic !== 'sell-all-barley')
  )
    return
  const count = game.bag.inventory.count(grain)
  if (topic === 'sell-all-barley')
    return `Sell all barley (${count} measures · ${count * barleyPrice} silver).`
  return `Sell one measure (2 silver · ${count} in your bag).`
}

export function tendBarley(game: GameState) {
  if (!hasHolding(game)) return 'Ask Hallvard about the smallholding first.'
  const stage = barleyStage(game)
  const inventory = game.bag.inventory
  if (stage === 'empty' || stage === 'cut') {
    if (!inventory.take(seed, 1))
      return 'You need seed barley. Ask Sigrid at her farm or the market.'
    game.deltas.set(field, game.clock.state.seconds)
    return 'Sown. The barley will be ready in six game hours.'
  }
  if (stage !== 'ripe') {
    return (
      (stage === 'sown' ? 'Still under the soil. ' : 'Green shoots are up. ') +
      'Harvest in ' +
      remainingTime(game) +
      ' game time.'
    )
  }

  // Only commit the crop and reserve seed if the complete harvest fits.
  const next = inventory.clone()
  if (
    !next.addAll({ item: grain, count: cropYield }) ||
    !next.addAll({ item: seed, count: 1 })
  )
    return 'Make room for the barley and the next sowing’s seed.'
  inventory.adopt(next)
  game.deltas.set(field, 'cut')
  return 'Harvested three barley and kept enough seed to sow again.'
}

export function barleyReply(game: GameState, speaker: string, topic: string) {
  const inventory = game.bag.inventory
  if (speaker === sigrid && topic === 'seed-barley') {
    if (!hasHolding(game)) return 'Ask Hallvard about a plot first.'
    if (game.standing.has(seedGift))
      return 'Keep a little seed from your own harvest for the next crop.'
    if (!inventory.addAll({ item: seed, count: 1 }))
      return 'Make room in your bag, then come back for the seed.'
    game.standing.apply(speaker, { kind: 'flag', id: seedGift })
    return 'Take this seed barley. Sow it in the plot beside your house and let it stand for six hours.'
  }
  if (
    speaker === asmund &&
    (topic === 'sell-barley' || topic === 'sell-all-barley')
  ) {
    if (!inventory.count(grain))
      return 'Bring me harvested barley and I’ll pay two silver pennies per measure.'
    const count = topic === 'sell-all-barley' ? inventory.count(grain) : 1
    const payout = count * barleyPrice
    const next = inventory.clone()
    next.take(grain, count)
    if (!next.addAll({ item: silver, count: payout }))
      return 'Make room for the silver and I’ll buy it.'
    inventory.adopt(next)
    return count === 1
      ? 'One measure of your barley for two silver pennies.'
      : `Sold ${count} measures of barley for ${payout} silver pennies.`
  }
}
