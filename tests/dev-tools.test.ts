import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor, flightSpeeds, type Command } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { Sparring, raiderTiming, type Opponent, type SparEvent } from '../src/combat/sparring.ts'
import {
  befriendAll,
  meetEveryone,
  defenceOf,
  destinations,
  devEnabled,
  finishLonghouse,
  giveItem,
  giveSilver,
  itemList,
  makeHersir,
  ownEverything,
  paces,
  skipTime,
  toMarketDay,
  toWinterIce,
} from '../src/dev/tools.ts'
import { hunt } from '../src/world/hunt.ts'
import { improvements, owns } from '../src/economy/improvements.ts'
import { feasts, hallBuilt, isHersir } from '../src/economy/longhouse.ts'
import { fairOpen } from '../src/npc/fair-time.ts'
import { iceOn } from '../src/seafaring/ice.ts'
import { newGame } from '../src/save/session.ts'
import { deck, spawn } from '../src/world/course.ts'
import { createLand } from '../src/world/cove.ts'
import { hasHolding } from '../src/world/holding-state.ts'
import { residents } from '../src/world/roster.ts'

await RAPIER.init()
const silver = 'northbound:silver-penny'

test('the tools are offered in a dev build, a Codespace or with ?dev', () => {
  assert.equal(devEnabled(true, ''), true)
  assert.equal(devEnabled(false, ''), false)
  assert.equal(devEnabled(false, '?dev'), true)
  assert.equal(devEnabled(false, '?a=1&dev=1'), true)
  assert.equal(devEnabled(false, '?developer'), false)
  assert.equal(devEnabled(false, '', 'some-name-4173.app.github.dev'), true)
  assert.equal(devEnabled(false, '', 'app.github.dev.example.com'), false)
  assert.equal(devEnabled(false, '', 'localhost'), false)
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

test('one can go straight to a market day and to the winter ice', () => {
  const game = newGame()
  for (let i = 0; i < 12; i++) {
    const before = game.clock.state.seconds
    assert.match(toMarketDay(game), /four stalls/)
    assert.ok(fairOpen(game.clock.state.seconds))
    assert.ok(game.clock.state.seconds > before)
    const there = game.clock.state.seconds
    toMarketDay(game)
    assert.equal(game.clock.state.seconds, there, 'an open market is not skipped')
    skipTime(game, 86400)
  }
  assert.match(toWinterIce(game), /sledge/)
  assert.equal(iceOn(game.clock.state.seconds), 'firm')
  assert.match(toWinterIce(game), /already/)
})

test('befriend all raises everyone and lowers no one', () => {
  const game = newGame()
  const first = residents[0]!.id
  game.standing.apply(first, { kind: 'friendship', delta: 90 - game.standing.friendshipWith(first) })
  befriendAll(game)
  for (const r of residents) assert.ok(game.standing.friendshipWith(r.id) >= 60, r.id)
  assert.equal(game.standing.friendshipWith(first), 90)
})

test('meet everyone marks every resident met', () => {
  const game = newGame()
  assert.match(meetEveryone(game), new RegExp(`all ${residents.length} people`))
  for (const r of residents) assert.ok(game.standing.has('met:' + r.id), r.id)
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

test('speed runs from ordinary to ten times', () => {
  assert.equal(paces[0], 1)
  assert.ok(paces.includes(5) && Math.max(...paces) >= 10)
})

test('walking and flying go faster by the chosen pace', () => {
  const top = (scale: number) => {
    const m = new Motor()
    m.reset(spawn, deck)
    let fastest = 0
    for (let i = 0; i < 120; i++) {
      m.step(STEP, { ...fly(0, 1, 0), speedScale: scale })
      fastest = Math.max(fastest, m.current.speed)
    }
    m.dispose()
    return fastest
  }
  const ordinary = top(1)
  assert.ok(top(3) > 2.5 * ordinary, `${top(3)} against ${ordinary}`)
  const m = new Motor()
  m.reset(spawn, deck)
  m.setFlying(true)
  for (let i = 0; i < 30; i++) m.step(STEP, { ...fly(0, 0, 1), speedScale: 2 })
  assert.ok(Math.abs(m.current.y - (deck + 0.015 + 2 * flightSpeeds.jog * 30 * STEP)) < 0.01)
  m.dispose()
})

test('immortality holds a guard up only when the player has none', () => {
  assert.equal(defenceOf({ up: false, parrying: false }, false), 'none')
  assert.equal(defenceOf({ up: false, parrying: false }, true), 'up')
  assert.equal(defenceOf({ up: true, parrying: true }, true), 'parry')
  assert.equal(defenceOf({ up: true, parrying: false }, false), 'up')
})

test('an immortal hunter is never wounded by the bear', () => {
  const land = createLand()
  const h = hunt(newGame(), land.height, land)
  const p = { x: -11, z: 139, speed: 0 }
  const events: string[] = []
  const stance = defenceOf({ up: false, parrying: false }, true)
  for (let i = 0; i < 720; i++) {
    const event = h.step(1 / 60, p, stance === 'up' ? 'guard' : stance)
    if (event) events.push(event)
  }
  assert.ok(events.length > 0 && events.every((e) => e === 'block'), events.join())
})

test('the outlaw cannot touch an untouchable player, even from behind', () => {
  const s = new Sparring({ x: 0, z: 0, yaw: 0 }, raiderTiming, () => 0)
  const who: Opponent = { x: 0, z: -1.5, armed: true, strikes: false, striking: false, yaw: 0, untouchable: true }
  const events: SparEvent['kind'][] = []
  for (let t = 0; t < 20; t += 1 / 30) for (const e of s.update(1 / 30, who)) events.push(e.kind)
  assert.ok(events.includes('guarded'))
  assert.ok(!events.includes('touch-player') && !events.includes('parried'))
  assert.equal(s.score.partner, 0)
})
