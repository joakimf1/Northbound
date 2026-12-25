// Review starts only. Use the real purchases and daily settlement.
import { commission, silver, tendFlock, type Site } from '../economy/farm.ts'
import { settleEstate } from '../economy/estate.ts'
import { ownedId } from '../economy/owned.ts'
import { goods } from '../economy/traders.ts'
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { chief, claimReply } from '../world/holding-state.ts'

export function farmReview(game: GameState, settled = false) {
  claimReply(game, chief, 'take-smallholding')
  game.deltas.set(ownedId, ['lower-field', 'freehold', 'flock'])
  const bag = game.bag.inventory
  bag.addAll({ item: silver, count: 1400 })
  bag.addAll({ item: goods.board, count: 60 })
  bag.addAll({ item: goods.iron, count: 10 })
  bag.addAll({ item: goods.barley, count: 12 })
  settleEstate(game)
  function raise(id: Site) {
    commission(game, id)
    game.clock.state.seconds += 6 * SECONDS_PER_DAY
    settleEstate(game)
  }
  raise('stable')
  if (!settled) return
  tendFlock(game)
  tendFlock(game)
  raise('storehouse')
  raise('smithy')
  raise('pier')
  raise('hamlet')
  game.clock.state.seconds += 5 * SECONDS_PER_DAY
  settleEstate(game)
}
