import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor, flightSpeeds, type Command } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import {
  befriendAll,
  destinations,
  devEnabled,
  finishLonghouse,
  giveItem,
  giveSilver,
  itemList,
  makeHersir,
  ownEverything,
  skipTime,
} from '../src/dev/tools.ts'
import { improvements, owns } from '../src/economy/improvements.ts'
import { feasts, hallBuilt, isHersir } from '../src/economy/longhouse.ts'
import { newGame } from '../src/save/session.ts'
import { deck, spawn } from '../src/world/course.ts'
import { createLand } from '../src/world/cove.ts'
import { hasHolding } from '../src/world/holding-state.ts'
import { residents } from '../src/world/roster.ts'

await RAPIER.init()
const silver = 'northbound:silver-penny'

test('the tools are offered in a dev build or with ?dev', () => {
  assert.equal(devEnabled(true, ''), true)
  assert.equal(devEnabled(false, ''), false)
  assert.equal(devEnabled(false, '?dev'), true)
  assert.equal(devEnabled(false, '?a=1&dev=1'), true)
  assert.equal(devEnabled(false, '?developer'), false)
})

test('silver and items go in the bag as far as it has room', () => {
  const game = newGame()
  const before = game.bag.inventory.count(silver)
  assert.match(giveSilver(game, 1000), /1000/)
  assert.equal(game.bag.inventory.count(silver), before + 1000)
  assert.match(giveItem(game, 'northbound:nothing', 1), /No such item/)
  assert.match(giveItem(game, silver, 0), /at least one/)
  assert.match(giveItem(game, silver, 1.5), /at least one/)
  // A full bag says what did not fit and keeps what it could.
  const list = itemList()
  const one = list.find((i) => i.id === 'northbound:fresh-cod')!
  const said = giveItem(game, one.id, 1_000_000)
  assert.match(said, /no room for/)
  assert.ok(game.bag.inventory.count(one.id) > 0)
  assert.match(giveItem(game, one.id, 1_000_000), /No room/)
})

test('the item list is every item, by name', () => {
  const list = itemList()
  assert.ok(list.some((i) => i.id === silver))
  assert.equal(new Set(list.map((i) => i.id)).size, list.length)
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1]!.name.localeCompare(list[i]!.name) <= 0)
})

test('time only runs forward', () => {
  const game = newGame()
  const t = game.clock.state.seconds
  assert.equal(skipTime(game, 3600), '1 hour later.')
  assert.equal(skipTime(game, 6 * 3600), '6 hours later.')
  assert.equal(game.clock.state.seconds, t + 7 * 3600)
  assert.match(skipTime(game, 86400 * 2), /2 days later/)
  assert.equal(skipTime(game, -5), 'Time only runs forward.')
  assert.equal(skipTime(game, Number.NaN), 'Time only runs forward.')
})

test('befriend all raises everyone and lowers no one', () => {
  const game = newGame()
  const first = residents[0]!.id
  game.standing.apply(first, { kind: 'friendship', delta: 90 - game.standing.friendshipWith(first) })
  befriendAll(game)
  for (const r of residents) assert.ok(game.standing.friendshipWith(r.id) >= 60, r.id)
  assert.equal(game.standing.friendshipWith(first), 90)
})

test('property, the longhouse and the oath', () => {
  const game = newGame()
  ownEverything(game)
  assert.ok(hasHolding(game))
  for (const i of improvements.filter((i) => !i.seasonal)) assert.ok(owns(game, i.id), i.id)
  assert.equal(game.standing.quest('ravnhavn:quest/missing-boat'), 'done')
  assert.ok(!hallBuilt(game))
  finishLonghouse(game)
  assert.ok(hallBuilt(game))
  assert.ok(!isHersir(game))
  makeHersir(game)
  assert.ok(isHersir(game))
  assert.ok(feasts(game).yule >= 1)
  // Running it twice changes nothing more.
  makeHersir(game)
  assert.ok(isHersir(game) && hallBuilt(game))
})

test('every destination is a place', () => {
  assert.equal(new Set(destinations.map((d) => d.id)).size, destinations.length)
  for (const d of destinations) {
    assert.ok(d.name, d.id)
    for (const n of [d.x, d.z, d.yaw, d.pitch]) assert.ok(Number.isFinite(n), d.id)
  }
})

const fly = (x: number, z: number, rise: number, pace: Command['pace'] = 'jog'): Command => ({ x, z, rise, pace, jump: false })

test('flight rises, moves at flight speed and lands on the deck', () => {
  const m = new Motor()
  m.reset(spawn, deck)
  m.setFlying(true)
  assert.ok(m.flying)
  for (let i = 0; i < 60; i++) m.step(STEP, fly(0, 0, 1))
  assert.ok(Math.abs(m.current.y - (deck + 0.015 + flightSpeeds.jog * 60 * STEP)) < 0.01, 'y ' + m.current.y)
  const z = m.current.z
  for (let i = 0; i < 30; i++) m.step(STEP, fly(0, -1, 0, 'sprint'))
  assert.ok(Math.abs(z - m.current.z - flightSpeeds.sprint * 30 * STEP) < 0.01)
  assert.equal(m.current.speed, 0)
  // Never past the edge of the course.
  for (let i = 0; i < 600; i++) m.step(STEP, fly(0, -1, 0, 'sprint'))
  assert.ok(m.current.z >= -148)
  m.setFlying(false)
  assert.ok(!m.flying)
  m.reset(spawn, m.current.y)
  m.setFlying(true)
  m.setFlying(false)
  for (let i = 0; i < 400 && !(m.current.grounded && m.current.y < deck + 0.1); i++) m.step(STEP, fly(0, 0, 0))
  assert.ok(Math.abs(m.current.y - deck - 0.015) < 0.05, 'landed at ' + m.current.y)
  m.dispose()
})

test('landing from under the ground comes up onto it', () => {
  const land = createLand()
  const m = new Motor(land)
  const at = { x: 30, z: 60 }
  const ground = land.height(at.x, at.z)
  assert.ok(ground > 1, 'pick a place above the water: ' + ground)
  m.reset(at, ground)
  m.setFlying(true)
  for (let i = 0; i < 600 && m.current.y > -0.4; i++) m.step(STEP, fly(0, 0, -1, 'sprint'))
  assert.ok(m.current.y < ground - 1)
  m.setFlying(false)
  assert.ok(Math.abs(m.current.y - ground) < 0.3, `on ${m.current.y}, ground ${ground}`)
  m.dispose()
})
