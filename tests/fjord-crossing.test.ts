import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { silver } from '../src/npc/market-job.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import {
  crossingSchedule, fare, ferryPose, fjordCrossing, freightId, freightOrigin,
} from '../src/seafaring/fjord-crossing.ts'
import { withEastDeck } from '../src/seafaring/east-landing-view.ts'
import {
  eastPier, eastSailingBerth, eastSailingLanding, ferryStops, hitsEastPier,
} from '../src/seafaring/crossing-layout.ts'
import { sailingBoatId, sailingTrip } from '../src/seafaring/sailing-trip.ts'
import { createLand, landGrid } from '../src/world/cove.ts'

const home = { ...ferryStops[0].landing, grounded: true }
const east = { ...ferryStops[1].landing, grounded: true }

test('charges once for a ferry trip and reloads the passenger before delivery', () => {
  const game = newGame()
  const ferry = fjordCrossing(game)
  assert.match(ferry.interact(home)!, /costs/)
  assert.match(ferry.work(home)!, /Freight for East Landing/)
  assert.equal(ferry.work(home), undefined)
  assert.equal(game.bag.inventory.count(silver), 2)
  assert.equal(ferry.interact(home), undefined)
  assert.equal(ferry.prompt(home), '[F] Step ashore', 'while she still lies at the pier')
  assert.equal(game.bag.inventory.count(silver), 2 - fare)
  game.playSeconds = 20
  assert.equal(ferry.interact(home), undefined)
  ferry.save()

  const resumed = newGame()
  load(resumed, snapshot(game, undefined, 'manual-1', 'Crossing'))
  const inbound = fjordCrossing(resumed)
  inbound.restore()
  assert.equal(inbound.aboard, true)
  assert.deepEqual(inbound.sample(1), ferry.sample(1))
  assert.equal(resumed.bag.inventory.count(silver), 1)
  resumed.playSeconds = 26
  assert.match(inbound.prompt(home), /Step ashore/)
  assert.equal(inbound.interact(home), undefined)
  assert.equal(inbound.aboard, false)
  assert.match(inbound.work(east)!, /6 silver/)
  assert.equal(inbound.work(east), undefined)
  assert.equal(resumed.standing.quest(freightId), 'done')
  assert.equal(resumed.bag.inventory.count(silver), 7)
  assert.equal(inbound.interact(east), undefined)
  assert.equal(inbound.aboard, true)
  resumed.playSeconds = 52
  assert.equal(inbound.interact(east), undefined)
  assert.equal(inbound.aboard, false)
})

test('the ferry runs continuously and its hull clears the shoreline and piers', () => {
  const { height } = landGrid()
  assert.equal(crossingSchedule(0).port, 0)
  assert.equal(crossingSchedule(15).port, undefined)
  assert.equal(crossingSchedule(26).port, 1)
  assert.equal(crossingSchedule(41).port, undefined)
  assert.equal(crossingSchedule(52).port, 0)
  for (let i = 0; i <= 200; i++) {
    const { x, z, yaw } = ferryPose(i / 200)
    for (const [along, width] of [[-2.56, 0], [-1.65, 0.6], [0, 0.97], [1.65, 0.6], [2.56, 0]] as const) {
      for (const across of [-width, 0, width]) {
        const px = x + across * Math.cos(yaw) + along * Math.sin(yaw)
        const pz = z - across * Math.sin(yaw) + along * Math.cos(yaw)
        assert.ok(height(px, pz) < -0.42)
        assert.equal(hitsEastPier(px, pz), false)
        assert.ok(Math.abs(px) > 1.47 || pz < -6.42)
      }
    }
  }
})

