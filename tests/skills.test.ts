import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Bow } from '../src/combat/archery.ts'
import { tradeView } from '../src/economy/trade.ts'
import { goods } from '../src/economy/traders.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import {
  SKILLS,
  biteWindow,
  castRest,
  drawTime,
  experience,
  extraYield,
  onImprove,
  practice,
  rank,
  rankOf,
  skillViews,
  titleOf,
} from '../src/simulation/skills.ts'

test('rank rises quickly at first, levels off and never reaches 1', () => {
  for (const s of SKILLS) {
    assert.equal(rankOf(s, 0), 0)
    const a = rankOf(s, 10), b = rankOf(s, 20), c = rankOf(s, 100)
    assert.ok(a > 0 && b > a && c > b && c < 1)
    assert.ok(b - a < a, 'diminishing returns')
  }
  assert.equal(titleOf(0), 'Novice')
  assert.equal(titleOf(0.5), 'Skilled')
  assert.equal(titleOf(0.99), 'Master')
})

test('practice persists through a save and announces each new title once', () => {
  const game = newGame()
  const heard: string[] = []
  const stop = onImprove((skill, title) => heard.push(skill + ':' + title))
  assert.equal(practice(game, 'fishing', 0), undefined)
  let titles = 0
  for (let i = 0; i < 20; i++) if (practice(game, 'fishing', 1)) titles++
  stop()
  assert.equal(heard.length, titles)
  assert.ok(heard[0] === 'fishing:Able')
  assert.equal(experience(game).fishing, 20)
  const restored = newGame()
  load(restored, snapshot(game, { position: [0, 3, 28], facing: 0 }, 'manual-1', 'Skills'))
  assert.equal(experience(restored).fishing, 20)
  assert.equal(skillViews(restored).find((v) => v.skill === 'fishing')!.title, titleOf(rank(game, 'fishing')))
  restored.deltas.set('ravnhavn:player/skills', { fishing: 'lots', trade: -5 })
  assert.deepEqual(experience(restored), { fishing: 0, trade: 0, farming: 0, archery: 0 })
})

test('skills have small, readable effects', () => {
  const game = newGame()
  const fresh = { bite: biteWindow(game), rest: castRest(game), draw: drawTime(game) }
  const salt = () => tradeView(game, 'ravnhavn:npc/merchant')!.buy.find((o) => o.item === goods.salt)!.price
  const before = salt()
  assert.equal(extraYield(game), 0)
  practice(game, 'fishing', 100)
  practice(game, 'archery', 200)
  practice(game, 'farming', 6)
  practice(game, 'trade', 300)
  assert.ok(biteWindow(game) > fresh.bite && biteWindow(game) <= 4.2)
  assert.ok(castRest(game) < fresh.rest && castRest(game) >= 4.95)
  assert.ok(drawTime(game) < fresh.draw && drawTime(game) >= 0.595)
  assert.equal(extraYield(game), 1)
  assert.ok(salt() < before)
  const bow = new Bow()
  bow.drawSeconds = drawTime(game)
  assert.ok(bow.drawSeconds < 0.85)
})
