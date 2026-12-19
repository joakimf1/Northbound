import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hunt } from '../src/world/hunt.ts'
import { createLand } from '../src/world/cove.ts'
import { newGame, load, snapshot, resetGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { experience } from '../src/simulation/skills.ts'
import { sellGoods, silver } from '../src/economy/trade.ts'
import { fly, launch } from '../src/combat/archery.ts'

const flat = () => 0

test('the two game trails clear the cove trees and rocks', () => {
  const land = createLand()
  for (const { site } of hunt(newGame(), land.height).herd) {
    for (let x=site.low; x<=site.high; x+=.25) {
      assert.ok(land.trees.every(t=>Math.hypot(t.x-x,t.z-site.z) > 1))
      assert.ok(land.rocks.every(t=>Math.hypot(t.x-x,t.z-site.z) > t.size+.7))
    }
  }
})

test('walking lets the hunter approach closer than running', () => {
  const h = hunt(newGame(),flat)
  const deer = h.herd[0]!
  const x = deer.x
  const player = { x: x+1, z: deer.z-8, speed: 1.55 }
  h.step(1/60,player)
  assert.equal(deer.x,x)
  assert.ok(deer.alert)
  player.speed = 3.35
  h.step(1/60,player)
  assert.ok(deer.x < x)
  assert.match(h.hint({ ...player, z: deer.z }), /East/)
})

test('arrows cross both species, a high shot misses and a downed animal cannot award XP twice', () => {
  const game = newGame()
  const h = hunt(game,flat)
  for (const q of h.herd) {
    const start = { x:q.x, y:q.site.chest+.1, z:q.z-8 }
    const arrow = launch(start,{x:0,y:0,z:1},1)
    assert.equal(h.cast({...start,y:4},{...start,y:4,z:q.z+8}),undefined)
    const result = fly(arrow,.2,(a,b)=>{
      const contact=h.cast(a,b)
      if(contact)return { kind:'animal', fraction:contact.fraction, id:contact.animal }
    })
    assert.equal(result?.id,q.site.id)
    assert.ok(h.hit(q.site.id))
    assert.equal(h.hit(q.site.id),undefined)
    assert.equal(h.cast(start,{...start,z:q.z+1}),undefined)
  }
  assert.equal(experience(game).archery,4)
})

test('field dressing is atomic, survives Continue and pays at both traders', () => {
  const game = newGame()
  const h = hunt(game,flat)
  const q = h.herd[0]!
  q.x -= 1.4
  const at = {x:q.x,z:q.z,speed:0}
  h.hit(q.site.id)
  const save = snapshot(game,undefined,'manual-1','Before collection')
  resetGame(game)
  h.step(.01,at)
  assert.equal(q.state,'live')
  load(game,save)
  h.step(.01,at)
  assert.equal(q.state,'down')
  assert.equal(q.x,at.x)
  assert.equal(h.dress({...at,x:0}),undefined)
  const bag=game.bag.inventory
  while (bag.entries().length < bag.capacity-1)
    bag.addAll({item:'northbound:seax',count:1})
  assert.match(h.dress(at)!,/room/)
  assert.equal(bag.count('northbound:venison'),0)
  bag.take('northbound:seax',2)
  assert.match(h.dress(at)!,/Venison/)
  assert.equal(bag.count('northbound:venison'),3)
  assert.equal(bag.count('northbound:game-hide'),1)
  load(game,snapshot(game,undefined,'manual-1','After collection'))
  h.step(.01,at)
  assert.equal(h.dress(at),undefined)
  assert.match(sellGoods(game,'ravnhavn:npc/merchant','northbound:venison',3),/Sold/)
  assert.match(sellGoods(game,'ravnhavn:npc/hunter','northbound:game-hide',1),/Sold/)
  assert.ok(bag.count(silver)>0)
  game.clock.state.seconds += SECONDS_PER_DAY
  h.step(.01,at)
  assert.equal(q.state,'live')
})
