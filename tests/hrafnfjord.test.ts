import { sellGoods, silver } from '../src/economy/trade.ts'
import { goods,fishMarket,pitMarket } from '../src/economy/traders.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keysAt, regionHeight, limit } from '../src/world/region.ts'
import { berth, landing, sites, roads, seaLane, solids } from '../src/world/hrafnfjord.ts'
import { complete, jobs, nearest, remaining } from '../src/world/road-jobs.ts'
import { sailingTrip, sailingWater, sailingBoatId } from '../src/seafaring/sailing-trip.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { hrafnfjord } from '../src/ui/map/hrafnfjord.ts'

test('all four corners stream within the 4 km square',()=>{
  assert.equal(limit,2000)
  for(const x of [-1999,1999]) for(const z of [-1999,1999])
    assert.equal(keysAt(x,z,1).length,4)
})
test('the chart has all three settlements and every roadside stop where they are',()=>{
  const {signs,bounds,height}=hrafnfjord({trees:[]})
  for(const name of ['Ravnhavn','Vikstrand','Ironwood'])
    assert.ok(signs.some(s=>s.kind==='town' && s.name===name))
  for(const s of sites){
    const sign=signs.find(p=>p.id===s.id)!
    assert.deepEqual([sign.x,sign.z,sign.name],[s.x,s.z,s.name])
  }
  assert.equal(new Set(signs.map(s=>s.id)).size,signs.length)
  for(const s of signs)assert.ok(s.x>bounds.x0 && s.x<bounds.x1 && s.z>bounds.z0 && s.z<bounds.z1 && Number.isFinite(height(s.x,s.z)))
})
test('the cart roads are continuous, grade limited, and clear of houses',()=>{
  for(const path of roads)for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1]!,[c,d]=path[i]!,length=Math.hypot(c-a,d-b)
    let last=regionHeight(a,b)
    for(let t=1;t<length;t++){
      const x=a+(c-a)*t/length,z=b+(d-b)*t/length
      const level=regionHeight(x,z)
      assert.ok(Math.abs(level-last)<.55 && level>0)
      assert.ok(!solids.some(p=>Math.abs(p.x-x)<p.w/2+.4 && Math.abs(p.z-z)<p.d/2+.4))
      last=level
    }
  }
})
test('coastal lane has keel clearance and the third berth persists',()=>{
  for(let i=1;i<seaLane.length;i++){
    const [a,b]=seaLane[i-1]!,[c,d]=seaLane[i]!
    const length=Math.hypot(c-a,d-b)
    for(let j=0;j<=length;j++)
      assert.ok(sailingWater(regionHeight,{x:a+(c-a)*j/length,z:b+(d-b)*j/length,
        yaw:Math.atan2(a-c,b-d)}),String(j))
  }
  const game=newGame(),boat=sailingTrip(game,regionHeight)
  boat.restore([berth.x,berth.z,0,0,0])
  assert.ok(boat.aboard)
  boat.interact()
  assert.deepEqual(boat.landing,landing)
  boat.save()
  boat.restore(game.deltas.get(sailingBoatId))
  assert.ok(!boat.aboard && boat.canApproach({...landing,grounded:true}))
})
test('each of the 18 roadside stops pays once, including across saves',()=>{
  const state=newGame()
  assert.equal(sites.length,18)
  for(const s of sites){
    const job=nearest(s)!
    assert.equal(job.id,s.id)
    complete(state,job)
    assert.equal(remaining(state,job),0)
  }
  const resumed=newGame()
  load(resumed,snapshot(state,undefined,'manual-1','road'))
  for(const s of sites)assert.equal(complete(resumed,nearest(s)!),'Already searched.')
})
test('local production and trade consume inputs, settle in silver and reset daily',()=>{
  const game=newGame(),inv=game.bag.inventory
  const run=(id:string)=>complete(game,jobs.find(j=>j.id===id)!)
  const start=inv.count('northbound:iron-bar')
  run('bloom')
  assert.equal(inv.count('northbound:iron-bar'),start)
  const before=inv.count(silver)
  run('mine');run('bloom');sellGoods(game,fishMarket,goods.iron,1)
  assert.equal(inv.count('northbound:iron-bar'),start)
  assert.equal(inv.count('northbound:iron-ore'),0)
  assert.ok(inv.count(silver)>before)
  const paid=inv.count(silver)
  run('curing');sellGoods(game,pitMarket,goods.driedFish,2)
  assert.ok(inv.count(silver)>paid)
  run('curing');run('curing')
  assert.equal(run('curing'),'Come back tomorrow.')
  game.clock.skip(86400)
  assert.equal(run('curing'),'+2 dried fish')
})
