import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, InstancedMesh, Vector3 } from 'three'
import { FieldActions, streamAt } from '../src/character/field-actions.ts'
import { fillQuiver, retrieve, taken } from '../src/character/quiver.ts'
import { Bow, bowTiming } from '../src/combat/archery.ts'
import type { Command, Pose } from '../src/character/motor.ts'
import { newGame } from '../src/save/session.ts'
import { eatFood, wellFed } from '../src/npc/market-job.ts'
import { creek } from '../src/world/cove.ts'
import { river } from '../src/world/ecology.ts'

const here = { x: 0, y: 0, z: 0, grounded: true } as Pose
const still = (): Command => ({ x: 0, z: 0, jump: false, pace: 'jog' })
function advance(field: FieldActions, n: number) {
  for (let i = 0; i < n; i++) field.step(1 / 60, here, still())
}

test('field dressing waits for contact and pays once, never after cancellation or a blocked approach', () => {
  const f = new FieldActions()
  let paid = 0
  const work = {
    target: { x: 0, y: 0, z: -2 },
    finish: () => {
      paid++
    },
  }
  assert.ok(f.start('dress', work))
  const c = still()
  f.step(0.02, here, c)
  assert.ok(c.z < 0)
  advance(f, 300)
  assert.equal(f.busy, false)
  assert.equal(paid, 0)
  work.target.z = -0.7
  f.start('dress', work)
  advance(f, 170)
  assert.equal(paid, 0)
  f.step(0.02, here, { ...still(), x: 1 })
  advance(f, 300)
  assert.equal(paid, 0)
  f.start('dress', work)
  assert.equal(f.start('horn'), false)
  advance(f, 300)
  assert.equal(paid, 1)
})

test('rest holds until movement, then blends out before locomotion', () => {
  const f = new FieldActions()
  f.start('sit')
  advance(f, 550)
  assert.equal(f.active?.weight, 1)
  const c = { ...still(), x: 1 }
  f.step(0.2, here, c)
  assert.equal(c.x, 0)
  assert.ok(f.active!.weight < 1 && f.active!.weight > 0)
  advance(f, 25)
  assert.equal(f.busy, false)
})

test('weather gestures wait for idle, wipe after rain, and give way to player input', () => {
  const f = new FieldActions()
  f.weather(4, false, true, 0.8)
  assert.equal(f.ambient, false)
  f.weather(3, true, true, 0)
  assert.equal(f.active?.kind, 'wipe')
  assert.ok(f.start('inspect'))
  advance(f, 180)
  f.weather(15, true, true, 0)
  assert.equal(f.active?.kind, 'cold')
  f.step(0.02, here, { ...still(), jump: true })
  assert.equal(f.ambient, false)
})

test('only the reachable creek supplies a cupped drink', () => {
  const p = { x: creek(40), z: 40, y: river(40) }
  assert.ok(streamAt(p))
  assert.equal(streamAt({ ...p, x: p.x + 4 }), undefined)
  assert.equal(streamAt({ ...p, y: p.y + 2 }), undefined)
})

test('eating a portion preserves a longer meal effect and consumes only one item', () => {
  const game = newGame(),
    bag = game.bag.inventory
  const eat = (item: string) =>
    eatFood(game, bag.entries().find((e) => e.stack.item === item)!.index)
  assert.equal(eat('northbound:seax'), false)
  bag.addAll({ item: 'northbound:smoked-game', count: 1 })
  assert.ok(eat('northbound:smoked-game'))
  assert.ok(eat('northbound:dried-fish'))
  assert.equal(bag.count('northbound:dried-fish'), 3)
  game.playSeconds += 35
  assert.ok(wellFed(game))
  game.playSeconds += 26
  assert.ok(!wellFed(game))
})

test('the string hand reaches the worn quiver, then brings one shaft to the bow', () => {
  const node = new Group(),
    bow = new Bow()
  node.position.set(0.25, 1, 0.06)
  fillQuiver(node, 20)
  const batch = node.children[0] as InstancedMesh
  assert.equal(batch.count, 20)
  bow.toggle()
  bow.time = bowTiming.ready * taken
  const hand = new Vector3(),
    right = new Vector3(1, 0, 0)
  retrieve(node, bow.retrieval, hand, right)
  assert.ok(hand.distanceTo(new Vector3(0.25, 1.735, 0.06)) < 1e-6)
  fillQuiver(node, 19)
  assert.equal(batch.count, 19)
  bow.state = 'ready'
  hand.set(0, 1, -0.4)
  retrieve(node, bow.retrieval, hand, right)
  assert.ok(hand.distanceTo(new Vector3(0, 1, -0.4)) < 1e-6)
  fillQuiver(node, 0)
  assert.equal(batch.count, 0)
  assert.equal(node.children.length, 2)
})
