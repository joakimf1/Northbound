import { test } from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { createLand, creek } from '../src/world/cove.ts'
import { hallBridge } from '../src/world/hall-layout.ts'
import { legs, residents, type Stop } from '../src/world/roster.ts'
import { navigation, villageGround, wayBetween, wayLength, type Block } from '../src/npc/wayfinding.ts'
import type { Point } from '../src/npc/agent.ts'

// The prototype of docs/PATHFINDING.md, which nothing in the game uses yet.
await RAPIER.init()
const land = createLand(), ground = villageGround(land), nav = navigation(ground)
const at = (s: { x: number; z: number; y?: number }) => ({ x: s.x, z: s.z, y: s.y ?? land.height(s.x, s.z) })
const posts = residents.flatMap((r) => r.stops.filter((s) => !s.pass && !s.indoors))
const pairs = posts.flatMap((a) => posts.filter((b) => b !== a).map((b) => [a, b] as const))
const name = (s: Stop) => `${s.x},${s.z}`

/** Metres from a point to the side of a block; negative inside it. */
function gap(b: Block, x: number, z: number) {
  const dx = x - b.x, dz = z - b.z
  if (b.r !== undefined) return Math.hypot(dx, dz) - b.r
  const c = Math.cos(b.yaw ?? 0), s = Math.sin(b.yaw ?? 0)
  const ox = Math.abs(c * dx - s * dz) - b.w / 2, oz = Math.abs(s * dx + c * dz) - b.d / 2
  return ox > 0 && oz > 0 ? Math.hypot(ox, oz) : Math.max(ox, oz)
}
/** The part of a way that is on the mesh: posts themselves may be a seat. */
const open = (way: readonly Point[]) => way.slice(1, -1)
function* along(way: readonly Point[]) {
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!, b = way[i]!, n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1)
    for (let k = 0; k <= n; k++) yield { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }
  }
}

test('there is a way between any two posts, clear of everything that stands', () => {
  assert.ok(pairs.length > 800)
  // Most ways share their stretches: each is measured once.
  const seen = new Set<string>()
  for (const [a, b] of pairs) {
    const way = wayBetween(nav, at(a), at(b))
    assert.ok(way, `no way from ${name(a)} to ${name(b)}`)
    assert.deepEqual([way[0], way.at(-1)], [{ x: a.x, z: a.z }, { x: b.x, z: b.z }])
    const bends = open(way)
    for (let i = 1; i < bends.length; i++) {
      const stretch = JSON.stringify([bends[i - 1], bends[i]])
      if (seen.has(stretch)) continue
      seen.add(stretch)
      for (const p of along([bends[i - 1]!, bends[i]!]))
        for (const block of ground.blocks)
          assert.ok(gap(block, p.x, p.z) > 0.31, `${name(a)} to ${name(b)} brushes ${JSON.stringify(block)} at ${p.x},${p.z}`)
    }
  }
})

test('nobody wades the stream: every crossing is by the footbridge', () => {
  let crossings = 0
  for (const [a, b] of pairs)
    for (const p of along(open(wayBetween(nav, at(a), at(b))!))) {
      if (Math.abs(p.x - creek(p.z)) > 0.3 || p.z < 0) continue
      crossings++
      assert.ok(Math.abs(p.z - hallBridge.z) < hallBridge.d / 2, `crosses at ${p.x},${p.z}`)
    }
  assert.ok(crossings > 100)
})

test('ways are no longer than the walks written out by hand, but for a little', () => {
  let walked = 0, found = 0
  for (const r of residents)
    for (const [a, b] of legs(r)) {
      if (a.indoors || b.indoors) continue
      const way = wayBetween(nav, at(a), at(b))
      // The bank below the upper farmhouse is steeper than anyone climbs.
      if (!way) assert.ok([a, b].some((s) => s.x < -15 && s.z > 52), `no way from ${name(a)} to ${name(b)}`)
      else {
        walked += Math.hypot(b.x - a.x, b.z - a.z)
        found += wayLength(way)
      }
    }
  assert.ok(found < walked * 1.05, `${found.toFixed(0)} m for ${walked.toFixed(0)} m`)
})

test('there is no way into the fjord, a wall or off the map', () => {
  const from = at({ x: 0, z: 13 })
  assert.ok(land.height(-12, -7) < 0)
  for (const to of [{ x: -12, z: -7 }, { x: 24, z: 200 }, { x: -18, z: 57 }])
    assert.equal(wayBetween(nav, from, at(to)), undefined, JSON.stringify(to))
})

test('the same ground gives the same mesh and the same ways', () => {
  const again = navigation(villageGround(createLand()))
  for (const [a, b] of pairs.filter((_, i) => i % 29 === 0))
    assert.deepEqual(wayBetween(again, at(a), at(b)), wayBetween(nav, at(a), at(b)))
})

test('something new in the way is walked round', () => {
  const a = { x: -0.6, z: 21 }, b = { x: -0.4, z: 27 }
  const cart = { x: -0.5, z: 24, w: 1.4, d: 2.4, yaw: 0.6 }
  const blocked = navigation({ ...ground, blocks: [...ground.blocks, cart] })
  const before = wayBetween(nav, at(a), at(b))!, after = wayBetween(blocked, at(a), at(b))!
  assert.ok([...along(before)].some((p) => gap(cart, p.x, p.z) < 0))
  assert.ok([...along(after)].every((p) => gap(cart, p.x, p.z) > 0.31))
  assert.ok(wayLength(after) < wayLength(before) + 3)
})

test('the traveller’s own body can walk the ways, without a jump', () => {
  // From each post to the next in the list: every post, all over the village.
  const motor = new Motor(land)
  posts.forEach((a, i) => {
    const b = posts[(i + 1) % posts.length]!
    const way = open(wayBetween(nav, at(a), at(b))!)
    if (way.length < 2) return
    const start = way[0]!
    const floor = a.y !== undefined && Math.hypot(start.x - a.x, start.z - a.z) < 1.2 ? a.y : land.height(start.x, start.z)
    motor.reset(start, floor)
    for (const p of way.slice(1)) {
      let left = Infinity
      for (let tick = 0; tick < 60 * 40; tick++) {
        const dx = p.x - motor.current.x, dz = p.z - motor.current.z
        left = Math.hypot(dx, dz)
        if (left < 0.12) break
        // Slowly at the bends, or it swings wide of them.
        motor.step(STEP, { x: dx / left, z: dz / left, pace: left > 1.5 ? 'jog' : 'walk', jump: false })
      }
      assert.ok(left < 0.12, `${name(a)} to ${name(b)}: stuck at ${motor.current.x.toFixed(2)},${motor.current.z.toFixed(2)}`)
    }
  })
  motor.dispose()
})
