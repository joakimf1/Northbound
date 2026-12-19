import assert from 'node:assert/strict'
import { test } from 'node:test'
import { journal } from '../src/npc/journal.ts'
import { silver } from '../src/npc/market-job.ts'
import { missingBoat, quests, ransom, reeve, reward } from '../src/npc/missing-boat.ts'
import { questBook, stageOf, type QuestDefinition } from '../src/npc/quests.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { ferryStops } from '../src/seafaring/crossing-layout.ts'
import { fjordCrossing } from '../src/seafaring/fjord-crossing.ts'

const eirik = 'ravnhavn:npc/shipwright'
const ottar = 'ravnhavn:npc/fisherman'
const ulf = 'ravnhavn:npc/guard'
const torstein = 'ravnhavn:npc/smith'
const east = { ...ferryStops[1].landing, grounded: true }

function started() {
  const game = newGame()
  // A fair noon on day two: no gale, no freight due at East Landing.
  game.clock.state.seconds = 1 * SECONDS_PER_DAY + 12 * 3600
  return game
}

test('Eirik asks only from the second day, and clue topics wait for the quest', () => {
  const game = newGame()
  assert.equal(quests.offers(game, eirik, 'lost-boat'), false)
  assert.equal(quests.offers(game, ulf, 'boat-night'), false)
  assert.equal(quests.offers(game, ottar, 'fish'), true, 'other topics are untouched')
  game.clock.state.seconds = SECONDS_PER_DAY
  assert.equal(quests.offers(game, eirik, 'lost-boat'), true)
  assert.match(quests.reply(game, eirik, 'lost-boat')!, /rope was cut/)
  assert.equal(stageOf(game, missingBoat), 'search')
  assert.equal(game.standing.quest(missingBoat.id), 'active')
  assert.equal(quests.offers(game, eirik, 'lost-boat'), false)
  assert.equal(quests.offers(game, torstein, 'burner'), false, 'no name to ask about yet')
  assert.equal(quests.reply(game, ottar, 'fish'), undefined)
})

test('naming the thief brings the boat back for nothing', () => {
  const game = started()
  quests.reply(game, eirik, 'lost-boat')
  assert.match(journal(game).jobs[0]!, /^The new boat · Someone cut/)
  assert.match(quests.reply(game, ulf, 'boat-night')!, /charcoal black/)
  assert.match(journal(game).jobs[0]!, /Ulf saw a charcoal burner/)
  assert.equal(quests.offers(game, ulf, 'boat-night'), false)
  assert.match(quests.reply(game, torstein, 'burner')!, /Bjarne/)
  assert.match(quests.reply(game, ottar, 'boat-dawn')!, /East Landing/)
  assert.equal(stageOf(game, missingBoat), 'cross')

  const ferry = fjordCrossing(game, () => true)
  assert.match(ferry.prompt(east)!, /K · Ask about Eirik’s boat/)
  assert.match(ferry.work(east)!, /reeve shows you a new faering/)
  assert.match(ferry.prompt(east)!, /K · Name the thief/)
  assert.match(ferry.work(east)!, /Bjarne will hear from me/)
  assert.equal(stageOf(game, missingBoat), 'returning')
  // With the story done there, K is the day's freight (odd days) and trade again.
  assert.match(ferry.prompt(east)!, /K · Accept freight job/)

  const before = game.bag.inventory.count(silver)
  assert.match(quests.reply(game, eirik, 'boat-back')!, /cost you nothing but a name/)
  assert.equal(game.bag.inventory.count(silver), before + reward)
  assert.equal(game.standing.quest(missingBoat.id), 'done')
  assert.equal(game.standing.friendshipWith(eirik), 12)
  assert.equal(game.standing.friendshipWith(ottar), 6)
  assert.equal(quests.notes(game).length, 0)
})

test('without the name the reeve wants ten silver, and Eirik pays it back', () => {
  const game = started()
  quests.reply(game, eirik, 'lost-boat')
  quests.reply(game, ottar, 'boat-dawn')
  const ferry = fjordCrossing(game, () => true)
  ferry.work(east)
  assert.match(ferry.prompt(east)!, new RegExp(`Buy back the boat \\(${ransom} silver\\)`))
  assert.match(journal(game).jobs[0]!, /wants 10 silver/)
  assert.match(ferry.work(east)!, /wants 10 silver for her/)
  assert.equal(stageOf(game, missingBoat), 'found')
  game.bag.inventory.addAll({ item: silver, count: ransom })
  assert.match(ferry.work(east)!, /count out 10 silver/)
  assert.equal(game.bag.inventory.count(silver), 0)
  assert.match(quests.reply(game, eirik, 'boat-back')!, /Here it is back, and 15/)
  assert.equal(game.bag.inventory.count(silver), ransom + reward)
})

test('learning the name after finding the boat still saves the silver', () => {
  const game = started()
  quests.reply(game, eirik, 'lost-boat')
  quests.reply(game, ottar, 'boat-dawn')
  const ferry = fjordCrossing(game, () => true)
  ferry.work(east)
  assert.equal(quests.offers(game, ulf, 'boat-night'), false, 'Ulf only talks while you search or cross')
  // Ulf is asked before the crossing in play; here the clue comes from Torstein's side.
  game.standing.apply(ulf, { kind: 'flag', id: 'missing-boat:burner' })
  assert.equal(quests.offers(game, torstein, 'burner'), true)
  quests.reply(game, torstein, 'burner')
  assert.match(ferry.prompt(east)!, /Name the thief/)
})

test('the quest survives a save', () => {
  const game = started()
  quests.reply(game, eirik, 'lost-boat')
  quests.reply(game, ulf, 'boat-night')
  const resumed = newGame()
  load(resumed, snapshot(game, undefined, 'manual-1', 'Boat'))
  assert.equal(stageOf(resumed, missingBoat), 'search')
  assert.equal(quests.offers(resumed, torstein, 'burner'), true)
  resumed.deltas.set(missingBoat.state, 'nonsense')
  assert.equal(stageOf(resumed, missingBoat), 'none')
})

test('the engine refuses without changing anything and ends quests', () => {
  const toy: QuestDefinition = {
    id: 'test:quest/toy',
    state: 'test:quest/toy-stage',
    title: 'Toy',
    ends: ['won'],
    notes: { going: 'Going.', won: '' },
    steps: [
      { at: 'test:npc/a', topic: 'go', from: ['none'], say: 'Off you go.', to: 'going' },
      { at: 'test:place/b', from: ['going'], prompt: 'K · Win', refuse: (g) => (g.bag.inventory.count(silver) ? undefined : 'Not yet.'), say: 'Won.', to: 'won' },
    ],
  }
  const book = questBook([toy])
  const game = newGame()
  assert.equal(book.placePrompt(game, 'test:place/b'), undefined)
  book.reply(game, 'test:npc/a', 'go')
  assert.deepEqual(book.notes(game), ['Toy · Going.'])
  assert.equal(book.placePrompt(game, 'test:place/b'), 'K · Win')
  assert.equal(book.placeWork(game, 'test:place/b'), 'Not yet.')
  assert.equal(stageOf(game, toy), 'going')
  game.bag.inventory.addAll({ item: silver, count: 1 })
  assert.equal(book.placeWork(game, 'test:place/b'), 'Won.')
  assert.equal(game.standing.quest(toy.id), 'done')
  assert.deepEqual(book.notes(game), [])
})
