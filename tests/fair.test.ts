import assert from 'node:assert/strict'
import test from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { Motor } from '../src/character/motor.ts'
import { fairTraders, traders } from '../src/economy/traders.ts'
import { asmundOnFair, fairCall, fairCalledId, fairCounter, fairIdea } from '../src/npc/fair.ts'
import { fairDays, fairDue, fairOn, fairOpen, nextFair } from '../src/npc/fair-time.ts'
import { Village } from '../src/npc/village.ts'
import { newGame } from '../src/save/session.ts'
import { dateOf, SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { patternOn } from '../src/simulation/weather.ts'
import { createLand, hutDistance } from '../src/world/cove.ts'
import { visitors } from '../src/world/fair-folk.ts'
import { counter, fromPitch, pitches, solids } from '../src/world/fair-places.ts'
import { stallPlans } from '../src/world/fair-stalls.ts'
import { Joinery } from '../src/world/joinery.ts'
import { dwellings } from '../src/world/ravnhavn-layout.ts'
import { regionHeight } from '../src/world/region.ts'
import { residents } from '../src/world/roster.ts'
import { soundscape } from '../src/world/soundscape.ts'

const on = (day: number, hour = 12) => (day - 1) * SECONDS_PER_DAY + hour * 3600
type At = { x: number; z: number }
/** Metres from a point to a stall's nearest solid (negative inside it). */
function toStalls(at: At) {
  let least = Infinity
  for (const p of pitches) for (const s of solids(p)) {
    const m = fromPitch(p, s.x, s.z), dx = at.x - m.x, dz = at.z - m.z, c = Math.cos(p.yaw), n = Math.sin(p.yaw)
    const a = Math.abs(dx * c - dz * n) - s.w / 2, b = Math.abs(dx * n + dz * c) - s.d / 2
    least = Math.min(least, a < 0 && b < 0 ? Math.max(a, b) : Math.hypot(Math.max(a, 0), Math.max(b, 0)))
  }
  return least
}
/** The legs a person walks: their round, and out and back to bed. */
function legs({ stops, day = stops.length, bed }: (typeof visitors)[number]['resident']) {
  const pairs = stops.slice(0, day).map((s, i) => [s, stops[(i + 1) % day]!] as const)
  if (bed) for (let i = 0; i < bed; i++) if (i === 0 || i >= day) pairs.push(i === 0 ? [stops[0]!, stops[day]!] : [stops[i]!, stops[i + 1]!])
  return pairs
}
const along = (a: At, b: At) => Array.from({ length: 41 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / 40, z: a.z + ((b.z - a.z) * i) / 40 }))

test('three market days a season, called off only by a storm', () => {
  let held = 0, off = 0
  for (let day = 1; day <= 240; day++) {
    const noon = on(day), due = fairDays.includes(dateOf(noon).dayOfSeason)
    assert.equal(fairDue(noon), due)
    assert.equal(fairOn(noon), due && patternOn(dateOf(noon).dayNumber) !== 'storm')
    assert.equal(fairOpen(noon), fairOn(noon))
    assert.equal(fairOpen(on(day, 8.9)), false)
    assert.equal(fairOpen(on(day, 16.1)), false)
    if (due) fairOn(noon) ? held++ : off++
  }
  assert.equal(held + off, 24)
  assert.ok(held >= 16, `${held} held, ${off} off`)
  assert.equal(fairOpen(on(5)), true, 'the first market is held')
  assert.equal(nextFair(on(1)), on(5, 9))
  assert.equal(nextFair(on(5, 15)), on(5, 9))
  assert.equal(nextFair(on(5, 16.5)), on(15, 9))
})

test('the market is called once, and the journal and Asmund know of it', () => {
  const game = newGame()
  const at = (seconds: number) => ((game.clock.state.seconds = seconds), game)
  assert.equal(fairCall(at(on(4))), undefined)
  assert.match(fairIdea(at(on(4)))!, /^Tomorrow is market day/)
  assert.equal(fairIdea(at(on(3))), undefined)
  assert.equal(fairCall(at(on(5, 8))), undefined)
  assert.match(fairIdea(at(on(5, 8)))!, /from 9:00/)
  assert.match(fairCall(at(on(5, 9)))!, /^Market day\. .* until 16:00\.$/)
  assert.equal(fairCall(at(on(5, 10))), undefined)
  assert.equal(game.deltas.get(fairCalledId), dateOf(on(5)).dayNumber)
  assert.match(fairIdea(at(on(5, 10)))!, /until 16:00/)
  assert.equal(fairIdea(at(on(5, 17))), undefined)
  assert.match(asmundOnFair(on(5)), /^Today!/)
  assert.match(asmundOnFair(on(4)), /^Tomorrow, /)
  assert.match(asmundOnFair(on(6)), /^Day 15 of Spring, /)
  assert.match(asmundOnFair(on(26)), /^Day 5 of Summer, /)
  const gale = Array.from({ length: 40 }, (_, k) => [5, 15, 25].map((d) => k * 30 + d)).flat().find((d) => !fairOn(on(d)))!
  assert.match(fairCall(at(on(gale)))!, /gale has kept the traders away/)
  assert.equal(fairIdea(game), undefined)
  assert.match(asmundOnFair(on(gale)), /should have been today/)
})

