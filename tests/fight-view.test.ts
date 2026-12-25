import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { FightView, roundTo, within } from '../src/character/fight-view.ts'
import type { Quarry } from '../src/combat/ambush.ts'
import { manners, type Manner } from '../src/combat/manners.ts'
import { RoadBand } from '../src/combat/road-band.ts'

const dt = 1 / 60, boom = 3.86
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** Degrees from the traveller to the opponent in the picture, rightwards. */
function apart(yaw: number, me: { x: number; z: number }, foe: { x: number; z: number }) {
  const x = foe.x - me.x, z = foe.z - me.z
  const right = x * Math.cos(yaw) - z * Math.sin(yaw), ahead = -x * Math.sin(yaw) - z * Math.cos(yaw)
  return Math.atan2(right, boom + ahead) * 180 / Math.PI
}
/** What the player does meanwhile: metres a second toward him and round him. */
const plays = { stands: [0, 0], 'comes close': [1.5, 0], 'backs away': [-1.4, 0], circles: [0, 1.4] } as const

/** A fight as the rules have it, seen by a view: what the picture shows, frame by frame. */
function fought(manner: Manner, [walks, rounds]: readonly [number, number], turn: (yaw: number, at: Quarry, foe: { x: number; z: number }) => number) {
  const band = new RoadBand({ x: 0, z: -4 }, [manner], { random: seeded(4243) }), foe = band.members[0]!
  const at: Quarry = { x: 0, z: 0, yaw: 0, swings: false, mighty: false }
  const seen: number[] = []
  let yaw = 0, turns = 0
  for (let i = 0; i < 1800; i++) {
    const way = Math.atan2(at.x - foe.at.x, at.z - foe.at.z), gap = Math.hypot(at.x - foe.at.x, at.z - foe.at.z)
    at.yaw! += Math.max(-3.4 * dt, Math.min(3.4 * dt, within(way - at.yaw!)))
    const go = walks > 0 && gap < 1.1 ? 0 : walks
    at.x += (-Math.sin(way) * go + Math.cos(way) * rounds) * dt
    at.z += (-Math.cos(way) * go - Math.sin(way) * rounds) * dt
    band.step(at, undefined, 'none', dt, at.yaw)
    band.hits = 0
    const turned = turn(yaw, at, foe.at)
    yaw += turned
    turns += Math.abs(turned)
    // The first second is for getting there.
    if (i > 60 && gap < 4.4) seen.push(apart(yaw, at, foe.at))
  }
  return { seen, turns: turns / 30 }
}

for (const manner of Object.keys(manners) as Manner[])
  test(`the ${manner} raider is seen beside the traveller, and the view is calm`, () => {
    for (const [name, play] of Object.entries(plays)) {
      const view = new FightView()
      const now = fought(manner, play, (yaw, at, foe) =>
        view.step(dt, yaw, boom, { way: Math.atan2(at.x - foe.x, at.z - foe.z), gap: Math.hypot(at.x - foe.x, at.z - foe.z) }))
      const behind = fought(manner, play, (yaw, at, foe) => within(Math.atan2(at.x - foe.x, at.z - foe.z) - yaw) * (1 - Math.exp(-3 * dt)))
      const part = (seen: number[], ok: (a: number) => boolean) => seen.filter((a) => ok(Math.abs(a))).length / seen.length
      const says = `${name}: ${now.seen.length} frames`
      assert.ok(now.seen.length > 60, says)
      assert.ok(part(now.seen, (a) => a > 5) > 0.97, `${says}, hidden behind the traveller`)
      // An upright phone shows 14 degrees to either side, and the camera moves over a little.
      assert.ok(part(now.seen, (a) => a < 15) > 0.97, `${says}, out of a narrow picture`)
      // Straight behind he was hidden much of the time, and the view turned as much.
      assert.ok(part(behind.seen, (a) => a > 5) < 0.7, says)
      assert.ok(now.turns < behind.turns * 1.1 + 0.05, `${says}, turns ${now.turns.toFixed(2)} a second, ${behind.turns.toFixed(2)} from straight behind`)
    }
  })

test('the nearer he is, the farther round the view goes', () => {
  assert.ok(roundTo(1, boom) > roundTo(1.6, boom) && roundTo(1.6, boom) > roundTo(3, boom))
  assert.ok(roundTo(1, boom) < 0.8 && roundTo(5, boom) > 0.15)
  assert.ok(roundTo(2, 2.4) > roundTo(2, boom), 'and when a wall holds the camera in')
})

test('past a shield on the left arm the view goes farther round', () => {
  const comes = (options: { left?: boolean; shield?: boolean }) => {
    const view = new FightView()
    let yaw = 0
    for (let i = 0; i < 240; i++) yaw += view.step(dt, yaw, boom, { way: 0, gap: 2 }, options)
    return Math.abs(yaw)
  }
  assert.ok(comes({ left: true, shield: true }) > comes({ left: true }) + 0.1)
  assert.equal(comes({ shield: true }), comes({}), 'the sword arm hides no more than before')
})

test('forward goes to the opponent, and is the way the view looks once he is gone', () => {
  const view = new FightView(), way = 0.6
  let yaw = 0
  for (let i = 0; i < 90; i++) yaw += view.step(dt, yaw, boom, { way, gap: 1.6 })
  assert.ok(Math.abs(yaw + view.course - way) < 0.03)
  assert.ok(Math.abs(way - yaw) > 0.3, 'though he is seen from the side')
  const left = yaw
  for (let i = 0; i < 90; i++) yaw += view.step(dt, yaw, boom)
  assert.equal(yaw, left, 'the view stays where it is')
  assert.ok(Math.abs(view.course) < 0.001 && view.weight < 0.01)
})

test('one who is behind the view is not forward, and the player turns the view as they like', () => {
  const view = new FightView()
  let turned = 0
  for (let i = 0; i < 60; i++) turned += view.step(dt, 0, boom, { way: 2.4, gap: 2 }, { free: true })
  assert.equal(turned, 0)
  assert.equal(view.course, 0)
  // Let go, it comes round by the shorter way.
  assert.ok(view.step(dt, 0, boom, { way: 2.4, gap: 2 }) > 0)
  const other = new FightView()
  assert.ok(other.step(dt, 0, boom, { way: -2.4, gap: 2 }) < 0)
})

test('a view over the left shoulder has him on the left', () => {
  const right = new FightView(), left = new FightView()
  right.step(dt, 0, boom, { way: 0, gap: 2 })
  left.step(dt, 0, boom, { way: 0, gap: 2 }, { left: true })
  assert.deepEqual([right.side, left.side], [1, -1])
})
