import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sheath } from '../src/character/draw.ts'
import { Strike } from '../src/character/strike.ts'
import { Guard } from '../src/character/guard.ts'
import { Sparring } from '../src/combat/sparring.ts'
import { Ambush } from '../src/combat/ambush.ts'
import { RoadBand } from '../src/combat/road-band.ts'
import { hitZone } from '../src/combat/contact.ts'

const player={x:0,z:0}

test('a side guard can catch a flank, but never a blow from behind',()=>{
  const blade=new Sheath()
  blade.setDrawn()
  const guard=new Guard()
  guard.update(.2,true,blade,undefined,1)
  const swing=(x:number,z:number,yaw:number)=>{
    const foe=new Ambush({x,z})
    assert.equal(foe.step(player,undefined,'none',.01),'swing')
    return foe.step(player,undefined,'parry',.6,yaw)
  }
  assert.equal(swing(-1,-.3,0),'hit')
  assert.equal(swing(-1,-.3,guard.angle),'parry')
  assert.equal(swing(-1,0,guard.angle),'block')
  assert.equal(swing(0,1,guard.angle),'hit')
  guard.reset()
  assert.equal(guard.angle,0)
})

test('kick contact is confined to the extension and interrupts a raised shield',()=>{
  const blade=new Sheath(),strike=new Strike()
  blade.setDrawn()
  strike.press(blade,'kick')
  strike.update(.01,blade)
  assert.ok(!strike.cutting)
  strike.update(.25,blade)
  assert.equal(strike.turn,0)
  assert.ok(strike.cutting)
  const foe=new Sparring({...player,yaw:0})
  foe.state='block'
  assert.equal(foe.struck('body'),'blocked')
  assert.equal(foe.struck('body',true),'touched')
  strike.update(.2,blade)
  assert.ok(!strike.cutting)
})

test('contact height distinguishes head, torso and legs',()=>{
  assert.deepEqual([.51,1.07,1.52].map(hitZone),['legs','body','head'])
  const raider=new Ambush({x:1,z:0})
  raider.strike(1,'head')
  assert.equal(raider.clip,'Hit_React_2')
  raider.strike(1,'legs')
  assert.equal(raider.step(player,undefined,'none',.68),undefined)
})

test('high road raiders take turns, share hits and give ground after defeat',()=>{
  const band=new RoadBand({x:1,z:0},true)
  const attackers=new Set<number>()
  let hits=0
  for(let i=0;i<1200;i++) {
    const event=band.step(player,undefined,'none',1/60)
    const attacking=band.members.filter(m=>m.attacking)
    assert.ok(attacking.length<=1)
    if(event==='swing')attackers.add(band.members.findIndex(m=>m.attacking))
    if(event==='hit')hits++
    if(event==='defeat')break
  }
  assert.equal(attackers.size,2)
  assert.equal(hits,2)
  assert.ok(!band.strike(0,'body') && !band.strike(1,'body'))
  for(let i=0;i<60;i++)assert.equal(band.step(player,undefined,'none',.1),undefined)
})

test('a wounded survivor surrenders and cannot award another victory',()=>{
  const band=new RoadBand(player,true)
  // The flanker falls first, after five blows; three on the other leave him two.
  for (const i of [1,1,1,1,0,0,0])assert.ok(band.strike(i,'body'))
  assert.ok(!band.cleared)
  assert.ok(band.strike(1,'body'))
  assert.ok(band.cleared)
  assert.ok(!band.strike(0,'body'))
})

test('raiders, the draug and a sparring partner separate even from the same starting point', () => {
  const foe = new Ambush(player)
  const band = new RoadBand(player, true)
  const brand = new Sparring({ ...player, yaw: 0 })
  for (let i = 0; i < 180; i++) {
    const p = { x: 0.017 * i, z: 0 }
    foe.step(p, undefined, 'up', 1 / 60)
    band.step(p, undefined, 'up', 1 / 60)
    brand.update(1 / 60, { ...p, armed: true, strikes: false, striking: false })
    for (const q of [foe, ...band.members]) assert.ok(Math.hypot(q.at.x - p.x, q.at.z - p.z) > 0.96)
    assert.ok(Math.hypot(brand.x - p.x, brand.z - p.z) > 0.77)
    const [a, b] = band.members
    assert.ok(Math.hypot(a!.at.x - b!.at.x, a!.at.z - b!.at.z) > 1.13)
  }
})

test('the ambusher commits to a direction and can be sidestepped', () => {
  const foe = new Ambush({ x: 0, z: -1.3 })
  assert.equal(foe.step(player, undefined, 'none', 0.01), 'swing')
  assert.equal(foe.step({ x: 1.3, z: -1.3 }, undefined, 'none', 0.6), 'miss')
  assert.equal(foe.hits, 0)
})
