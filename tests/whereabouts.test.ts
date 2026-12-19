import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  heardFlag,
  introductions,
  known,
  namedAtOnce,
  strangersLeft,
  whoElse,
} from '../src/npc/whereabouts.ts'
import { conversations } from '../src/npc/conversations.ts'
import { metFlag } from '../src/npc/dialogue.ts'
import { haunts } from '../src/npc/first-day.ts'
import { journal } from '../src/npc/journal.ts'
import { topics } from '../src/npc/topics.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { residents } from '../src/world/roster.ts'

const ulf = 'ravnhavn:npc/guard'
const hallvard = 'ravnhavn:npc/chieftain'
const asmund = 'ravnhavn:npc/merchant'

test('every resident is introduced once, has a haunt and can be asked', () => {
  const ids = introductions.map(([id]) => id)
  assert.deepEqual([...ids].sort(), residents.map((r) => r.id).sort())
  for (const r of residents) {
    assert.ok(haunts[r.id], r.id)
    const line = introductions.find(([id]) => id === r.id)![1]
    assert.ok(line.startsWith(r.name), `${r.id} introduction names ${r.name}`)
    const talk = conversations.find((c) => c.speaker === r.id)
    assert.ok(talk?.topics.some((t) => t.id === whoElse), `${r.name} offers ${whoElse}`)
  }
})

test('asking names two strangers, never the speaker, and marks them heard of', () => {
  const game = newGame()
  const talk = topics(game)
  assert.equal(talk.offers(ulf, whoElse), true)
  const reply = talk.respond(ulf, whoElse)!
  assert.match(reply, /^Hallvard is the chieftain/)
  assert.match(reply, /Asmund keeps the stall/)
  assert.match(reply, /Ask again/)
  assert.equal(game.standing.has(heardFlag(hallvard)), true)
  assert.equal(game.standing.has(heardFlag(asmund)), true)
  const listed = known(game)
  assert.deepEqual(listed.map((p) => p.name), ['Hallvard', 'Asmund'])
  assert.ok(listed.every((p) => !p.met))
  // Nobody describes themselves: Hallvard skips himself.
  const again = newGame()
  assert.doesNotMatch(topics(again).respond(hallvard, whoElse)!, /^Hallvard/)
})

test('people already met are not named again, and the topic goes once all are known', () => {
  const game = newGame()
  const talk = topics(game)
  game.standing.apply(hallvard, { kind: 'flag', id: metFlag(hallvard) })
  assert.match(talk.respond(ulf, whoElse)!, /^Asmund/)
  let asked = 1
  while (talk.offers(ulf, whoElse)) {
    talk.respond(ulf, whoElse)
    asked++
    assert.ok(asked < 10, 'the topic runs out')
  }
  // Ulf has named everyone but himself; he is still a stranger to the journal.
  assert.equal(asked, Math.ceil((residents.length - 2) / namedAtOnce))
  assert.equal(strangersLeft(game), true)
  assert.equal(talk.offers(hallvard, whoElse), true)
  assert.match(talk.respond(hallvard, whoElse)!, /^Ulf keeps watch/)
  assert.equal(strangersLeft(game), false)
  assert.equal(talk.offers(asmund, whoElse), false)
  assert.match(talk.respond(asmund, whoElse)!, /You know everyone/)
})

test('the journal lists people heard of after those met, and suggests asking', () => {
  const game = newGame()
  const ask = /Who else should I know here/
  assert.ok(journal(game).ideas.some((i) => ask.test(i)))
  game.standing.apply(ulf, { kind: 'flag', id: metFlag(ulf) })
  topics(game).respond(ulf, whoElse)
  const people = journal(game).people
  assert.deepEqual(
    people.map((p) => [p.name, p.met]),
    [
      ['Ulf', true],
      ['Asmund', false],
      ['Hallvard', false],
    ],
  )
  assert.equal(people[2]!.where, haunts[hallvard])
})

test('what you have heard survives a save', () => {
  const game = newGame()
  topics(game).respond(ulf, whoElse)
  const again = newGame()
  load(again, snapshot(game, undefined, 'manual-1', 'Heard of'))
  assert.deepEqual(known(again).map((p) => p.id), known(game).map((p) => p.id))
})
