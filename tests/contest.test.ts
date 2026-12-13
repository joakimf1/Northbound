import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { rings, score } from '../src/combat/archery.ts'
import {
  Contest,
  arrowsEach,
  ketilRound,
  outcome,
  prizeFor,
  ringShare,
  total,
} from '../src/combat/contest.ts'

test('Ketil shoots six arrows, always the same for the same round', () => {
  const a = ketilRound(3)
  assert.equal(a.length, arrowsEach)
  assert.deepEqual(ketilRound(3), a)
  assert.notDeepEqual(ketilRound(4), a)
  for (const s of a) assert.ok(rings.some((r) => r.score === s), 'a ring score')
})

test('Ketil is good but beatable: about 37 of 60, never a perfect round', () => {
  let sum = 0
  let best = 0
  let worst = 99
  const rounds = 4000
  for (let i = 0; i < rounds; i++) {
    const t = total(ketilRound(i))
    sum += t
    best = Math.max(best, t)
    worst = Math.min(worst, t)
  }
  const mean = sum / rounds
  assert.ok(mean > 34 && mean < 40, `mean ${mean}`)
  assert.ok(best < 60 && best >= 50, `best ${best}`)
  assert.ok(worst < 26, `worst ${worst}`)
})

test('the first rounds are not a walkover either way', () => {
  const firsts = Array.from({ length: 8 }, (_, i) => total(ketilRound(i)))
  assert.ok(Math.min(...firsts) >= 20 && Math.max(...firsts) <= 56, firsts.join())
})

test('an arrow of a given score sits in its own ring', () => {
  for (const { score: points } of rings) {
    const share = ringShare(points)
    assert.equal(score(share, 1), points, `score ${points} at ${share}`)
    assert.ok(share > 0 && share <= 1)
  }
})

test('a round: the player shoots, Ketil answers each arrow, six in all', () => {
  const round = new Contest()
  round.begin(0)
  assert.equal(round.phase, 'waiting')
  // Nothing counts until both are at the range.
  assert.equal(round.loose(1), false)
  round.ready()
  assert.equal(round.left, arrowsEach)
  const his = ketilRound(0)
  for (let i = 0; i < arrowsEach; i++) {
    assert.equal(round.loose(i + 1), true)
    assert.equal(round.left, arrowsEach - i - 1)
  }
  // A seventh does not count.
  assert.equal(round.loose(99), false)
  assert.equal(round.land(99, 10), undefined)
  for (let i = 0; i < arrowsEach; i++) {
    assert.equal(round.finished, false)
    assert.equal(round.land(i + 1, 6), his[i])
  }
  assert.equal(round.finished, true)
  assert.deepEqual(round.mine, Array(arrowsEach).fill(6))
  assert.deepEqual(round.his, his)
  assert.equal(round.result, outcome(round.mine, his))
})

test('arrows that land out of order still count once each', () => {
  const round = new Contest()
  round.begin(1)
  round.ready()
  for (const id of [5, 6, 7]) round.loose(id)
  assert.notEqual(round.land(7, 4), undefined)
  assert.equal(round.land(7, 4), undefined)
  assert.equal(round.mine.length, 1)
})

test('a lost arrow scores nothing but still uses one of the six', () => {
  const round = new Contest()
  round.begin(2)
  round.ready()
  for (let i = 1; i <= arrowsEach; i++) round.loose(i)
  for (let i = 1; i <= arrowsEach; i++) round.land(i, 0)
  assert.equal(total(round.mine), 0)
  assert.equal(round.result, 'lose')
})

test('winning the first time pays most; later wins pay a little; losing nothing', () => {
  assert.deepEqual(prizeFor('win', false), { silver: 6, friendship: 15, done: true })
  assert.deepEqual(prizeFor('win', true), { silver: 2, friendship: 2, done: false })
  assert.deepEqual(prizeFor('lose', false), { silver: 0, friendship: 0, done: false })
  assert.deepEqual(prizeFor('draw', true), { silver: 0, friendship: 0, done: false })
})

test('a tie is a draw', () => {
  assert.equal(outcome([10, 8], [8, 10]), 'draw')
  assert.equal(outcome([10, 10], [8, 10]), 'win')
})

test('cancelling stops a round', () => {
  const round = new Contest()
  round.begin(5)
  round.ready()
  round.loose(1)
  round.cancel()
  assert.equal(round.phase, 'off')
  assert.equal(round.left, 0)
  assert.equal(round.land(1, 10), undefined)
})
