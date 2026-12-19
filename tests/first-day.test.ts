import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  arrive,
  finishGuide,
  guideActive,
  letter,
  objective,
  peopleMet,
  skipGuide,
  steps,
} from '../src/npc/first-day.ts'
import { metFlag } from '../src/npc/dialogue.ts'
import { journal } from '../src/npc/journal.ts'
import { deliveryId } from '../src/npc/market-job.ts'
import { topics } from '../src/npc/topics.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { practice } from '../src/simulation/skills.ts'
import { chief, hasHolding } from '../src/world/holding-state.ts'
import { residents } from '../src/world/roster.ts'

const ulf = 'ravnhavn:npc/guard'
const sigrid = 'ravnhavn:npc/farmer-woman'
const asmund = 'ravnhavn:npc/merchant'
const ottar = 'ravnhavn:npc/fisherman'

function arrived() {
  const game = newGame()
  arrive(game)
  return { game, talk: topics(game) }
}
const step = (game: ReturnType<typeof newGame>) => objective(game)?.step.id

test('only a game begun from the arrival card has a guide', () => {
  const plain = newGame()
  assert.equal(guideActive(plain), false)
  assert.equal(objective(plain), undefined)
  assert.equal(journal(plain).now, undefined)
  // Without the guide Hallvard gives the smallholding at once, as before.
  assert.match(topics(plain).respond(chief, 'take-smallholding')!, /yours/)
  assert.ok(hasHolding(plain))

  const { game } = arrived()
  assert.ok(guideActive(game))
  assert.equal(game.bag.inventory.count(letter), 1)
  const first = objective(game)!
  assert.equal(first.number, 1)
  assert.deepEqual(first.target, { resident: ulf })
  assert.match(journal(game).now!.heading, /^First day · step 1 of 5 · Ask Ulf/)

  skipGuide(game)
  assert.equal(guideActive(game), false)
  assert.equal(game.bag.inventory.count(letter), 0)
})

test('the five steps, in order, end with a home', () => {
  const { game, talk } = arrived()
  assert.equal(talk.offers(ulf, 'hallvard-letter'), true)
  assert.match(talk.respond(ulf, 'hallvard-letter')!, /gathering place/)
  assert.equal(talk.offers(ulf, 'hallvard-letter'), false, 'asked once')
  assert.equal(step(game), 'letter')
  assert.deepEqual(objective(game)!.target, { resident: chief })

  // Asking for land before the letter: who sends you?
  assert.match(talk.respond(chief, 'take-smallholding')!, /Who sends you/)
  assert.ok(!hasHolding(game))
  const before = game.standing.friendshipWith(chief)
  assert.equal(talk.offers(chief, 'ragnar-letter'), true)
  assert.match(talk.respond(chief, 'ragnar-letter')!, /Sigrid has barley.*Ottar will lend you a line/)
  assert.equal(game.bag.inventory.count(letter), 0)
  assert.equal(talk.offers(chief, 'ragnar-letter'), false)
  assert.equal(game.standing.friendshipWith(chief), before + 5)
  assert.equal(step(game), 'barley')
  assert.deepEqual(objective(game)!.target, { resident: sigrid })

  // Not yet: the keep is not earned.
  assert.match(talk.respond(chief, 'take-smallholding')!, /^Not yet/)
  assert.ok(!hasHolding(game))

  talk.respond(sigrid, 'barley-job')
  assert.deepEqual(objective(game)!.target, { resident: asmund })
  talk.respond(asmund, 'deliver-barley')
  assert.equal(game.standing.quest(deliveryId), 'done')
  assert.equal(step(game), 'fish')
  // A new game carries a starter line; without one, Ottar lends it.
  assert.deepEqual(objective(game)!.target, { x: -7, z: -16, label: 'Cod grounds' })
  game.bag.inventory.take('northbound:fishing-line', 1)
  assert.deepEqual(objective(game)!.target, { resident: ottar })
  talk.respond(ottar, 'borrow-line')
  assert.equal((objective(game)!.target as { label: string }).label, 'Cod grounds')
  practice(game, 'fishing', 1)
  assert.match(objective(game)!.text, /^Sell your cod to Asmund/)
  assert.match(talk.respond(chief, 'take-smallholding')!, /^Not yet.*Asmund buys cod/)
  practice(game, 'trade', 0.5)
  assert.equal(step(game), 'home')
  assert.deepEqual(objective(game)!.target, { resident: chief })

  assert.match(talk.respond(chief, 'take-smallholding')!, /smallholding above the farms is yours/)
  assert.ok(hasHolding(game))
  assert.equal(objective(game), undefined)
  assert.equal(finishGuide(game), true)
  assert.equal(finishGuide(game), false, 'said once')
  assert.equal(journal(game).now, undefined)
})

test('steps done early are skipped, and the letter still counts late', () => {
  const { game, talk } = arrived()
  talk.respond(sigrid, 'barley-job')
  talk.respond(asmund, 'deliver-barley')
  practice(game, 'fishing', 1)
  practice(game, 'trade', 1)
  // Straight to Hallvard without asking Ulf: the letter covers both.
  assert.equal(step(game), 'ulf')
  assert.match(talk.respond(chief, 'ragnar-letter')!, /earned your keep already/)
  assert.equal(step(game), 'home')
  assert.match(talk.respond(chief, 'take-smallholding')!, /yours/)
})

test('a lost letter does not lock the land away', () => {
  const { game, talk } = arrived()
  game.bag.inventory.take(letter, 1)
  talk.respond(sigrid, 'barley-job')
  talk.respond(asmund, 'deliver-barley')
  practice(game, 'fishing', 1)
  practice(game, 'trade', 1)
  assert.match(talk.respond(chief, 'take-smallholding')!, /yours/)
  assert.ok(hasHolding(game))
})

test('the guide, the letter and the step survive a save', () => {
  const { game, talk } = arrived()
  talk.respond(ulf, 'hallvard-letter')
  const copy = newGame()
  load(copy, snapshot(game, undefined, 'manual-1', 'First day'))
  assert.ok(guideActive(copy))
  assert.equal(copy.bag.inventory.count(letter), 1)
  assert.equal(objective(copy)!.step.id, 'letter')
})

test('the journal lists the people you have met and where to find them', () => {
  const game = newGame()
  game.standing.apply(ottar, { kind: 'flag', id: metFlag(ottar) })
  const met = peopleMet(game)
  assert.deepEqual(met.map((p) => p.name), ['Ottar'])
  assert.equal(met[0]!.where, 'the pier')
  const view = journal(game)
  assert.equal(view.people[0]!.where, 'the pier')
  // Every resident has a place.
  for (const r of residents) {
    game.standing.apply(r.id, { kind: 'flag', id: metFlag(r.id) })
  }
  assert.ok(peopleMet(game).every((p) => p.where !== 'about the village'))
  assert.equal(steps.length, 5)
})
