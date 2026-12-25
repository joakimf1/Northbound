import type { GameState } from '../save/session.ts'
import { askFirst, hasHolding } from './holding-state.ts'
import { sigrid } from './market-day.ts'
import { dateOf } from '../simulation/calendar.ts'
import { extraYield, practice } from '../simulation/skills.ts'
import { fieldBonus, ploughBonus } from '../economy/improvements.ts'

export const seed = 'northbound:barley-seed'
export const grain = 'northbound:barley'
export const seedGift = 'ravnhavn:farm/sigrid-seed-gift'
const field = 'ravnhavn:property/holding-barley-plot'
export const sproutAfter = 2 * 3600
export const harvestAfter = 6 * 3600
export const cropYield = 3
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
      return frozen(game) ? 'Harvested · Frozen until spring' : 'Harvested · Ready to sow'
    default:
      return frozen(game) ? 'Frozen ground · Sow in spring' : 'Ready to sow'
  }
}

/** What F does at the plot, or how long there is to wait. */
export function barleyPrompt(game: GameState) {
  switch (barleyStage(game)) {
    case 'sown':
    case 'sprout':
      return 'Barley · ripe in ' + remainingTime(game)
    case 'ripe':
      return '[F] Harvest barley'
    default:
      return frozen(game) ? 'Frozen until spring' : '[F] Sow barley'
  }
}

/** Barley cannot be sown in frozen ground. */
export const frozen = (game: GameState) =>
  dateOf(game.clock.state.seconds).season === 'winter'

export function tendBarley(game: GameState) {
  if (!hasHolding(game)) return askFirst
  const stage = barleyStage(game)
  const inventory = game.bag.inventory
  if (stage === 'empty' || stage === 'cut') {
    if (frozen(game)) return 'The ground is frozen.'
    if (!inventory.take(seed, 1))
      return 'No seed. Ask Sigrid for some.'
    game.deltas.set(field, game.clock.state.seconds)
    return 'Sown · ripe in 6 h'
  }
  if (stage !== 'ripe') {
    return 'Ripe in ' + remainingTime(game)
  }

  // Only commit the crop and reserve seed if the complete harvest fits.
  const crop = cropYield + extraYield(game) + ploughBonus(game) + fieldBonus(game)
  const next = inventory.clone()
  if (
    !next.addAll({ item: grain, count: crop }) ||
    !next.addAll({ item: seed, count: 1 })
  )
    return 'No room for the harvest.'
  inventory.adopt(next)
  game.deltas.set(field, 'cut')
  practice(game, 'farming', 1)
  return `Barley ×${crop} · seed kept`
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
}
