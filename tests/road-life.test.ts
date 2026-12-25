import { random } from '../src/world/cove.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, lines, watchPlan, run, patrolled, safe, bounty } from '../src/economy/caravans.ts'
import { newGame, load, snapshot } from '../src/save/session.ts'
import { topics } from '../src/npc/topics.ts'
import { footing, impact } from '../src/character/steps.ts'
import { soundscape, placeWave } from '../src/world/soundscape.ts'
import { directions,wayposts } from '../src/world/wayposts.ts'
import { offered } from '../src/ui/road-work.ts'
import { fjordSmoke } from '../src/world/fjord-smoke.ts'

test('road plans vary, agree with skipped deliveries and survive save/load',()=>{
  const g=newGame()
  const plans=new Set<string>()
  for(let d=0;d<30;d++){
    const states=lines.map(l=>watchPlan(d,l).guarded)
    assert.ok(states.includes(true)&&states.includes(false))
    plans.add(states.join())
    g.clock.state.seconds=d*86400+10*3600
    for(const l of lines)advance(g,l)
    const h=newGame()
    load(h,snapshot(g,undefined,'manual-1','watch'))
    h.clock.state.seconds=d*86400+20*3600
    for(const l of lines){
      advance(h,l)
      assert.equal(patrolled(g,l),patrolled(h,l))
      assert.equal(run(h,l)?.status,patrolled(g,l)?'delivered':'lost')
    }
  }
  assert.ok(plans.size>=5)
})
test('local reports react to a cleared camp and a missing food shipment',()=>{
  const g=newGame(),chat=topics(g)
  const ask=()=>chat.respond('ravnhavn:npc/guard','road-news')!
  assert.match(ask(),/above the falls/)
  bounty(g,lines[0]!)
  assert.ok(safe(g,lines[0]!))
  assert.doesNotMatch(ask(),/above the falls/)
  g.clock.state.seconds=86400+16*3600
  advance(g,lines[1]!)
  assert.match(ask(),/dried fish/)
})
test('two junctions give walking distances for all three settlements',()=>{
  assert.equal(wayposts.length,2)
  for(const p of wayposts){
    assert.deepEqual(p.arms.map(a=>a.name),['Vikstrand','Ironwood','Ravnhavn'])
    for(const a of p.arms)assert.ok(a.distance>400 && a.distance<1450 && Number.isFinite(a.yaw))
    assert.match(directions(p.x,p.z)!,/Ironwood [0-9]+ m/)
  }
  assert.equal(directions(0,26),undefined)
})
test('snow, wet ground, dock planks and the high road have distinct footsteps',()=>{
  assert.equal(footing(1160,-8,false,1,true),'wood')
  assert.equal(footing(8,14.6,false),'wood')
  assert.equal(footing(815,278,false),'gravel')
  assert.equal(footing(815,278,false,.6),'mud')
  assert.equal(footing(815,278,false,.6,true),'snow')
  const waves=(['gravel','mud','snow'] as const).map(k=>impact(k,44100,random(79)))
  assert.equal(new Set(waves.map(a=>a[2035])).size,3)
  for(const w of waves)assert.ok(w.every(v=>Math.abs(v)<=1))
})
test('local sound reaches the harbour, forest and furnace',()=>{
  assert.ok(soundscape(1160,1,0,11).gulls>.9)
  assert.equal(soundscape(1160,1,0,23).gulls,0)
  assert.ok(soundscape(604,92,1171,11).forge>.85)
  assert.ok(soundscape(0,40,290,8).forest>.8)
  for(const k of ['warbler','leaves'] as const){
    const wave=placeWave(k,44100)
    assert.ok(wave.some(v=>v>.01))
    assert.ok(wave.every(v=>Math.abs(v)<=1))
  }
})
test('smoke shares a local instance pool and vanishes off the roads',()=>{
  const {update,mesh}=fjordSmoke()
  update(1160,20,.1)
  assert.equal(mesh.count, 100) // Ten Vikstrand chimneys, ten puffs apiece.
  update(7,290,.1)
  assert.equal(mesh.count,10)
  update(-1000,600,.1)
  assert.ok(!mesh.visible)
})
test('a finger presses the offer itself, as a phone has no N',()=>{
  assert.equal(offered('N · Dress red deer'),'Dress red deer')
  assert.equal(offered('F · Hjalti · Shipmaster  ·  N · Sail to Westreach · 3 days'),'Sail to Westreach · 3 days')
  assert.equal(offered('Bull elk tracks · Northwest · N to inspect'),'Bull elk tracks · Northwest · Tap to inspect')
  for(const nothing of ['','F · Hjalti · Shipmaster','Back tomorrow · Load timber',directions(wayposts[0]!.x,wayposts[0]!.z)!])
    assert.equal(offered(nothing),undefined)
})
