import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  asmund,
  asmundTally,
  bogIron,
  boardsWanted,
  debt,
  eirik,
  gunnar,
  gunnarTrade,
  keep,
  oreReward,
  oreWanted,
  tallyShare,
  torstein,
} from '../src/npc/village-quests.ts'
import { conversations } from '../src/npc/conversations.ts'
import { journal } from '../src/npc/journal.ts'
import { missingBoat, quests, reeve } from '../src/npc/missing-boat.ts'
import { stageOf } from '../src/npc/quests.ts'
import { topics } from '../src/npc/topics.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'

const silver = 'northbound:silver-penny'
const ore = 'northbound:iron-ore'
const board = 'northbound:pine-board'

function settled() {
  const game = newGame()
  game.clock.state.seconds = SECONDS_PER_DAY + 8 * 3600
  return { game, talk: topics(game) }
}
const purse = (game: ReturnType<typeof newGame>) => game.bag.inventory.count(silver)

test('every quest topic is written for its speaker', () => {
  const ids = (speaker: string) => conversations.find((c) => c.speaker === speaker)!.topics.map((t) => t.id)
  for (const quest of [bogIron, asmundTally, gunnarTrade])
    for (const step of quest.steps)
      if (step.topic) assert.ok(ids(step.at).includes(step.topic), `${step.at} ${step.topic}`)
})

test('bog iron: Torstein wants four lumps of Ironwood ore, not on the first day', () => {
  const first = newGame()
  assert.equal(topics(first).offers(torstein, 'cold-forge'), false)
  const { game, talk } = settled()
  assert.equal(talk.offers(torstein, 'cold-forge'), true)
  assert.equal(talk.offers(torstein, 'ore-bring'), false)
  assert.match(talk.respond(torstein, 'cold-forge')!, /bog ore from the pit at Ironwood/)
  assert.equal(stageOf(game, bogIron), 'ore')
  assert.ok(journal(game).jobs.some((j) => /^Bog iron · Torstein needs 4 lumps .* You carry 0\.$/.test(j)))
  game.bag.inventory.addAll({ item: ore, count: oreWanted - 1 })
  assert.match(talk.respond(torstein, 'ore-bring')!, /You have 3/)
  assert.equal(game.bag.inventory.count(ore), oreWanted - 1)
  game.bag.inventory.addAll({ item: ore, count: 2 })
  const before = purse(game)
  assert.match(talk.respond(torstein, 'ore-bring')!, /Good ore/)
  assert.equal(game.bag.inventory.count(ore), 1)
  assert.equal(purse(game), before + oreReward)
  assert.equal(game.standing.friendshipWith(torstein), 12)
  assert.equal(game.standing.quest(bogIron.id), 'done')
  assert.equal(talk.offers(torstein, 'cold-forge'), false)
  assert.equal(talk.offers(torstein, 'ore-bring'), false)
})

test('Asmund’s tally: collect at the reeve, and Asmund knows if you kept some', () => {
  const { game, talk } = settled()
  assert.equal(quests.placePrompt(game, reeve), undefined)
  assert.match(talk.respond(asmund, 'tally')!, /harbour reeve at East Landing/)
  assert.equal(talk.offers(asmund, 'tally-back'), false)
  assert.equal(quests.placePrompt(game, reeve), 'K · Show the reeve Asmund’s tally')
  assert.match(quests.placeWork(game, reeve)!, /counts out 10 silver/)
  assert.equal(stageOf(game, asmundTally), 'return')
  assert.equal(purse(game), debt)
  game.bag.inventory.take(silver, 1)
  assert.match(talk.respond(asmund, 'tally-back')!, /I can count/)
  game.bag.inventory.addAll({ item: silver, count: 1 })
  assert.match(talk.respond(asmund, 'tally-back')!, /your honesty/)
  assert.equal(purse(game), tallyShare)
  assert.equal(game.bag.inventory.count('northbound:barley-stew'), 2)
  assert.equal(game.standing.quest(asmundTally.id), 'done')
  assert.equal(quests.placePrompt(game, reeve), undefined)
})

test('at the reeve, Asmund’s one-step tally comes before the new boat', () => {
  const { game, talk } = settled()
  talk.respond(asmund, 'tally')
  game.deltas.set(missingBoat.state, 'found')
  assert.equal(quests.placePrompt(game, reeve), 'K · Show the reeve Asmund’s tally')
  quests.placeWork(game, reeve)
  assert.equal(quests.placePrompt(game, reeve), 'K · Buy back the boat (10 silver)')
})

test('Gunnar’s trade: Eirik takes him on for boards', () => {
  const { game, talk } = settled()
  assert.equal(talk.offers(eirik, 'gunnar-apprentice'), false)
  assert.match(talk.respond(gunnar, 'gunnar-dream')!, /Boats/)
  assert.match(talk.respond(eirik, 'gunnar-apprentice')!, /20 silver, or bring the yard 6 planed boards/)
  assert.equal(stageOf(game, gunnarTrade), 'terms')
  assert.match(talk.respond(eirik, 'gunnar-boards')!, /You have 0/)
  game.bag.inventory.addAll({ item: board, count: boardsWanted })
  assert.match(talk.respond(eirik, 'gunnar-boards')!, /Clean work/)
  assert.equal(game.bag.inventory.count(board), 0)
  assert.equal(talk.offers(eirik, 'gunnar-keep'), false)
  assert.ok(journal(game).jobs.some((j) => j === 'Gunnar’s trade · Eirik has taken Gunnar on. Tell Gunnar.'))
  assert.match(talk.respond(gunnar, 'gunnar-news')!, /Apprentice/)
  assert.equal(game.standing.friendshipWith(gunnar), 20)
  assert.equal(game.standing.quest(gunnarTrade.id), 'done')
})

test('Gunnar’s trade: or for his keep in silver, and it survives a save', () => {
  const { game, talk } = settled()
  talk.respond(gunnar, 'gunnar-dream')
  talk.respond(eirik, 'gunnar-apprentice')
  game.bag.inventory.addAll({ item: silver, count: keep - 1 })
  assert.match(talk.respond(eirik, 'gunnar-keep')!, /Come back when you have it/)
  game.bag.inventory.addAll({ item: silver, count: 1 })
  assert.match(talk.respond(eirik, 'gunnar-keep')!, /starts tomorrow/)
  assert.equal(purse(game), 0)
  const copy = newGame()
  load(copy, snapshot(game, undefined, 'manual-1', 'Gunnar'))
  assert.equal(stageOf(copy, gunnarTrade), 'tell')
  assert.equal(topics(copy).offers(gunnar, 'gunnar-news'), true)
})
