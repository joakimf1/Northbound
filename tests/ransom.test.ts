// Capture and ransom (src/combat/ransom.ts): a player with too little to rob
// is held overnight, Hallvard pays, the debt is repaid, and beating the
// outlaw later wins the ransom back.
import assert from 'node:assert/strict'
import test from 'node:test'
import { beaten, lurks, outOn, robbed } from '../src/combat/outlaw.ts'
import {
  hallvard, offersRansom, owed, ransomId, ransomNotes, ransomPrompt, ransomReply, ransoms, releasedAt, shame,
} from '../src/combat/ransom.ts'
import { setEconomyLevel } from '../src/economy/difficulty.ts'
import { journal } from '../src/npc/journal.ts'
import { gossipFor, spread } from '../src/npc/rumours.ts'
import { topics } from '../src/npc/topics.ts'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'

const silver = 'northbound:silver-penny'
const ottar = 'ravnhavn:npc/fisherman'
const outNight = () => {
  let n = 1
  while (!outOn(n)) n++
  return n
}
const purseOf = (game: GameState) => game.bag.inventory.count(silver)
/** On a night he is out, at `hour`, with `coins` silver and none of the starting goods. */
function onTheLane(coins: number, hour = 22) {
  const game = newGame()
  for (const { stack } of game.bag.inventory.entries()) game.bag.inventory.take(stack.item, stack.count)
  if (coins) game.bag.inventory.addAll({ item: silver, count: coins })
  const n = outNight()
  game.clock.state.seconds = n * SECONDS_PER_DAY + hour * 3600
  return { game, n }
}

test('with too little to rob, the player is held overnight and Hallvard pays', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) {
    const { game, n } = onTheLane(4)
    setEconomyLevel(game, level)
    const before = game.standing.friendshipWith(hallvard)
    const said = robbed(game)
    const amount = ransoms[level]
    assert.equal(said, `You come to at the foot of the village trail at first light, wrists raw. The outlaw kept you bound in the woods all night, until Hallvard paid him ${amount} silver to let you go. You owe Hallvard ${amount} silver.`)
    assert.equal(game.clock.state.seconds, (n + 1) * SECONDS_PER_DAY + releasedAt * 3600, level)
    assert.equal(owed(game), amount)
    assert.equal(game.standing.friendshipWith(hallvard), before - shame)
    assert.equal(lurks(game), false)
  }
})

test('after midnight, they are let go the same morning', () => {
  const { game, n } = onTheLane(0, 26)
  robbed(game)
  assert.equal(game.clock.state.seconds, (n + 1) * SECONDS_PER_DAY + releasedAt * 3600)
})

test('a purse worth robbing is robbed as before, with no ransom', () => {
  const { game } = onTheLane(40)
  assert.match(robbed(game), /The outlaw took 20 silver\./)
  assert.equal(owed(game), 0)
})

test('the debt is in the journal and repaid to Hallvard', () => {
  const { game } = onTheLane(0)
  robbed(game)
  const debt = owed(game)
  assert.deepEqual(ransomNotes(game), [`Hallvard · You owe him ${debt} silver: he paid the outlaw your ransom.`])
  assert.ok(journal(game).jobs.includes(ransomNotes(game)[0]!))
  assert.equal(offersRansom(game, hallvard, 'ransom'), true)
  assert.equal(offersRansom(game, ottar, 'ransom'), false)
  assert.equal(ransomPrompt(game, hallvard, 'ransom'), `Repay the ${debt} silver you paid for my ransom.`)
  assert.match(ransomReply(game, hallvard, 'ransom')!, /Bring me 20 silver when you have it/)
  assert.equal(owed(game), debt)
  game.bag.inventory.addAll({ item: silver, count: debt + 3 })
  const before = game.standing.friendshipWith(hallvard)
  assert.match(ransomReply(game, hallvard, 'ransom')!, /Paid, then/)
  assert.equal(purseOf(game), 3)
  assert.equal(owed(game), 0)
  assert.equal(game.deltas.get(ransomId), undefined)
  assert.equal(game.standing.friendshipWith(hallvard), before + shame)
  assert.equal(offersRansom(game, hallvard, 'ransom'), false)
  assert.deepEqual(ransomNotes(game), [])
})

test('the village hears of it', () => {
  const { game } = onTheLane(0)
  robbed(game)
  const before = game.standing.friendshipWith(ottar)
  game.clock.state.seconds += SECONDS_PER_DAY
  spread(game)
  assert.equal(game.standing.friendshipWith(ottar), before - 1)
  assert.match(gossipFor(game, ottar)!, /Hallvard says he had to pay the outlaw to get you back/)
})

test('beating the outlaw later wins the ransom back', () => {
  const { game } = onTheLane(0)
  robbed(game)
  const n = outNight()
  let next = n + 1
  while (!outOn(next)) next++
  game.clock.state.seconds = next * SECONDS_PER_DAY + 22 * 3600
  assert.equal(lurks(game), true)
  const said = beaten(game)
  assert.equal(purseOf(game), 6 + ransoms.normal)
  assert.match(said, /26 silver|6 silver, 20 silver/)
})

test('the topics chain carries the ransom', () => {
  const { game } = onTheLane(0)
  robbed(game)
  const chat = topics(game)
  assert.equal(chat.offers(hallvard, 'ransom'), true)
  assert.match(chat.prompt(hallvard, 'ransom')!, /Repay the 20 silver/)
  assert.match(chat.respond(hallvard, 'ransom')!, /Bring me 20 silver/)
})
