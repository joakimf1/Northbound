import assert from 'node:assert/strict'
import test from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { FieldActions } from '../src/character/field-actions.ts'
import { Motor } from '../src/character/motor.ts'
import { newGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { ferryPose } from '../src/seafaring/fjord-crossing.ts'
import { eastPier } from '../src/seafaring/crossing-layout.ts'
import { fishingTrip, freshCod, navigable } from '../src/seafaring/fishing.ts'
import { sailingBerth } from '../src/seafaring/sailing-trip.ts'
import { mooring } from '../src/seafaring/berths.ts'
import { hole, holesId, holesIn, iceFishing, onIce, ottarOnIce } from '../src/seafaring/ice-fishing.ts'
import { bears, calmed, iceInside, iceOn, iceRows, iceTop, icyBed } from '../src/seafaring/ice.ts'
import { createLand } from '../src/world/cove.ts'
import { icePixels } from '../src/world/ice-map.ts'
import { sledge } from '../src/world/ice-places.ts'
import { regionHeight } from '../src/world/region.ts'

const winter = (day: number, hour = 12) => (90 + day - 1) * SECONDS_PER_DAY + hour * 3600
const line = 'northbound:fishing-line'

test('ice comes and goes with the winter', () => {
  assert.equal(iceOn(0), 'none')
  assert.equal(iceOn(winter(1)), 'none')
  assert.equal(iceOn(winter(3)), 'skim')
  assert.equal(iceOn(winter(5)), 'firm')
  assert.equal(iceOn(winter(28)), 'firm')
  assert.equal(iceOn(winter(29)), 'breaking')
  // The next spring is open water again.
  assert.equal(iceOn(winter(31)), 'none')
})

test('the ice keeps clear of the ferry, the berths and the piers', () => {
  for (let t = 0; t <= 1; t += 0.01) {
    const at = ferryPose(t)
    for (const along of [-2.4, 0, 2.4])
      assert.ok(iceInside(at.x + Math.sin(at.yaw) * along, at.z + Math.cos(at.yaw) * along) <= 0, `ferry at ${t}`)
    assert.ok(calmed(at.x, at.z) < 0.35)
  }
  for (const berth of [sailingBerth, mooring])
    for (const [dx, dz] of [[0, -3], [0, 3], [1.4, 0], [-1.4, 0]] as const) assert.ok(iceInside(berth.x + dx, berth.z + dz) <= 0)
  for (let z = eastPier.south; z < -16.6; z += 0.5) assert.ok(iceInside(eastPier.x, z) <= 0)
  // Enough of it bears, over water deep enough for cod.
  let good = 0
  for (let x = 8; x < 24; x += 0.5) for (let z = -16; z < 1; z += 0.5) if (bears(x, z) && regionHeight(x, z) < -hole.depth) good++
  assert.ok(good * 0.25 > 30, `${good * 0.25} square metres`)
  assert.ok(bears(sledge.x, sledge.z))
})

test('boats meet the ice as they meet the shore, and can leave if it closed round them', () => {
  const height = regionHeight
  const outside = { x: 6.2, z: -6, yaw: -Math.PI / 2 }, inside = { x: 11.5, z: -8, yaw: 0 }
  const bed = icyBed(winter(12), height, (b) => navigable(b, outside))
  assert.ok(navigable(height, inside))
  assert.equal(navigable(bed, inside), false)
  assert.equal(icyBed(winter(12), height, (b) => navigable(b, inside)), height)
  assert.equal(icyBed(0, height, () => true), height)
  // Rowed at it for a while, the skiff stops at the edge.
  const game = newGame()
  game.clock.state.seconds = winter(12)
  const trip = fishingTrip(game, height)
  trip.restore([5.6, -7, -Math.PI / 2])
  assert.ok(trip.aboard)
  for (let i = 0; i < 1200; i++) trip.step(1 / 60, 1, 0)
  assert.ok(trip.sample(1).x > 6 && iceInside(trip.sample(1).x + 1.4, trip.sample(1).z) < 0.3, JSON.stringify(trip.sample(1)))
})

test('firm ice carries the traveller, its edge does not, and holes keep feet out', async () => {
  await RAPIER.init()
  const land = createLand()
  const motor = new Motor(land)
  const walk = (x: number, z: number, seconds: number) => {
    let fell = false
    for (let i = 0; i < seconds * 60 && !fell; i++) fell = motor.step(1 / 60, { x, z, pace: 'walk', jump: false })
    return fell
  }
  motor.setIce(true, [])
  // From the beach out onto the ice.
  motor.reset({ x: 13.4, z: 0.4 }, land.height(13.4, 0.4))
  assert.equal(walk(0, -1, 4), false)
  assert.ok(Math.abs(motor.current.y - iceTop) < 0.04, `y ${motor.current.y}`)
  assert.ok(onIce(winter(12), motor.current))
  assert.ok(motor.current.z < -4)
  // Past the spruce tops the ice gives way.
  motor.reset({ x: 12.5, z: -6 }, iceTop)
  assert.equal(walk(-1, 0, 6), true)
  // An open hole is walked round, not into.
  motor.setIce(true, [{ x: 13, z: -5.5 }])
  motor.reset({ x: 13, z: -4.4 }, iceTop)
  walk(0, -1, 2)
  assert.ok(Math.hypot(motor.current.x - 13, motor.current.z + 5.5) > 0.4)
  // Without ice there is only water.
  motor.setIce(false, [])
  motor.reset({ x: 13, z: -4.4 }, iceTop)
  assert.equal(walk(0, 0, 2), true)
  // Water that froze over a wader lifts them onto it.
  motor.reset({ x: 11.6, z: -1.4 }, land.height(11.6, -1.4))
  motor.setIce(true, [])
  assert.ok(motor.current.y >= iceTop)
  motor.dispose()
  assert.ok(iceRows().length > 25)
})

function outing(day = 12) {
  const game = newGame()
  game.clock.state.seconds = winter(day)
  const field = new FieldActions()
  const at = { ...({ speed: 0, vy: 0, forward: 0, side: 0, turn: 0 }), x: 13, y: iceTop, z: -5, yaw: 0.3, grounded: true }
  const said: string[] = []
  const ice = iceFishing(game, field, { bed: regionHeight, walker: () => at, ready() {}, say: (t) => said.push(t), refresh() {} })
  const pass = (seconds: number, command = {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      field.step(1 / 60, at as never, { x: 0, z: 0, pace: 'jog', jump: false, ...command })
      ice.step(1 / 60)
      game.playSeconds += 1 / 60
    }
  }
  return { game, field, at, said, ice, pass }
}

test('a hole is cut, fished and fished out, and freezes over in the night', () => {
  const { game, field, at, said, ice, pass } = outing()
  assert.match(ice.prompt(at)!, /Cut a hole/)
  assert.equal(ice.cut(at), '')
  assert.match(ice.prompt(at)!, /Cutting/)
  assert.equal(field.active?.kind, 'chisel')
  pass(8)
  assert.equal(holesIn(game).length, 1)
  assert.equal(ice.cut(at), undefined, 'a hole is already here')
  game.bag.inventory.take(line, game.bag.inventory.count(line))
  assert.match(ice.use(at)!, /Ottar/)
  game.bag.inventory.addAll({ item: line, count: 1 })
  for (let n = 0; n < hole.cod; n++) {
    assert.equal(ice.use(at), undefined)
    assert.equal(ice.stage as string, 'waiting')
    for (let i = 0; i < 20 && ice.stage !== 'bite'; i++) pass(0.5)
    assert.equal(ice.stage, 'bite')
    assert.match(ice.use(at)!, /fresh cod/)
    pass(12)
  }
  assert.equal(game.bag.inventory.count(freshCod), hole.cod)
  assert.match(ice.use(at)!, /No more cod/)
  // The saved form is plain numbers.
  assert.deepEqual((game.deltas.get(holesId) as number[][])[0]!.length, 4)
  game.clock.state.seconds += hole.open + 60
  assert.equal(holesIn(game).length, 0)
})

test('moving, a missed bite and thaw end the fishing', () => {
  const { game, field, at, said, ice, pass } = outing()
  game.bag.inventory.addAll({ item: line, count: 1 })
  ice.cut(at)
  pass(1)
  pass(1, { x: 1 })
  assert.equal(field.active, undefined)
  assert.equal(holesIn(game).length, 0, 'a cut broken off leaves nothing')
  ice.cut(at)
  pass(8)
  ice.use(at)
  pass(1)
  pass(1, { z: 1 })
  assert.equal(ice.stage, 'idle')
  ice.use(at)
  pass(20)
  assert.match(said.join(), /let go/)
  assert.equal(game.bag.inventory.count(freshCod), 0)
  game.clock.state.seconds = winter(29)
  assert.equal(holesIn(game).length, 0)
  assert.equal(ice.prompt(at), undefined)
  assert.match(ottarOnIce(winter(29)), /breaking up/)
})

test('holes keep apart, in deep water and away from the edge', () => {
  const { game, at, ice, pass } = outing()
  at.z = -7
  ice.cut(at)
  pass(8)
  at.z += 1
  assert.match(ice.cut(at) ?? '', /Too close/)
  Object.assign(at, { x: 12.4, z: -1.9, yaw: Math.PI })
  assert.match(ice.cut(at) ?? '', /shallow/)
  Object.assign(at, { x: 11.2, z: -7, yaw: Math.PI / 2 })
  assert.match(ice.cut(at) ?? '', /thin ice/)
  // Damaged saves are ignored.
  game.deltas.set(holesId, [[1, 2], 'x', [1, 'z', 0, 0]] as never)
  assert.deepEqual(holesIn(game), [])
})

test('the ice pattern repeats without a seam', () => {
  const size = 128, data = icePixels(size)
  let across = 0, within = 0
  for (let y = 0; y < size; y++) {
    across += Math.abs(data[(y * size + size - 1) * 4 + 2]! - data[y * size * 4 + 2]!)
    within += Math.abs(data[(y * size + 60) * 4 + 2]! - data[(y * size + 61) * 4 + 2]!)
  }
  assert.ok(across < within * 2.2, `${across} across the border, ${within} inside`)
})
