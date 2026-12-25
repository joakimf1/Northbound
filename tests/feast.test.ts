import assert from 'node:assert/strict'
import { test } from 'node:test'
import { needOn, needReply, requesterFor } from '../src/economy/requests.ts'
import { feastNote, feastToday, joinFeast, toast } from '../src/npc/feast.ts'
import { journal } from '../src/npc/journal.ts'
import { newGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { hall } from '../src/world/hall-layout.ts'
import { residents } from '../src/world/roster.ts'

const hallvard = 'ravnhavn:npc/chieftain'

test('meeting Hallvard’s need sets a feast; walking into the hall that evening honours the player once', () => {
  const game = newGame()
  let day = 0
  while (!needOn(requesterFor(hallvard)!, day)) day++
  game.clock.state.seconds = day * SECONDS_PER_DAY + 10 * 3600
  const need = needOn(requesterFor(hallvard)!, day)!
  needReply(game, hallvard, 'need')
  game.bag.inventory.addAll({ item: need.item, count: need.count })
  assert.equal(feastToday(game), false)
  assert.match(needReply(game, hallvard, 'deliver-need')!, /we feast/)
  assert.equal(feastToday(game), true)
  assert.match(journal(game).jobs[0]!, /^Hallvard · A feast/)

  const inside = { x: hall.x, z: hall.z }
  assert.equal(joinFeast(game, inside), undefined, 'not before the evening')
  game.clock.state.seconds = day * SECONDS_PER_DAY + 19 * 3600
  assert.equal(joinFeast(game, { x: hall.x + 30, z: hall.z }), undefined, 'not outside')
  const before = residents.map((r) => game.standing.friendshipWith(r.id))
  assert.match(joinFeast(game, inside)!, /^Hallvard: “To the one who filled our table!”/)
  residents.forEach((r, i) => assert.equal(game.standing.friendshipWith(r.id), before[i]! + toast))
  assert.equal(joinFeast(game, inside), undefined, 'once per feast')
  assert.equal(feastNote(game), undefined)
  game.clock.state.seconds = (day + 1) * SECONDS_PER_DAY + 19 * 3600
  assert.equal(feastToday(game), false)
  assert.equal(joinFeast(game, inside), undefined)
})
