import { test } from 'node:test'
import assert from 'node:assert/strict'
import { camp } from '../src/world/hunt-camp.ts'
import { hunt } from '../src/world/hunt.ts'
import { createLand } from '../src/world/cove.ts'
import { newGame, load, snapshot, resetGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { experience } from '../src/simulation/skills.ts'
import { sellGoods, silver } from '../src/economy/trade.ts'
import { fly, launch } from '../src/combat/archery.ts'

const flat = () => 0

test('the game trails of the deer, the boar and the elk clear the cove trees and rocks', () => {
  const land = createLand()
  for (const { site } of hunt(newGame(), land.height).herd.filter(q=>['stag','boar','elk'].includes(q.site.kind))) {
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
  assert.match(h.hint({ ...player, z: deer.z }), /Red deer tracks/)
})

test('arrows cross all seven species, a high shot misses and a downed animal cannot award XP twice', () => {
  const game = newGame()
  // Ketil's elk is in the woods only while his hunt is on.
  game.deltas.set('ravnhavn:quest/elk-hunt-stage', 'tracking')
  const h = hunt(game,flat)
  for (const q of h.herd) {
    const start = { x:q.x, y:q.site.chest+.1, z:q.z-8 }
    const arrow = launch(start,{x:0,y:0,z:1},1)
    assert.equal(h.cast({...start,y:4},{...start,y:4,z:q.z+8}),undefined)
    let result
    for (let frame=0;frame<12 && !result;frame++) {
      result = fly(arrow,1/60,(a,b)=>{
        const contact=h.cast(a,b)
        if(contact)return { kind:'animal', fraction:contact.fraction, id:contact.animal }
      })
    }
    assert.equal(result?.id,q.site.id)
    for(let i=0;i<q.site.health;i++) assert.notEqual(h.hit(q.site.id),undefined)
    assert.equal(h.hit(q.site.id),undefined)
    assert.equal(h.cast(start,{...start,z:q.z+1}),undefined)
  }
  assert.equal(experience(game).archery,h.herd.length*2)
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
  bag.take('northbound:seax',1)
  assert.match(h.dress(at)!,/antlers/)
  assert.equal(bag.count('northbound:game-hide'),0)
  assert.equal(bag.count('northbound:venison'),0)
  bag.take('northbound:seax',1)
  assert.match(h.dress(at)!,/Venison/)
  assert.equal(bag.count('northbound:venison'),3)
  assert.equal(bag.count('northbound:game-hide'),1)
  assert.equal(bag.count('northbound:stag-antlers'),1)
  load(game,snapshot(game,undefined,'manual-1','After collection'))
  h.step(.01,at)
  assert.equal(h.dress(at),undefined)
  assert.match(sellGoods(game,'ravnhavn:npc/merchant','northbound:venison',3),/Sold/)
  assert.match(sellGoods(game,'ravnhavn:npc/hunter','northbound:game-hide',1),/Sold/)
  assert.match(sellGoods(game,'ravnhavn:npc/hunter','northbound:stag-antlers',1),/Sold/)
  assert.ok(bag.count(silver)>0)
  game.clock.state.seconds += SECONDS_PER_DAY
  h.step(.01,at)
  assert.equal(q.state,'live')
})

test('fleeing prey use the depth of their clearing without crossing rocks or trunks', () => {
  const land = createLand()
  const h = hunt(newGame(), land.height, land)
  const q = h.herd[0]!
  for(let i=0;i<120;i++){
    h.step(1/60,{x:-6,z:108,speed:3})
    assert.ok(land.trees.every(t=>Math.hypot(t.x-q.x,t.z-q.z)>.8))
    assert.ok(land.rocks.every(t=>Math.hypot(t.x-q.x,t.z-q.z)>t.size+.6))
    assert.equal(q.y,land.height(q.x,q.z))
  }
  assert.ok(q.z < q.site.z-2)
  assert.ok(q.z >= q.site.z-q.site.range)
})

test('wolves work as a pair and a guarded hunter can retreat to safety', () => {
  const land = createLand()
  const h = hunt(newGame(),land.height,land)
  const p = {x:-14,z:112,speed:0}
  const wolves = h.herd.filter(q=>q.site.kind==='wolf')
  const attackers = new Set<string>()
  const blows = []
  for(let frame=0;frame<360;frame++){
    const event=h.step(1/60,p,'guard')
    if(event) blows.push(event)
    for(const q of wolves) if(q.windup>0) attackers.add(q.site.id)
    assert.ok(wolves.filter(q=>q.windup>0).length<=1)
  }
  assert.equal(attackers.size,2)
  assert.ok(blows.length>=2 && blows.every(e=>e==='block'))
  for(let i=0;i<180;i++) assert.equal(h.step(1/60,{...p,x:-7}),undefined)
  assert.ok(wolves.every(q=>!q.chasing))
})

test('a bear telegraphs strikes and three unguarded hits cause defeat', () => {
  const land=createLand()
  const h=hunt(newGame(),land.height,land)
  const p={x:-11,z:139,speed:0}
  const events=[]
  let warned=false
  for(let i=0;i<720;i++){
    const event=h.step(1/60,p)
    if(h.herd.some(q=>q.site.kind==='bear' && q.windup>0)) warned=true
    if(event) events.push(event)
  }
  assert.ok(warned)
  assert.deepEqual(events,['hurt','hurt','defeat'])
})

test('partial hits persist, and a blade kill grants no archery experience', () => {
  const game=newGame()
  const h=hunt(game,flat)
  const wolf=h.herd.find(q=>q.site.kind==='wolf')!
  assert.equal(h.hit(wolf.site.id),'')
  assert.equal(wolf.health,1)
  load(game,snapshot(game,undefined,'manual-1','Wounded wolf'))
  h.step(.01,{x:0,z:0,speed:0})
  assert.equal(wolf.health,1)
  assert.match(h.hit(wolf.site.id,'blade')!,/down/)
  assert.equal(experience(game).archery,0)
  assert.match(h.dress(wolf)!,/hide/)
  assert.equal(game.bag.inventory.count('northbound:game-meat'),0)
})

test('a saved snare catches one hare and both processed goods can be sold', () => {
  const game=newGame()
  const h=hunt(game,flat)
  const p={...camp.snare,speed:0}
  assert.match(h.dress(p)!,/Snare set/)
  game.clock.skip(1799)
  load(game,snapshot(game,undefined,'manual-1','Snare'))
  h.step(.01,p)
  assert.match(h.hint(p),/Snare set · 1 min/)
  game.clock.skip(1)
  h.step(.01,p)
  assert.match(h.hint(p),/Dress mountain hare/)
  assert.match(h.dress(p)!,/Game meat/)
  assert.match(h.dress(p)!,/No hares/)
  assert.equal(experience(game).archery,0)
  assert.match(h.dress({...camp.smoke,speed:0})!,/Smoked game/)
  assert.match(h.dress({...camp.tan,speed:0})!,/Tanned leather/)
  assert.equal(game.bag.inventory.count('northbound:game-meat'),0)
  assert.equal(game.bag.inventory.count('northbound:game-hide'),0)
  assert.match(sellGoods(game,'ravnhavn:npc/merchant','northbound:smoked-game',1),/Sold/)
  assert.match(sellGoods(game,'ravnhavn:npc/hunter','northbound:tanned-leather',1),/Sold/)
  game.clock.skip(SECONDS_PER_DAY)
  h.step(.01,p)
  assert.match(h.hint(p),/Set hare snare/)
})

test('shooting the hare precludes a snare reward that day', () => {
  const game=newGame()
  const h=hunt(game,flat)
  const p={...camp.snare,speed:0}
  h.dress(p)
  const hare=h.herd.find(q=>q.site.kind==='hare')!
  h.hit(hare.site.id)
  h.dress(hare)
  game.clock.skip(1800)
  h.step(.01,p)
  assert.match(h.dress(p)!,/No hares/)
  assert.equal(game.bag.inventory.count('northbound:game-meat'),1)
})

test('wolves and bear keep room to swing even while the traveller presses forward', () => {
  for (const kind of ['wolf', 'bear']) {
    const h = hunt(newGame(), flat)
    const foes = h.herd.filter((q) => q.site.kind === kind)
    const p = { x: foes[0]!.x, z: foes[0]!.z, speed: 3 }
    for (let i = 0; i < 240; i++) {
      p.x += 0.025
      p.z += Math.sin(i / 37) * 0.017
      h.step(1 / 60, p, 'guard')
      for (const q of foes)
        assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > (kind === 'wolf' ? 1.23 : 1.54))
      if (foes[1]) assert.ok(Math.hypot(foes[0]!.x - foes[1].x, foes[0]!.z - foes[1].z) > 1)
    }
    assert.equal(h.remaining(), 3)
    const q = foes[0]!
    h.hit(q.site.id, 'blade')
    assert.ok(q.recoil > 0 && !q.windup)
    while (q.health) h.hit(q.site.id, 'blade')
    assert.ok(!h.bodies(p).some((body) => body.id === q.site.id))
  }
})

test('moving across a committed bite makes it miss even inside its reach', () => {
  const h = hunt(newGame(), flat)
  const wolf = h.herd.find((q) => q.site.kind === 'wolf')!
  const p = { x: wolf.x + 1.42, z: wolf.z, speed: 0 }
  h.step(1 / 60, p)
  assert.ok(wolf.windup)
  p.x = wolf.x
  p.z = wolf.z + 1.3
  const results = []
  for (let i = 0; i < 40; i++) results.push(h.step(1 / 60, p))
  assert.ok(results.includes('miss'))
  assert.equal(h.remaining(), 3)
})
