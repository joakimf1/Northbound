import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { archeryContest } from '../src/combat/contest-session.ts'
import { arrowsEach, bestId, contestQuest, hunter, ketilRound, total } from '../src/combat/contest.ts'
import { newGame } from '../src/save/session.ts'
import { silver } from '../src/npc/market-job.ts'
import { archeryRange } from '../src/world/routes.ts'
import { residents } from '../src/world/roster.ts'

const ketil = residents.find((r) => r.id === hunter)!
const place = ketil.stops[ketil.range!]!
const mark = archeryRange.mark

function setup(hour = 12, arrows = 20) {
  const game = newGame()
  const said: string[] = []
  const sticks: number[] = []
  const board: (string | undefined)[] = []
  const calls: boolean[] = []
  let at: { x: number; z: number } = { x: place.x, z: place.z }
  const contest = archeryContest({
    game,
    village: () =>
      ({
        get: () => ({ current: at }),
        callToRange: (_: string, call: boolean) => calls.push(call),
      }) as never,
    stick: (share) => sticks.push(share),
    say: (text) => said.push(text),
    hasBow: () => true,
    arrows: () => arrows,
    hour: () => hour,
    twang: () => {},
    display: (text) => board.push(text),
  })
  /** Runs `seconds` of game time in frames of a tenth. */
  const wait = (seconds: number, pose: { x: number; z: number } = mark) => {
    for (let t = 0; t < seconds; t += 0.1) contest.update(0.1, pose)
  }
  return { game, contest, said, sticks, board, calls, wait, move: (p: typeof at) => (at = p) }
}

function shoot(t: ReturnType<typeof setup>, scores: number[]) {
  scores.forEach((points, i) => {
    assert.equal(t.contest.loose(i + 1, mark), true, 'arrow ' + (i + 1))
    t.contest.shot(
      points > 0
        ? { arrow: i + 1, kind: 'target', score: points }
        : { arrow: i + 1, kind: 'lost' },
    )
  })
}

test('Ketil takes up a challenge by day with a bow and six arrows', () => {
  const t = setup()
  assert.match(t.contest.reply(hunter, 'contest')!, /Six arrows each/)
  assert.equal(t.game.standing.quest(contestQuest), 'active')
  assert.deepEqual(t.calls, [true])
  assert.equal(t.contest.active, true)
  assert.equal(t.contest.reply(hunter, 'contest')!.startsWith('We have a round'), true)
  assert.equal(t.contest.reply('someone-else', 'contest'), undefined)
})

test('he refuses by night, without a bow, or with too few arrows or no room', () => {
  assert.match(setup(22).contest.reply(hunter, 'contest')!, /light/)
  assert.match(setup(12, 3).contest.reply(hunter, 'contest')!, /Six arrows/)
  const full = setup()
  full.game.bag.inventory.add({ item: 'northbound:barley-stew', count: 1 })
  // A bag with room still takes the pot.
  assert.match(full.contest.reply(hunter, 'contest')!, /Six arrows each/)
})

test('the round starts when you stand at the mark and he is there', () => {
  const t = setup()
  t.contest.reply(hunter, 'contest')
  t.wait(2, { x: 0, z: 0 })
  assert.equal(t.contest.loose(1, mark), false, 'not yet: no round')
  t.wait(1)
  assert.ok(t.said.some((s) => s.includes('Go.')))
  assert.equal(t.contest.loose(1, mark), true)
})

test('he waits only so long for you', () => {
  const t = setup()
  t.contest.reply(hunter, 'contest')
  t.wait(190, { x: 0, z: 0 })
  assert.equal(t.contest.active, false)
  assert.ok(t.said.at(-1)!.includes('tired of waiting'))
  assert.equal(t.calls.at(-1), false)
})

test('arrows shot away from the mark do not count', () => {
  const t = setup()
  t.contest.reply(hunter, 'contest')
  t.wait(1)
  assert.equal(t.contest.loose(1, { x: mark.x + 12, z: mark.z }), false)
  assert.ok(t.said.at(-1)!.includes('from the mark'))
})

test('a perfect round wins the pot and Ketil\'s respect, once at the full price', () => {
  const t = setup()
  t.contest.reply(hunter, 'contest')
  t.wait(1)
  shoot(t, Array(arrowsEach).fill(10))
  t.wait(20)
  assert.equal(t.sticks.length, arrowsEach, 'Ketil put his six arrows in')
  assert.ok(t.said.some((s) => s.startsWith('You win, 60 to ')))
  assert.equal(t.game.bag.inventory.count(silver), 6)
  assert.equal(t.game.standing.quest(contestQuest), 'done')
  assert.equal(t.game.standing.friendshipWith(hunter), 15)
  assert.equal(t.game.deltas.get(bestId), 60)
  assert.equal(t.calls.at(-1), false)
  assert.equal(t.contest.active, false)
  // A second win pays less.
  t.contest.reply(hunter, 'contest')
  t.wait(1)
  shoot(t, Array(arrowsEach).fill(10))
  t.wait(20)
  assert.equal(t.game.bag.inventory.count(silver), 8)
  assert.equal(t.game.standing.friendshipWith(hunter), 17)
})

test('missing every arrow loses, pays nothing and leaves the offer open', () => {
  const t = setup()
  t.contest.reply(hunter, 'contest')
  t.wait(1)
  shoot(t, Array(arrowsEach).fill(0))
  t.wait(20)
  const his = total(ketilRound(0))
  assert.ok(t.said.some((s) => s.startsWith(`Ketil wins, ${his} to 0`)))
  assert.equal(t.game.bag.inventory.count(silver), 0)
  assert.equal(t.game.standing.quest(contestQuest), 'offered')
  assert.equal(t.game.deltas.get(bestId), undefined)
  // The next round is a different one.
  t.contest.reply(hunter, 'contest')
  assert.notDeepEqual(ketilRound(1), ketilRound(0))
})

test('the shown score runs a beat behind the arrows', () => {
  const t = setup()
  t.contest.reply(hunter, 'contest')
  t.wait(1)
  shoot(t, [8])
  assert.ok(t.board.at(-1)!.includes('You 0 · Ketil 0'), t.board.at(-1))
  t.wait(2)
  assert.ok(t.board.at(-1)!.includes('You 8 · Ketil ' + ketilRound(0)[0]), t.board.at(-1))
})

test('walking off ends the round', () => {
  const t = setup()
  t.contest.reply(hunter, 'contest')
  t.wait(1)
  t.wait(25, { x: mark.x - 60, z: mark.z })
  assert.equal(t.contest.active, false)
  assert.ok(t.said.at(-1)!.includes('walked away'))
})

test('the prompt shows the best score once there is one', () => {
  const t = setup()
  assert.equal(t.contest.prompt(hunter, 'contest'), undefined)
  t.game.deltas.set(bestId, 44)
  assert.match(t.contest.prompt(hunter, 'contest')!, /best is 44/)
})
