import { strict as assert } from 'node:assert'
import { WorldDeltas } from '../src/save/world-deltas.ts'
import { test } from 'node:test'
import {
  bearingTo,
  cardinal,
  distanceLabel,
  headingOf,
  markerLimit,
  readMarkers,
  stripPosition,
  toggleMarker,
  wrapPi,
  writeMarkers,
} from '../src/ui/navigation.ts'
import { elkGround } from '../src/npc/elk-hunt.ts'
import { mooring } from '../src/seafaring/berths.ts'
import { ferryStops } from '../src/seafaring/crossing-layout.ts'
import { sunAt } from '../src/simulation/calendar.ts'
import { trail } from '../src/world/cove.ts'

const near = (a: number, b: number) => assert.ok(Math.abs(wrapPi(a - b)) < 1e-9, `${a} ≈ ${b}`)

test('the camera heading matches where it looks', () => {
  // Yaw 0 looks along -z (north, out over the fjord); yaw π along +z (inland).
  near(headingOf(0), 0)
  near(headingOf(Math.PI), Math.PI)
  // Yaw π/2 looks along -x, away from East Landing: west.
  near(headingOf(Math.PI / 2), -Math.PI / 2)
  assert.equal(cardinal(headingOf(0)), 'N')
  assert.equal(cardinal(headingOf(Math.PI)), 'S')
  assert.equal(cardinal(headingOf(-Math.PI / 2)), 'E')
  assert.equal(cardinal(headingOf(Math.PI / 2)), 'W')
})

test('bearings: east is +x, north is -z', () => {
  const at = { x: 0, z: 0 }
  near(bearingTo(at, { x: 0, z: -50 }), 0)
  near(bearingTo(at, { x: 50, z: 0 }), Math.PI / 2)
  near(bearingTo(at, { x: 0, z: 50 }), Math.PI)
  near(bearingTo(at, { x: -50, z: 0 }), -Math.PI / 2)
  assert.equal(cardinal(bearingTo(at, { x: 30, z: -30 })), 'NE')
})

test('the compass agrees with the sun and the names of places', () => {
  const at = { x: 0, z: 0 }
  const sun = (hour: number) => cardinal(bearingTo(at, sunAt(hour * 3600).direction))
  // An equinox day, the first of the year.
  assert.equal(sun(6.5), 'E')
  assert.equal(sun(12), 'S')
  assert.equal(sun(17.5), 'W')
  const [home, across] = ferryStops
  assert.match(cardinal(bearingTo(home.landing, across.landing)), /E/)
  // Ottar's skiff lies on the west side of the pier, and Ketil's elk in the
  // western wood.
  assert.match(cardinal(bearingTo({ x: 0, z: mooring.z }, mooring)), /W/)
  assert.match(cardinal(bearingTo({ x: trail(elkGround.z), z: elkGround.z }, elkGround)), /W/)
})

test('a target straight ahead sits in the middle of the strip, one to the right is right of it', () => {
  const at = { x: 0, z: 0 }
  // Looking north, over the fjord.
  const heading = headingOf(0)
  assert.equal(stripPosition(bearingTo(at, { x: 0, z: -40 }), heading, 1.2), 0)
  const east = stripPosition(bearingTo(at, { x: 40, z: -40 }), heading, 1.2)!
  assert.ok(east > 0 && east < 1)
  const west = stripPosition(bearingTo(at, { x: -40, z: -40 }), heading, 1.2)!
  assert.ok(west < 0 && west > -1)
  // Behind you is not on the strip.
  assert.equal(stripPosition(bearingTo(at, { x: 0, z: 40 }), heading, 1.2), undefined)
})

test('the strip wraps around north', () => {
  const heading = (350 * Math.PI) / 180
  const target = (10 * Math.PI) / 180
  const p = stripPosition(target, heading, (60 * Math.PI) / 180)!
  assert.ok(Math.abs(p - 20 / 60) < 1e-9)
})

test('distances read as short as they can', () => {
  assert.equal(distanceLabel(3.4), '3 m')
  assert.equal(distanceLabel(84), '84 m')
  assert.equal(distanceLabel(187), '185 m')
  assert.equal(distanceLabel(999), '1000 m')
  assert.equal(distanceLabel(1240), '1.2 km')
})

test('tapping a marker removes it, tapping elsewhere adds one, five at most', () => {
  let list: { x: number; z: number }[] = []
  for (let i = 0; i < 7; i++) list = toggleMarker(list, { x: i * 20, z: 5 }, 2).list
  assert.equal(list.length, markerLimit)
  // The oldest two were dropped.
  assert.deepEqual(list[0], { x: 40, z: 5 })
  const removed = toggleMarker(list, { x: 61, z: 6 }, 2)
  assert.equal(removed.change, 'removed')
  assert.equal(removed.list.length, markerLimit - 1)
  assert.equal(toggleMarker(removed.list, { x: 0, z: 100 }, 2).change, 'added')
})

test('saved markers survive a round trip and bad data is dropped', () => {
  const list = [
    { x: 12.34, z: -5.06 },
    { x: 0, z: 200 },
  ]
  assert.deepEqual(readMarkers(JSON.parse(JSON.stringify(writeMarkers(list)))), [
    { x: 12.3, z: -5.1 },
    { x: 0, z: 200 },
  ])
  assert.deepEqual(readMarkers('x'), [])
  assert.deepEqual(readMarkers([[1], ['a', 2], [1, NaN], null, [3, 4]]), [{ x: 3, z: 4 }])
  assert.equal(readMarkers(Array.from({ length: 9 }, (_, i) => [i, i])).length, markerLimit)
})

test('markers are kept with the world changes of a save', () => {
  const deltas = new WorldDeltas()
  deltas.set('ravnhavn:map/markers', writeMarkers([{ x: 3.6, z: 30 }, { x: -14.2, z: 19.5 }]))
  const again = WorldDeltas.from(JSON.parse(JSON.stringify(deltas.toData())))
  assert.deepEqual(readMarkers(again.get('ravnhavn:map/markers')), [
    { x: 3.6, z: 30 },
    { x: -14.2, z: 19.5 },
  ])
})
