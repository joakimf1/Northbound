import test from 'node:test'
import assert from 'node:assert/strict'
import { hall } from '../src/world/hall-layout.ts'
import { house } from '../src/world/homestead-layout.ts'
import { roofs, roofsNear, sheltered, underSkyShader } from '../src/world/roofs.ts'

test('no weather comes into a room, and all of it falls around one', () => {
  assert.ok(sheltered(house.x, house.grade + 1, house.z))
  assert.ok(sheltered(hall.x, hall.floor + 1, hall.z))
  // Under the ridge, but not above the lower edge of the roof at the same height.
  const high = hall.floor + hall.eaves + (hall.h - hall.eaves) * 0.8
  assert.ok(sheltered(hall.x, high, hall.z))
  assert.ok(!sheltered(hall.x, high, hall.z + hall.d / 2 - 0.2))
  assert.ok(!sheltered(hall.x, hall.floor + hall.h + 0.1, hall.z), 'on the roof')
  assert.ok(!sheltered(hall.x, hall.floor + 1, hall.z - hall.d / 2 - 0.5), 'by the wall')
  // The logs of a wall go all the way up; the snow lies on the shingles above.
  const top = house.grade + house.h, wall = house.z + house.d / 2 - 0.01
  assert.ok(sheltered(house.x, top + 0.03, wall))
  assert.ok(!sheltered(house.x, top + 0.1, wall), 'on the shingles')
})

test('the rain only looks for roofs that it can meet', () => {
  assert.deepEqual(roofsNear(400, 400), [])
  assert.equal(roofsNear(house.x + house.w / 2 + 5, house.z).length, 1)
  for (const r of roofs) assert.ok(r.west < r.east && r.south < r.north && r.eaves > 0)
})

test('the shader for the weather under a roof is well formed', () => {
  // GLSL reads two signs in a row as a decrement.
  assert.doesNotMatch(underSkyShader, /--|\+\+|NaN|undefined/)
  assert.equal(underSkyShader.split('(').length, underSkyShader.split(')').length)
  assert.equal(underSkyShader.match(/open = min/g)!.length, roofs.length)
})
