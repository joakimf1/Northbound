// The Thing (src/npc/thing.ts): once a season in Hallvard's hall, a case to
// hear, a voice that weighs with rank, and the village gathering for it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ownedId } from '../src/economy/improvements.ts'
import { hersirFlag } from '../src/economy/longhouse.ts'
import { journal } from '../src/npc/journal.ts'
import {
  calledId, caseFor, cases, hallvard, offersThing, peace, stepOf, thingCall, thingId, thingIdea, thingPrompt,
  thingReply, voice,
} from '../src/npc/thing.ts'
import { isThingTime, seasonIndex, thingDay, thingOpens } from '../src/npc/thing-time.ts'
import { topics } from '../src/npc/topics.ts'
import { Village } from '../src/npc/village.ts'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { playTick } from '../src/simulation/play-tick.ts'
import { chief, claimReply } from '../src/world/holding-state.ts'
import { residents } from '../src/world/roster.ts'

const coin = 'northbound:silver-penny'
const day = (n: number, hour: number) => (n - 1) * SECONDS_PER_DAY + hour * 3600
const at = (game: GameState, seconds: number) => {
  game.clock.state.seconds = seconds
}
const ottar = 'ravnhavn:npc/fisherman'
const eirik = 'ravnhavn:npc/shipwright'

function cottarAtThing() {
  const game = newGame()
  claimReply(game, chief, 'take-smallholding')
  at(game, day(thingDay, 13))
  return game
}

test('the Thing meets on Day 10 of each season, from midday to evening', () => {
  assert.equal(isThingTime(day(thingDay, 11.9)), false)
  assert.equal(isThingTime(day(thingDay, 12)), true)
  assert.equal(isThingTime(day(thingDay, 17.9)), true)
  assert.equal(isThingTime(day(thingDay, 18)), false)
  assert.equal(isThingTime(day(thingDay + 30, 14)), true)
  assert.equal(isThingTime(day(thingDay + 1, 14)), false)
  assert.equal(thingOpens(day(3, 8)), day(thingDay, 12))
  assert.equal(seasonIndex(day(31, 8)), 1)
  assert.equal(seasonIndex(day(121, 8)), 4)
})

test('Hallvard offers the case only while the Thing is gathered', () => {
  const game = cottarAtThing()
  assert.equal(offersThing(game, hallvard, 'thing'), true)
  assert.equal(offersThing(game, hallvard, 'thing-a'), false)
  assert.equal(offersThing(game, ottar, 'thing'), false)
  at(game, day(thingDay, 19))
  assert.equal(offersThing(game, hallvard, 'thing'), false)
  // Other topics are untouched.
  assert.equal(offersThing(game, hallvard, 'hersir'), true)
})

test('a traveller may hear the case but not speak', () => {
  const game = newGame()
  at(game, day(thingDay, 13))
  assert.match(thingReply(game, hallvard, 'thing')!, /Only those who hold land here may speak/)
  assert.equal(stepOf(game), 'heard')
  for (const t of ['thing-a', 'thing-b', 'thing-settle']) assert.equal(offersThing(game, hallvard, t), false)
})

test('a cottar speaks for one side, and the Thing finds for it', () => {
  const game = cottarAtThing()
  const c = caseFor(game)
  assert.equal(c.a, ottar)
  assert.equal(thingPrompt(game, hallvard, 'thing'), 'Hear the case before the Thing: Ottar against Eirik.')
  assert.match(thingReply(game, hallvard, 'thing')!, /You hold land here/)
  assert.equal(thingPrompt(game, hallvard, 'thing-a'), 'Speak for Ottar.')
  assert.equal(offersThing(game, hallvard, 'thing-a'), true)
  const [a, b] = [game.standing.friendshipWith(ottar), game.standing.friendshipWith(eirik)]
  assert.equal(thingReply(game, hallvard, 'thing-a'), `The householders hear you out. ${c.forA}`)
  assert.equal(game.standing.friendshipWith(ottar), a + voice.cottar)
  assert.equal(game.standing.friendshipWith(eirik), b - voice.cottar / 2)
  assert.equal(stepOf(game), 'a')
  // Done for the season.
  for (const t of ['thing', 'thing-a', 'thing-b', 'thing-settle']) assert.equal(offersThing(game, hallvard, t), false)
  assert.equal(thingIdea(game), undefined)
})

