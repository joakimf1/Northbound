// Quest marks (src/npc/quest-marks.ts): '!' over someone with a task to
// begin, '?' over someone with whom a task moves on now.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrive, skipGuide } from '../src/npc/first-day.ts'
import { stageOf } from '../src/npc/quests.ts'
import { quests } from '../src/npc/missing-boat.ts'
import { markFor, questMarks } from '../src/npc/quest-marks.ts'
import { bogIron, asmundTally } from '../src/npc/village-quests.ts'
import { topics } from '../src/npc/topics.ts'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { chief } from '../src/world/holding-state.ts'

const ulf = 'ravnhavn:npc/guard'
const torstein = 'ravnhavn:npc/smith'
const asmund = 'ravnhavn:npc/merchant'
const ore = 'northbound:iron-ore'
const day = (game: GameState, n: number) => {
  game.clock.state.seconds = n * SECONDS_PER_DAY + 10 * 3600
}

test('on the first day, Ulf has the way to Hallvard, and then Hallvard has the letter to read', () => {
  const game = newGame()
  arrive(game)
  assert.equal(markFor(game, ulf), '!')
  assert.equal(markFor(game, chief), '?', 'the letter is in the bag')
})

test('without the guide, Hallvard offers a home', () => {
  const game = newGame()
  arrive(game)
  skipGuide(game)
  const letters = game.bag.inventory.count('northbound:letter-to-hallvard')
  if (letters) game.bag.inventory.take('northbound:letter-to-hallvard', letters)
  assert.equal(markFor(game, chief), '!')
})

test('a quest shows ! before it begins and ? when it can be moved on', () => {
  const game = newGame()
  day(game, 2)
  assert.equal(markFor(game, torstein), '!', 'Torstein is out of iron from day 2')
  topics(game).respond(torstein, 'cold-forge')
  assert.notEqual(stageOf(game, bogIron), 'none')
  // Under way, but nothing to hand over yet.
  assert.equal(markFor(game, torstein), undefined)
  game.bag.inventory.addAll({ item: ore, count: 4 })
  assert.equal(markFor(game, torstein), '?')
  topics(game).respond(torstein, 'ore-bring')
  assert.equal(markFor(game, torstein), undefined)
})

test('a step that would refuse marks nothing', () => {
  const game = newGame()
  topics(game).respond(asmund, 'tally')
  assert.equal(stageOf(game, asmundTally), 'collect')
  game.deltas.set(asmundTally.state, 'return')
  // Asmund wants his ten silver back first.
  assert.equal(quests.mark(game, asmund, 'tally-back'), undefined)
  game.bag.inventory.addAll({ item: 'northbound:silver-penny', count: 10 })
  assert.equal(quests.mark(game, asmund, 'tally-back'), '?')
  assert.equal(markFor(game, asmund), '?')
})

test('daily needs alone mark no one, and the whole village is read at once', () => {
  const game = newGame()
  const marks = questMarks(game)
  for (const [id, mark] of marks) assert.equal(markFor(game, id), mark)
  assert.ok(marks.size < 6, [...marks.keys()].join(', '))
})