test('self-sailed freight pays at the same pier and the moored boat stays there after a save', () => {
  const { height } = landGrid()
  const game = newGame()
  fjordCrossing(game).work(home)
  const sailing = sailingTrip(game, height)
  const run = (ticks: number, pull = 0, steer = 0) => {
    for (let i = 0; i < ticks; i++) sailing.step(STEP, pull, steer, 1.25)
  }
  const reach = (pred: (at: ReturnType<typeof sailing.sample>) => boolean, pull = 0, steer = 0) => {
    for (let i = 0; i < 2400 && !pred(sailing.sample(1)); i++) run(1, pull, steer)
    assert.ok(pred(sailing.sample(1)), JSON.stringify(sailing.sample(1)))
  }

  sailing.interact()
  sailing.toggleSail()
  reach((at) => at.z < -28.3)
  sailing.toggleSail()
  run(180)
  reach((at) => at.yaw <= -Math.PI / 2, 0, 1)
  reach((at) => at.x >= 18.2, 1)
  run(180)
  reach((at) => at.yaw >= 0, 0, -1)
  reach((at) => at.z >= eastSailingBerth.z - 0.8, -1)
  run(180)
  sailing.interact()
  assert.deepEqual(sailing.landing, eastSailingLanding)
  assert.equal(sailing.aboard, false)
  sailing.save()
  const reloaded = newGame()
  load(reloaded, snapshot(game, undefined, 'manual-1', 'East Landing'))
  const moored = sailingTrip(reloaded, height)
  moored.restore(reloaded.deltas.get(sailingBoatId))
  assert.deepEqual(moored.sample(1), eastSailingBerth)
  assert.equal(moored.canApproach({ ...eastSailingLanding, grounded: true }), true)
  assert.match(fjordCrossing(reloaded).work(east)!, /6 silver/)
  assert.equal(reloaded.bag.inventory.count(silver), 8)
})

test('a player can walk from the disembark point to the shore along the east deck', async () => {
  await RAPIER.init()
  const motor = new Motor(withEastDeck(createLand()))
  try {
    motor.reset(east, eastPier.y)
    for (let i = 0; i < 260; i++) motor.step(STEP, { x: 0, z: 1, jump: false, pace: 'jog' })
    assert.ok(motor.current.z > eastPier.north, JSON.stringify(motor.current))
    assert.ok(motor.current.y > 0.3)
    assert.equal(motor.current.grounded, true)
  } finally {
    motor.dispose()
  }
})

test('K at the East Landing pier trades with the harbour once no freight is due', () => {
  const game = newGame()
  let opened = 0
  const ferry = fjordCrossing(game, () => (opened++, true))
  assert.match(ferry.prompt(east), /\[K\] Trade/)
  assert.equal(ferry.work(east), '')
  assert.equal(opened, 1)
  ferry.work(home)
  assert.match(ferry.prompt(east), /\[K\] Deliver freight/)
  assert.match(ferry.work(east)!, /6 silver/)
  assert.equal(opened, 1)
  assert.equal(fjordCrossing(game).work(east), undefined, 'no trade without the panel')
})

test('freight runs once a day, alternating direction, and old saves still deliver east', () => {
  const game = newGame()
  const ferry = fjordCrossing(game)
  assert.match(ferry.prompt(home), /Freight job/)
  assert.doesNotMatch(ferry.prompt(east), /freight/i)
  ferry.work(home)
  assert.match(ferry.work(east)!, /Freight delivered/)
  assert.equal(ferry.work(home), undefined, 'one job a day')
  assert.doesNotMatch(ferry.prompt(home), /freight/i)
  game.clock.state.seconds += SECONDS_PER_DAY
  assert.equal(freightOrigin(Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)), 1)
  assert.match(ferry.prompt(east), /Freight job/)
  assert.match(ferry.work(east)!, /Freight for Ravnhavn/)
  assert.match(ferry.prompt(home), /Deliver freight/)
  assert.match(ferry.work(home)!, /Freight delivered/)
  assert.equal(game.bag.inventory.count(silver), 16)

  const old = newGame()
  old.standing.apply('ravnhavn:npc/ferryman', { kind: 'quest', id: freightId, state: 'active' })
  old.clock.state.seconds += SECONDS_PER_DAY
  assert.equal(fjordCrossing(old).work(home), undefined)
  assert.match(fjordCrossing(old).work(east)!, /6 silver/)
})
