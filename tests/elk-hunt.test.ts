import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beginElkHunt, elkAbroad, elkGround, elkQuest, elkReward, ketil, readyAt } from '../src/npc/elk-hunt.ts'
import { elkHunt } from '../src/npc/conversations.ts'
import { journal } from '../src/npc/journal.ts'
import { stageOf } from '../src/npc/quests.ts'
import { topics } from '../src/npc/topics.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { experience, practice } from '../src/simulation/skills.ts'
import { hunt } from '../src/world/hunt.ts'

const flat = () => 0
const silver = 'northbound:silver-penny'
const elkOf = (h: ReturnType<typeof hunt>) => h.herd.find((q) => q.site.kind === 'elk')!

function offered() {
  const game = newGame()
  game.standing.apply(ketil, { kind: 'quest', id: elkHunt, state: 'offered' })
  return { game, talk: topics(game) }
}

test('the elk is not in the woods before or without the hunt', () => {
  const game = newGame()
  const h = hunt(game, flat)
  const elk = elkOf(h)
  h.step(1 / 60, { x: 30, z: 0, speed: 0 })
  assert.equal(elk.away, true)
  const from = { x: elk.x, y: elk.site.chest, z: elk.z - 5 }
  assert.equal(h.cast(from, { ...from, z: elk.z + 5 }), undefined)
  assert.equal(h.hit(elk.site.id), undefined)
  assert.doesNotMatch(h.hint({ x: -2, z: elk.z, speed: 0 }), /elk/)
  const talk = topics(game)
  assert.equal(talk.offers(ketil, 'elk'), false)
  assert.equal(talk.offers(ketil, 'elk-where'), false)
  assert.equal(talk.offers(ketil, 'elk-down'), false)
})

test('Ketil wants to see you shoot first, then sends you after the bull', () => {
  const { game, talk } = offered()
  assert.equal(talk.offers(ketil, 'elk'), true)
  assert.match(talk.respond(ketil, 'elk')!, /^Not yet/)
  assert.equal(stageOf(game, elkQuest), 'none')
  assert.ok(journal(game).ideas.some((i) => /Ketil will send you after his elk/.test(i)))
  practice(game, 'archery', readyAt)
  assert.match(talk.respond(ketil, 'elk')!, /^Good\. He has been feeding east/)
  assert.equal(stageOf(game, elkQuest), 'tracking')
  assert.equal(game.standing.quest(elkHunt), 'active')
  assert.equal(elkAbroad(game), true)
  assert.equal(talk.offers(ketil, 'elk'), false)
  assert.match(talk.respond(ketil, 'elk-where')!, /inland trail/)
  assert.equal(talk.offers(ketil, 'elk-down'), false)
  assert.ok(journal(game).jobs.some((j) => /^Ketil’s elk · A bull elk feeds/.test(j)))
})

test('the bull is wary, takes three arrows and dresses into venison and a hide', () => {
  const { game, talk } = offered()
  practice(game, 'archery', readyAt)
  talk.respond(ketil, 'elk')
  const h = hunt(game, flat)
  const elk = elkOf(h)
  assert.deepEqual([elk.x, elk.z], [elkGround.x, elkGround.z])
  // Walking 7 m off, a deer stands; the elk runs.
  h.step(1 / 60, { x: elk.x + 7, z: elk.z, speed: 1.5 })
  assert.equal(elk.away, false)
  assert.ok(elk.speed > 2)
  assert.match(h.hint({ x: -2, z: elk.z, speed: 0 }), /^Bull elk tracks/)
  const from = { x: elk.x, y: elk.y + elk.site.chest, z: elk.z - 5 }
  assert.equal(h.cast(from, { ...from, z: elk.z + 5 })?.animal, elk.site.id)
  assert.match(h.hit(elk.site.id)!, /2 hits left/)
  // Wounded, he bolts.
  assert.ok(elk.escape > 0)
  assert.match(h.hit(elk.site.id)!, /1 hits left/)
  assert.match(h.hit(elk.site.id)!, /^Bull elk down/)
  const before = experience(game).archery
  assert.match(h.dress({ x: elk.x, z: elk.z, speed: 0 })!, /^Venison ×5 and a hide from the bull/)
  assert.equal(game.bag.inventory.count('northbound:venison'), 5)
  assert.equal(game.bag.inventory.count('northbound:game-hide'), 1)
  assert.equal(elkAbroad(game), false)
  h.step(1 / 60, { x: elk.x, z: elk.z, speed: 0 })
  assert.equal(elk.away, true)
  assert.ok(journal(game).jobs.some((j) => /Tell Ketil/.test(j)))

  // Told: silver, friendship and a little more archery; the quest is done.
  const purse = game.bag.inventory.count(silver)
  const friendship = game.standing.friendshipWith(ketil)
  assert.equal(talk.offers(ketil, 'elk-where'), false)
  assert.match(talk.respond(ketil, 'elk-down')!, /you are a hunter/)
  assert.equal(game.bag.inventory.count(silver), purse + elkReward)
  assert.equal(game.standing.friendshipWith(ketil), friendship + 15)
  assert.equal(experience(game).archery, before + 4)
  assert.equal(game.standing.quest(elkHunt), 'done')
  assert.equal(stageOf(game, elkQuest), 'done')
  for (const topic of ['elk', 'elk-where', 'elk-down']) assert.equal(talk.offers(ketil, topic), false, topic)
})

test('the #elk start and the developer button begin the hunt at once', () => {
  const game = newGame()
  assert.match(beginElkHunt(game), /east of the inland trail/)
  assert.equal(elkAbroad(game), true)
  assert.equal(game.standing.quest(elkHunt), 'active')
  assert.equal(topics(game).offers(ketil, 'elk-where'), true)
})

test('the hunt and a dressed elk survive a save', () => {
  const { game, talk } = offered()
  practice(game, 'archery', readyAt)
  talk.respond(ketil, 'elk')
  const copy = newGame()
  load(copy, snapshot(game, undefined, 'manual-1', 'Elk'))
  assert.equal(elkAbroad(copy), true)
  const h = hunt(game, flat)
  const elk = elkOf(h)
  for (let i = 0; i < 3; i++) h.hit(elk.site.id)
  h.dress({ x: elk.x, z: elk.z, speed: 0 })
  const after = newGame()
  load(after, snapshot(game, undefined, 'manual-1', 'Elk down'))
  assert.equal(elkAbroad(after), false)
  assert.equal(topics(after).offers(ketil, 'elk-down'), true)
})
