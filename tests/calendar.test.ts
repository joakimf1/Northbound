import test from 'node:test'
import assert from 'node:assert/strict'
import {
  WorldClock,
  dateOf,
  daysPerYear,
  formatDate,
  secondsAt,
  sunAt,
  SECONDS_PER_DAY,
} from '../src/simulation/calendar.ts'

const near = (actual: number, expected: number, tolerance = 1e-6) =>
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `${actual} is not within ${tolerance} of ${expected}`,
  )

test('one game day lasts 48 real minutes and the clock can pause', () => {
  const clock = new WorldClock({ seconds: 0 })
  for (let i = 0; i < 48 * 60 * 60; i++) clock.step(1 / 60)
  near(clock.state.seconds, SECONDS_PER_DAY, 1e-3)
  assert.equal(clock.date.dayOfSeason, 2)
  clock.state.timeScale = 0
  clock.step(100)
  near(clock.state.seconds, SECONDS_PER_DAY, 1e-3)
  assert.throws(() => clock.skip(-1), /backwards/)
})

test('a new game starts on the first spring morning', () => {
  const date = new WorldClock().date
  assert.deepEqual(
    [date.year, date.season, date.dayOfSeason, date.hour, date.minute],
    [1, 'spring', 1, 6, 0],
  )
})

test('seasons and years roll over at the configured lengths', () => {
  assert.equal(daysPerYear(), 120)
  const lastSpring = dateOf(
    secondsAt({
      year: 1,
      season: 'spring',
      dayOfSeason: 30,
      hour: 23,
      minute: 59,
    }),
  )
  assert.deepEqual(
    [
      lastSpring.season,
      lastSpring.dayOfSeason,
      lastSpring.hour,
      lastSpring.minute,
    ],
    ['spring', 30, 23, 59],
  )
  const summer = dateOf(
    secondsAt({ year: 1, season: 'spring', dayOfSeason: 30 }) + SECONDS_PER_DAY,
  )
  assert.deepEqual(
    [summer.season, summer.dayOfSeason, summer.dayOfYear],
    ['summer', 1, 31],
  )
  const nextYear = dateOf(120 * SECONDS_PER_DAY)
  assert.deepEqual(
    [nextYear.year, nextYear.season, nextYear.dayOfYear],
    [2, 'spring', 1],
  )
  assert.throws(
    () => secondsAt({ year: 1, season: 'winter', dayOfSeason: 31 }),
    /out of range/,
  )
})

test('dates round-trip through seconds', () => {
  for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
    for (const day of [1, 15, 30]) {
      const seconds = secondsAt({
        year: 3,
        season,
        dayOfSeason: day,
        hour: 17,
        minute: 42,
      })
      const date = dateOf(seconds)
      assert.deepEqual(
        [date.year, date.season, date.dayOfSeason, date.hour, date.minute],
        [3, season, day, 17, 42],
      )
    }
  }
  assert.equal(
    formatDate(
      dateOf(
        secondsAt({
          year: 2,
          season: 'autumn',
          dayOfSeason: 7,
          hour: 9,
          minute: 5,
        }),
      ),
    ),
    'Day 7 of Autumn, Year 2, 09:05',
  )
})

test('the sun follows the seasons at 61° north', () => {
  const noon = (
    season: 'spring' | 'summer' | 'autumn' | 'winter',
    day: number,
  ) => sunAt(secondsAt({ year: 1, season, dayOfSeason: day, hour: 12 }))
  // Year phase 0 is the spring equinox; mid-summer is the solstice.
  // Noon is half a day past the equinox, so declination is already +0.6°.
  near(noon('spring', 1).elevation, 29 + 23.44 * Math.sin(Math.PI / 120), 1e-6)
  near(noon('summer', 1).elevation, 29 + 23.44, 0.05)
  near(noon('winter', 1).elevation, 29 - 23.44, 0.05)
  const summerMidnight = sunAt(
    secondsAt({ year: 1, season: 'summer', dayOfSeason: 1 }),
  )
  near(summerMidnight.elevation, -(90 - 61 - 23.44), 0.05)
  assert.ok(summerMidnight.daylight > 0 && summerMidnight.daylight < 0.5)
  const winterMidnight = sunAt(
    secondsAt({ year: 1, season: 'winter', dayOfSeason: 1 }),
  )
  assert.equal(winterMidnight.daylight, 0)
  assert.equal(noon('summer', 1).daylight, 1)
  // Morning sun is east (+X); the noon sun is south (+Z, since north is -Z).
  const morning = sunAt(
    secondsAt({ year: 1, season: 'summer', dayOfSeason: 1, hour: 6 }),
  )
  assert.ok(morning.direction.x > 0.5)
  assert.ok(noon('spring', 10).direction.z > 0.5)
  const d = noon('autumn', 4).direction
  near(Math.hypot(d.x, d.y, d.z), 1, 1e-9)
})
