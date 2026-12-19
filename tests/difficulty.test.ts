import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cycleEconomyLevel, economyLevel, setEconomyLevel } from '../src/economy/difficulty.ts'
import { activeRequest, letDown, needOn, needReply, requesterFor } from '../src/economy/requests.ts'
import { tradeView } from '../src/economy/trade.ts'
import { goods } from '../src/economy/traders.ts'
import { load, newGame, snapshot, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'

const eirik = 'ravnhavn:npc/shipwright'
const salt = (game: GameState) =>
  tradeView(game, 'ravnhavn:npc/merchant')!.buy.find((o) => o.item === goods.salt)!.price

function withRequest(level: 'easy' | 'normal' | 'hard') {
  const game = newGame()
  setEconomyLevel(game, level)
  let day = 0
  while (!needOn(requesterFor(eirik)!, day)) day++
  game.clock.state.seconds = day * SECONDS_PER_DAY + 9 * 3600
  needReply(game, eirik, 'need')
  return game
}

test('the economy preset defaults to normal, cycles and is saved with the game', () => {
  const game = newGame()
  assert.equal(economyLevel(game), 'normal')
  assert.equal(cycleEconomyLevel(game), 'hard')
  assert.equal(cycleEconomyLevel(game), 'easy')
  const restored = newGame()
  load(restored, snapshot(game, { position: [0, 3, 28], facing: 0 }, 'manual-1', 'Level'))
  assert.equal(economyLevel(restored), 'easy')
  assert.equal(cycleEconomyLevel(restored), 'normal')
  assert.equal(restored.deltas.get('ravnhavn:settings/economy'), undefined)
})

test('easy trades cheaper and pays more for requests; hard the opposite', () => {
  const prices = { easy: salt(withRequest('easy')), normal: salt(withRequest('normal')), hard: salt(withRequest('hard')) }
  // Whole-silver rounding can hide a small step, so compare loosely at the top.
  assert.ok(prices.easy < prices.normal && prices.normal <= prices.hard)
  const cod = (level: 'easy' | 'normal' | 'hard') =>
    tradeView(withRequest(level), 'ravnhavn:npc/merchant')!.sell.find((o) => o.item === goods.cod)!.price
  assert.ok(cod('easy') > cod('normal') && cod('normal') >= cod('hard'))
  const reward = (level: 'easy' | 'normal' | 'hard') => activeRequest(withRequest(level), eirik)!.reward
  assert.ok(reward('easy') > reward('normal') && reward('normal') > reward('hard'))
  const late = (level: 'easy' | 'hard') => {
    const game = withRequest(level)
    game.clock.state.seconds += 2 * SECONDS_PER_DAY
    activeRequest(game, eirik)
    return game.standing.friendshipWith(eirik)
  }
  assert.equal(late('easy'), 0)
  assert.equal(late('hard'), Math.round(letDown * 1.5))
})