test('each counter opens its own trader, only while the market is open', () => {
  const ids = new Set<string>()
  for (const p of pitches) {
    const front = fromPitch(p, 0, counter.z + 1.1), job = fairCounter(on(5), front)
    assert.equal(job?.market, fairTraders[p.id])
    ids.add(job!.market!)
    assert.ok(traders.some((t) => t.id === job!.market && t.port === 'fair'))
    assert.equal(fairCounter(on(5, 17), front), undefined)
    assert.equal(fairCounter(on(6), front), undefined)
    // Nobody else's counter is within reach from here.
    for (const q of pitches) if (q !== p) assert.ok(Math.hypot(front.x - q.x, front.z - q.z) > 3)
  }
  assert.equal(ids.size, 4)
  assert.equal(fairCounter(on(5), { x: 0, z: 10 }), undefined)
})

test('the stalls stand clear of houses, trees and the paths people walk', () => {
  const land = createLand()
  for (const p of pitches) for (const s of solids(p)) for (const ex of [-1, 0, 1]) for (const ez of [-1, 0, 1]) {
    const at = fromPitch(p, s.x + (ex * s.w) / 2, s.z + (ez * s.d) / 2), where = `${p.id} ${at.x.toFixed(1)},${at.z.toFixed(1)}`
    assert.ok(hutDistance(at.x, at.z) > 0.2, where)
    for (const d of dwellings) assert.ok(Math.abs(at.x - d.x) > d.w / 2 || Math.abs(at.z - d.z) > d.d / 2, where + ' in ' + d.id)
    for (const t of land.trees) assert.ok(Math.hypot(at.x - t.x, at.z - t.z) > 0.5, where + ' in a tree')
  }
  for (const r of [...residents, ...visitors.map((v) => v.resident)]) for (const [a, b] of legs(r)) for (const at of along(a, b))
    assert.ok(toStalls(at) > 0.22, `${r.name} at ${at.x.toFixed(2)},${at.z.toFixed(2)}: ${toStalls(at).toFixed(2)}`)
})

test('the visitors come out for the market, walk between the stalls and go in again', () => {
  const folk = visitors.map((v) => v.resident)
  const away = (seconds: number) => { const { hour } = dateOf(seconds); return hour < 8.4 || hour >= 16.2 }
  const town = new Village(folk, regionHeight, undefined, away)
  town.syncSchedule(on(5, 7), true)
  assert.equal(town.bodies().length, 0)
  town.syncSchedule(on(5, 8), true)
  const walked = new Set<string>()
  for (let i = 0; i < 30 * 150; i++) {
    town.step(1 / 30, undefined, on(5, 8.4) + i * 4)
    for (const agent of town.agents) if (agent.walking) walked.add(agent.id)
  }
  assert.equal(town.bodies().length, folk.length)
  for (const v of visitors.slice(0, 4)) {
    const agent = town.get(v.resident.id)!, post = v.resident.stops[0]!
    assert.ok(Math.hypot(agent.current.x - post.x, agent.current.z - post.z) < 0.6, v.resident.name + ' is behind the counter')
  }
  assert.equal(walked.size, folk.length)
  for (let i = 0; i < 30 * 150; i++) town.step(1 / 30, undefined, on(5, 16.2) + i * 4)
  assert.equal(town.bodies().length, 0)
})

test('one cannot walk through a counter, and it is gone with the market', async () => {
  await RAPIER.init()
  const land = createLand(), motor = new Motor(land)
  // From the trail straight at the goods, for four seconds.
  const walkUp = (p: (typeof pitches)[number]) => {
    const from = fromPitch(p, 0.2, 2.3)
    motor.reset(from, land.height(from.x, from.z))
    for (let i = 0; i < 240; i++) motor.step(1 / 60, { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw), pace: 'walk', jump: false })
    const { x, z } = motor.current, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
    return (x - p.x) * s + (z - p.z) * c
  }
  motor.setFair(true)
  for (const p of pitches) {
    const stopped = walkUp(p)
    assert.ok(stopped > counter.z + counter.d / 2 + 0.1 && stopped < 1.6, `${p.id} stopped at ${stopped}`)
  }
  motor.setFair(false)
  assert.ok(walkUp(pitches[0]!) < 0, 'open meadow again')
  // Whoever stands where a stall goes up is moved in front of it.
  const p = pitches[2]!, at = fromPitch(p, 0, counter.z)
  motor.reset(at, land.height(at.x, at.z))
  motor.setFair(true)
  assert.ok(toStalls(motor.current) > 0.3)
})

test('the stalls are finely made close by, plain far off, and finite', () => {
  for (const p of pitches) for (const plain of [false, true]) {
    const j = new Joinery(7, plain)
    stallPlans[p.id](j, () => 0, p.w)
    let triangles = 0
    const box = new T.Box3()
    for (const [, g] of j.build()) {
      triangles += (g.index?.count ?? g.attributes.position!.count) / 3
      for (const name of ['position', 'normal', 'color']) for (const n of g.attributes[name]!.array) assert.ok(Number.isFinite(n), `${p.id} ${name}`)
      g.computeBoundingBox()
      box.union(g.boundingBox!)
    }
    assert.ok(triangles < (plain ? 4500 : 125000), `${p.id} ${plain} ${triangles}`)
    assert.ok(box.max.y < 2.9 && box.max.x - box.min.x < 5.2 && box.max.z - box.min.z < 4.2, `${p.id} ${JSON.stringify(box)}`)
  }
})

test('the talk of the market carries over the village while it is open', () => {
  const quiet = soundscape(-0.8, 1, 26, 11), busy = soundscape(-0.8, 1, 26, 11, true)
  assert.ok(busy.murmur > quiet.murmur + 0.2)
  assert.equal(soundscape(200, 40, 200, 11, true).murmur, soundscape(200, 40, 200, 11).murmur)
})
