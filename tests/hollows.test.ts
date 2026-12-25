import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { bays, bed, below, doors, grove, guard, hoard, shrines, yards, type Point } from '../src/hollows/layout.ts'
import { hollowNotes, manifests, mystery, remembered, spirits } from '../src/hollows/lore.ts'
import { regionHeight } from '../src/world/region.ts'
import { immersion } from '../src/character/traversal.ts'

const height = () => 18
const stay = () => assert.fail('unexpected passage')
for (const [i, door] of doors.entries())
  test('open, descend, save and leave through the other shaft at ' + door.name, () => {
    const game = newGame()
    const mouth = { ...door.mouth, y: height() }
    const other = doors[1 - i]!
    let p: Point = mouth
    const travel = (to: Point) => {
      p = to
    }
    assert.match(mystery(game, mouth, height, travel)!, /Lift/)
    assert.equal(remembered(game, door.id), false)
    mystery(game, { ...yards[i]!, y: height() }, height, stay, true)
    assert.ok(hollowNotes(game).some((line) => line.includes(door.name)))
    mystery(game, mouth, height, travel, true)
    assert.equal(p, mouth)
    mystery(game, mouth, height, travel, true)
    assert.ok(below(p))
    const restored = newGame()
    const saved = load(restored, snapshot(game, { position: [p.x, p.y, p.z], facing: 0 }, 'manual-1', 'Tomb'))
    assert.deepEqual(saved?.position, [p.x, p.y, p.z])
    assert.match(mystery(restored, p, height, travel)!, /Climb/)
    assert.ok(remembered(restored, door.id))
    mystery(restored, { ...other.foot, y: 4 }, height, travel, true)
    assert.ok(!below(p))
    assert.match(mystery(restored, p, height, travel)!, /Descend/)
  })

test('the water and the one-time wreck belong only to the lower layer', () => {
  const game = newGame()
  const p = { ...hoard, y: 4 }
  const ring = 'northbound:silver-ring'
  const start = game.bag.inventory.count(ring)
  assert.ok(immersion({ x: 95, z: 40, y: bed(95, 40) }) > 0.6)
  assert.equal(immersion({ ...p, y: 18 }), 0)
  assert.equal(mystery(game, { ...p, y: 18 }, height, stay, true), undefined)
  mystery(game, p, height, stay, true)
  assert.equal(mystery(game, p, height, stay, true), undefined)
  assert.equal(game.bag.inventory.count(ring), start + 1)
})

for (const [i, s] of spirits.entries())
  test(s.name + ' keeps a two-hour watch and honours a single offering', () => {
    const game = newGame(),
      fish = 'northbound:dried-fish'
    const p = { ...s.at, y: s.under ? 4 : 18 }
    const marker = { ...[shrines[0]!, shrines[1]!, guard][i]!, y: i === 2 ? 4 : 18 }
    const set = (day: number, h: number) => {
      game.clock.state.seconds = (24 * day + h) * 3600 + 5
    }
    set(0, s.hour)
    assert.ok(manifests(game, s))
    set(0, s.hour + 2)
    assert.ok(!manifests(game, s))
    const n = game.bag.inventory.count(fish)
    assert.match(mystery(game, marker, height, stay)!, /Offer/)
    assert.equal(game.bag.inventory.count(fish), n)
    mystery(game, marker, height, stay, true)
    mystery(game, marker, height, stay, true)
    assert.equal(game.bag.inventory.count(fish), n - 1)
    set(1, s.hour + 1)
    assert.ok(manifests(game, s))
    assert.match(mystery(game, p, height, stay)!, /Hear/)
    mystery(game, p, height, stay, true)
    assert.ok(remembered(game, s.id))
    set(3, s.hour)
    assert.ok(!manifests(game, s))
  })

test('a full bag leaves both the wreck and the encounter available', () => {
  const game = newGame()
  while (game.bag.inventory.addAll({ item: 'northbound:seax', count: 1 })) {}
  assert.match(mystery(game, { ...hoard, y: 4 }, height, stay, true)!, /room/)
  assert.ok(!remembered(game, 'ring'))
  game.clock.state.seconds = 6 * 3600
  assert.match(mystery(game, { ...spirits[0].at, y: 18 }, height, stay, true)!, /room/)
  assert.ok(manifests(game, spirits[0]))
})

test('offerings and feet sit level and every vaulted bay has rock overhead', () => {
  for (const pad of [grove, ...shrines]) {
    for (const [x, z] of [[1, 0], [-1, 0], [0, -1], [0, 1]] as const)
      assert.equal(regionHeight(pad.x + x, pad.z + z), pad.grade)
  }
  for (const bay of bays) {
    for (let x = -3; x <= 3; x++)
      for (let z = -3; z <= 3; z++)
        assert.ok(regionHeight(bay.x + x, bay.z + z) > 11)
  }
})
