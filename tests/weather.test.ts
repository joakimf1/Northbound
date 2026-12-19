import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../src/simulation/calendar.ts'
import {
  biteFactor, galeOn, odds, ottarOnWeather, outlookOn, patternOn, patterns, skyAbove,
  weatherAt, weatherNote,
} from '../src/simulation/weather.ts'
import { fjordCrossing, galeSchedule } from '../src/seafaring/fjord-crossing.ts'
import { ferryStops } from '../src/seafaring/crossing-layout.ts'
import { fishingReply, fishingTrip } from '../src/seafaring/fishing.ts'
import { sailingTrip } from '../src/seafaring/sailing-trip.ts'
import { journal } from '../src/npc/journal.ts'
import { landGrid } from '../src/world/cove.ts'

const HOUR = 3600
const days = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i)
const firstStorm = days(1, 400).find((d) => patternOn(d) === 'storm')!
const stormHour = (day: number) => {
  for (let h = 0; h < 24; h++) if (weatherAt(day * SECONDS_PER_DAY + h * HOUR).gale) return h
  throw new Error('no gale')
}

test('weather is a pure function of the clock and the first day is fair', () => {
  assert.equal(patternOn(0), 'fair')
  for (let h = 0; h < 24; h++) assert.equal(weatherAt(h * HOUR).gale, false)
  for (const s of [0, 12345, 9 * SECONDS_PER_DAY + 77, 200 * SECONDS_PER_DAY])
    assert.deepEqual(weatherAt(s), weatherAt(s))
})

test('every pattern occurs and the seasons keep their character', () => {
  const tally = (season: string) => {
    const count = Object.fromEntries(patterns.map((p) => [p, 0])) as Record<string, number>
    for (const d of days(1, 1201)) if (dateOf(d * SECONDS_PER_DAY + 1).season === season) count[patternOn(d)]!++
    return count
  }
  const summer = tally('summer')
  const autumn = tally('autumn')
  for (const p of patterns) assert.ok(summer[p]! + autumn[p]! > 0, p)
  assert.ok(summer.fair! > autumn.fair!, 'summer is fairer than autumn')
  assert.ok(autumn.storm! > summer.storm!, 'autumn has more gales than summer')
  assert.ok(autumn.wet! > summer.wet!)
  // Odds are only weights; check they are all positive.
  for (const season of Object.values(odds)) for (const p of patterns) assert.ok(season[p] > 0)
})

test('rain falls as snow in winter and on the heights', () => {
  for (const d of days(1, 1201)) {
    const seconds = d * SECONDS_PER_DAY + 12 * HOUR
    const now = weatherAt(seconds)
    if (dateOf(seconds).season === 'winter') assert.notEqual(now.sky, 'Rain')
    if (now.sky === 'Rain') assert.equal(skyAbove(seconds, 120), 'Snow')
    if (!now.wet) assert.equal(skyAbove(seconds, 120), now.sky)
  }
})

test('a storm day names its gale hours and they match the hourly weather', () => {
  const gale = galeOn(firstStorm)!
  assert.ok(gale)
  assert.match(outlookOn(firstStorm), /^a gale from \d\d:00 to \d\d:00$/)
  const from = Number(gale.from.slice(0, 2))
  const to = Number(gale.to.slice(0, 2)) || 24
  for (let h = 0; h < 24; h++)
    assert.equal(weatherAt(firstStorm * SECONDS_PER_DAY + h * HOUR).gale, h >= from && h < to, `hour ${h}`)
  assert.equal(galeOn(0), undefined)
})

test('the journal and Ottar tell the weather', () => {
  const game = newGame()
  game.clock.state.seconds = (firstStorm - 1) * SECONDS_PER_DAY + 10 * HOUR
  assert.match(weatherNote(game.clock.state.seconds), / · Tomorrow a gale from /)
  assert.equal(journal(game).weather, weatherNote(game.clock.state.seconds))
  assert.match(fishingReply(game, 'ravnhavn:npc/fisherman', 'weather')!, /Keep your boat tied/)
  game.clock.state.seconds = firstStorm * SECONDS_PER_DAY + stormHour(firstStorm) * HOUR + 60
  assert.match(ottarOnWeather(game.clock.state.seconds), /Nobody crosses the fjord/)
  assert.match(weatherNote(game.clock.state.seconds), /^Gale · /)
})

test('rain and grey skies bring quicker bites', () => {
  const wet = weatherAt(days(1, 400).map((d) => d * SECONDS_PER_DAY + 12 * HOUR).find((s) => weatherAt(s).wet)!)
  assert.equal(biteFactor(wet), 0.75)
  assert.equal(biteFactor(weatherAt(12 * HOUR)), 1)
})

test('in a gale the ferry stays at its berth and nobody may board', () => {
  const game = newGame()
  const start = firstStorm * SECONDS_PER_DAY + stormHour(firstStorm) * HOUR
  // An hour of world time into the gale is two minutes of play.
  game.clock.state.seconds = start + HOUR
  game.playSeconds = 5000
  const held = galeSchedule(game.playSeconds, game.clock.state.seconds, game.clock.rate)
  assert.notEqual(held.port, undefined)
  assert.equal(held.waiting, Infinity)
  // The berth does not change while the gale lasts.
  const later = galeSchedule(game.playSeconds + 60, game.clock.state.seconds + 60 * game.clock.rate, game.clock.rate)
  assert.equal(later.port, held.port)
  const ferry = fjordCrossing(game)
  const pier = { ...ferryStops[held.port!].landing, grounded: true }
  assert.match(ferry.interact(pier)!, /No crossings in a gale/)
  assert.match(ferry.prompt(pier)!, /No crossings in the gale/)
  // Outside the gale the timetable is the ordinary one.
  game.clock.state.seconds = 12 * HOUR
  assert.notEqual(ferry.prompt(pier), 'Ferry · No crossings in the gale')
})

test('a crossing under way when the gale rises finishes its leg', () => {
  const start = firstStorm * SECONDS_PER_DAY + stormHour(firstStorm) * HOUR
  const rate = newGame().clock.rate
  // Find a play time whose schedule at the gale's start was mid-crossing.
  for (let play = 100; play < 300; play += 1) {
    const atStart = galeSchedule(play, start, rate)
    if (atStart.port !== undefined) continue
    // A moment later it is still on its way, and half a minute later at a berth.
    assert.equal(galeSchedule(play + 1, start + rate, rate).port, undefined)
    assert.notEqual(galeSchedule(play + 30, start + 30 * rate, rate).port, undefined)
    return
  }
  assert.fail('no mid-crossing start found')
})

test('the skiff and the sailboat stay tied in a gale', () => {
  const game = newGame()
  game.clock.state.seconds = firstStorm * SECONDS_PER_DAY + stormHour(firstStorm) * HOUR + 60
  const trip = fishingTrip(game, landGrid().height)
  assert.match(trip.interact()!, /stays tied up in a gale/)
  assert.equal(trip.aboard, false)
  assert.equal(trip.prompt(), 'Skiff tied up · Gale')
  const sail = sailingTrip(game, landGrid().height)
  assert.match(sail.interact()!, /stays tied up/)
  assert.equal(sail.aboard, false)
})