test('a hersir’s word weighs most', () => {
  const game = cottarAtThing()
  game.deltas.set(ownedId, ['freehold'])
  game.standing.apply(chief, { kind: 'flag', id: hersirFlag })
  thingReply(game, hallvard, 'thing')
  const before = game.standing.friendshipWith(eirik)
  assert.match(thingReply(game, hallvard, 'thing-b')!, /^As hersir, your word decides it\. The Thing finds for Eirik/)
  assert.equal(game.standing.friendshipWith(eirik), before + voice.hersir)
})

test('paying the compensation contents both sides and Hallvard', () => {
  const game = cottarAtThing()
  const c = caseFor(game)
  thingReply(game, hallvard, 'thing')
  assert.equal(thingReply(game, hallvard, 'thing-settle'), `That takes ${c.settle} silver, and you do not have it.`)
  assert.equal(stepOf(game), 'heard')
  game.bag.inventory.addAll({ item: coin, count: c.settle + 1 })
  const [a, b, h] = [ottar, eirik, hallvard].map((id) => game.standing.friendshipWith(id))
  assert.match(thingReply(game, hallvard, 'thing-settle')!, /new posts/)
  assert.equal(game.bag.inventory.count(coin), 1)
  assert.equal(game.standing.friendshipWith(ottar), a! + peace.sides)
  assert.equal(game.standing.friendshipWith(eirik), b! + peace.sides)
  assert.equal(game.standing.friendshipWith(hallvard), h! + peace.hallvard)
  assert.equal(stepOf(game), 'settle')
})

test('each season brings the next case, and last season’s verdict does not carry over', () => {
  const game = cottarAtThing()
  thingReply(game, hallvard, 'thing')
  thingReply(game, hallvard, 'thing-a')
  at(game, day(thingDay + 30, 13))
  assert.equal(stepOf(game), undefined)
  assert.equal(caseFor(game), cases[1])
  assert.equal(offersThing(game, hallvard, 'thing'), true)
  for (const c of cases) assert.notEqual(c.a, c.b)
})

test('the Thing is announced once as it opens, and the journal says when it meets', () => {
  const game = cottarAtThing()
  at(game, day(3, 9))
  assert.equal(thingCall(game), undefined)
  assert.equal(thingIdea(game), 'The Thing meets in Hallvard’s hall on Day 10 of Spring, from midday. Landholders may speak in a dispute.')
  assert.ok(journal(game).ideas.includes(thingIdea(game)!))
  at(game, day(thingDay, 12.5))
  assert.equal(thingCall(game), 'The Thing gathers in Hallvard’s hall until evening: Ottar against Eirik.')
  assert.equal(thingCall(game), undefined)
  assert.equal(game.deltas.get(calledId), 0)
  assert.match(thingIdea(game)!, /^Hallvard · The Thing is gathered in his hall until 18:00/)
  // After the Thing, nothing until next season's day draws near.
  at(game, day(thingDay, 19))
  assert.equal(thingIdea(game), undefined)
  at(game, day(32, 9))
  assert.match(thingIdea(game)!, /Day 10 of Summer/)
})

test('the play tick announces the Thing', () => {
  const game = cottarAtThing()
  const said: string[] = []
  const hooks = { tick() {}, say: (t: string) => said.push(t), refresh() {} }
  for (let i = 0; i < 3; i++) playTick(game, 1, hooks)
  assert.ok(said.some((t) => /The Thing gathers/.test(t)), said.join(' | '))
})

test('the hall’s company take their seats for the Thing', () => {
  const goers = residents.filter((r) => r.evening !== undefined)
  assert.ok(goers.some((r) => r.id === hallvard))
  const village = new Village(goers, () => 0)
  const seated = (seconds: number) => {
    village.syncSchedule(seconds, true)
    return goers.filter((r) => {
      const at = village.get(r.id)!.sample(1)
      const seat = r.stops[r.evening!]!
      return Math.hypot(at.x - seat.x, at.z - seat.z) < 0.05
    }).length
  }
  assert.equal(seated(day(thingDay, 14)), goers.length)
  assert.equal(seated(day(thingDay - 1, 14)), 0)
})

test('the topics chain carries the Thing', () => {
  const game = cottarAtThing()
  const chat = topics(game)
  assert.equal(chat.offers(hallvard, 'thing'), true)
  assert.match(chat.prompt(hallvard, 'thing')!, /Ottar against Eirik/)
  assert.match(chat.respond(hallvard, 'thing')!, /boat shed/)
  assert.deepEqual(game.deltas.get(thingId), [0, 'heard'])
})
