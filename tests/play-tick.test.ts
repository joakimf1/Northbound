import test from 'node:test'
import assert from 'node:assert/strict'
import { playTick } from '../src/simulation/play-tick.ts'
import { goods } from '../src/economy/traders.ts'
import { catchId } from '../src/economy/curing.ts'
import { newGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { toMarketDay } from '../src/dev/tools.ts'

function hooks() {
  const log = { ticked: 0, said: [] as string[], refreshed: 0 }
  return {
    log,
    hooks: {
      tick: (seconds: number) => (log.ticked += seconds),
      say: (text: string) => log.said.push(text),
      refresh: () => log.refreshed++,
    },
  }
}

test('play time and the autosave schedule advance with every step', () => {
  const game = newGame()
  const { log, hooks: h } = hooks()
  for (let i = 0; i < 90; i++) playTick(game, 1 / 30, h)
  assert.ok(Math.abs(game.playSeconds - 3) < 1e-9)
  assert.ok(Math.abs(log.ticked - 3) < 1e-9)
})

test('fresh cod is checked on the two-second beat, whatever the step', () => {
  for (const step of [1 / 60, 1 / 30, 0.25]) {
    const game = newGame()
    game.clock.state.seconds = 8 * 3600
    assert.ok(game.bag.inventory.addAll({ item: goods.cod, count: 4 }))
    const { log, hooks: h } = hooks()
    // Before the first beat nothing is logged.
    playTick(game, step, h)
    assert.equal(game.deltas.get(catchId), undefined)
    while (game.playSeconds < 2.1) playTick(game, step, h)
    assert.notEqual(game.deltas.get(catchId), undefined, `logged at the beat (step ${step})`)
    // Four days later the next beat spoils the cod, says so once and redraws the bag.
    game.clock.state.seconds += 4 * SECONDS_PER_DAY
    while (game.playSeconds < 4.1) playTick(game, step, h)
    assert.equal(game.bag.inventory.count(goods.cod), 0)
    assert.deepEqual(log.said, ['4 fresh cod have spoiled. Dried or sold, it keeps.'])
    assert.equal(log.refreshed, 1)
  }
})

test('in another land the news of home waits for the return', () => {
  const game = newGame()
  toMarketDay(game)
  const { log, hooks: h } = hooks()
  while (game.playSeconds < 2.1) playTick(game, 1 / 30, { ...h, away: true })
  assert.deepEqual(log.said, [])
  while (game.playSeconds < 4.1) playTick(game, 1 / 30, h)
  assert.equal(log.said.length, 1)
  assert.match(log.said[0]!, /market day/i)
})
