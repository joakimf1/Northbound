import assert from 'node:assert/strict'
import { test } from 'node:test'
import { needOn, needReply, requesterFor } from '../src/economy/requests.ts'
import { journal } from '../src/npc/journal.ts'
import { Dialogue } from '../src/npc/dialogue.ts'
import { conversationFor } from '../src/npc/conversations.ts'
import { marketReply } from '../src/npc/market-job.ts'
import { newGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { claimReply, chief } from '../src/world/holding-state.ts'
import { sigrid } from '../src/world/market-day.ts'

test('a new traveller has no jobs, ideas to start with and no acquaintances', () => {
  const view = journal(newGame())
  assert.deepEqual(view.jobs, [])
  assert.deepEqual(view.people, [])
  assert.equal(view.silver, 0)
  assert.match(view.date, /^Day 1 of Spring, Year 1/)
  assert.equal(view.day, 'Day 1 of Spring')
  assert.equal(view.year, 'Year 1')
  assert.match(view.time, /^\d\d:\d\d$/)
  assert.ok(view.ideas.some((i) => /Hallvard/.test(i)))
  assert.ok(view.ideas.some((i) => /Sigrid/.test(i)))
})

test('jobs list requests, deliveries and the smallholding; people are sorted by friendship', () => {
  const game = newGame()
  const eirik = 'ravnhavn:npc/shipwright'
  let day = 0
  while (!needOn(requesterFor(eirik)!, day)) day++
  game.clock.state.seconds = day * SECONDS_PER_DAY + 9 * 3600
  needReply(game, eirik, 'need')
  marketReply(game, sigrid, 'barley-job')
  claimReply(game, chief, 'take-smallholding')
  const view = journal(game)
  assert.ok(view.jobs.some((j) => j.startsWith('Eirik · Bring')))
  assert.ok(view.jobs.some((j) => j.startsWith('Sigrid · ')))
  assert.ok(view.jobs.some((j) => j.startsWith('Smallholding · The shed roof')))
  assert.ok(view.jobs.some((j) => j.startsWith('Barley plot · ')))
  // The smallholding idea is gone (the Thing's idea also names Hallvard's hall).
  assert.ok(!view.ideas.some((i) => /place to make your home/.test(i)))

  new Dialogue(conversationFor(eirik)!, game.standing)
  new Dialogue(conversationFor(sigrid)!, game.standing)
  game.standing.apply(sigrid, { kind: 'friendship', delta: 40 })
  game.standing.apply(eirik, { kind: 'friendship', delta: -35 })
  const people = journal(game).people
  assert.deepEqual(people.map((p) => p.name), ['Sigrid', 'Eirik'])
  assert.equal(people[0]!.attitude, 'friend')
  assert.equal(people[1]!.attitude, 'rival')
})
