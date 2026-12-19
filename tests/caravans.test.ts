import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newGame,snapshot,load } from '../src/save/session.ts'
import { advance,along,bounty,cargo,enlist,fine,lines,position,rob,run,safe,shortage,wanted } from '../src/economy/caravans.ts'
import { buyGoods,loadMarket,sellGoods,silver,tradeView } from '../src/economy/trade.ts'
import { traderFor } from '../src/economy/traders.ts'
import { jobs,remaining,complete } from '../src/world/road-jobs.ts'
import { Ambush } from '../src/combat/ambush.ts'
const salt=lines[0]!,fish=lines[1]!,iron=lines[2]!
const copy=(g:ReturnType<typeof newGame>)=>{
  const resumed=newGame()
  load(resumed,snapshot(g,undefined,'manual-1','road'))
  return resumed
}
test('a purchase on a wagon subtracts from the load delivered once, including after reload',()=>{
  const g=newGame()
  const stock=(id:string)=>loadMarket(g,traderFor(id)!).stock[fish.item]!
  g.clock.state.seconds=fish.start
  const before=stock(fish.from)
  advance(g,fish)
  assert.equal(stock(fish.from),before-3)
  g.bag.inventory.addAll({item:silver,count:20})
  buyGoods(g,fish.cart,fish.item,1)
  assert.equal(cargo(g,fish),2)
  const resumed=copy(g)
  resumed.clock.state.seconds=fish.finish
  const dest=()=>loadMarket(resumed,traderFor(fish.to)!).stock[fish.item]!
  const expected=dest()+2
  advance(resumed,fish)
  advance(resumed,fish)
  assert.equal(dest(),expected)
  assert.equal(cargo(resumed,fish),0)
  assert.equal(run(resumed,fish)?.status,'delivered')
})
test('raids interrupt food deliveries, raise prices and reduce furnace work until resupplied',()=>{
  const g=newGame()
  g.clock.state.seconds=86400+fish.start
  advance(g,fish)
  const price=()=>tradeView(g,fish.to)!.buy.find(o=>o.item===fish.item)!.price
  g.clock.state.seconds=86400+fish.raid+851
  const normal=price()
  advance(g,fish)
  assert.equal(run(g,fish)?.status,'lost')
  assert.ok(price()>normal)
  assert.ok(shortage(g,'fish'))
  const furnace=jobs.find(j=>j.id==='bloom')!
  assert.equal(remaining(g,furnace),2)
  g.bag.inventory.addAll({item:'northbound:iron-ore',count:2})
  complete(g,furnace)
  g.bag.inventory.addAll({item:fish.item,count:3})
  sellGoods(g,fish.to,fish.item,3)
  assert.equal(remaining(g,furnace),4)
})
test('only successful food sales restore a short shift, even after a day with surplus',()=>{
  const g=newGame()
  g.clock.state.seconds=fish.start
  advance(g,fish)
  g.clock.state.seconds=fish.finish+1
  advance(g,fish)
  g.clock.state.seconds=86400+fish.raid+851
  advance(g,fish)
  assert.ok(shortage(g,'fish'))
  const board='northbound:pine-board'
  g.bag.inventory.take(fish.item,g.bag.inventory.count(fish.item))
  g.bag.inventory.addAll({item:board,count:2})
  sellGoods(g,fish.to,board,2)
  sellGoods(g,fish.to,fish.item,20)
  assert.ok(shortage(g,'fish'))
  g.bag.inventory.addAll({item:fish.item,count:2})
  sellGoods(g,fish.to,fish.item,1)
  assert.ok(shortage(g,'fish'))
  sellGoods(g,fish.to,fish.item,1)
  assert.ok(!shortage(g,'fish'))
})
test('robbery is local, takes one load, persists, costs standing and draws one fine',()=>{
  const g=newGame()
  advance(g,salt)
  assert.equal(rob(g,salt,{x:100,z:100}),false)
  const p=position(g,salt)!
  const n=g.bag.inventory.count(salt.item)
  assert.ok(rob(g,salt,p))
  assert.equal(g.bag.inventory.count(salt.item),n+3)
  assert.equal(g.standing.friendshipWith(salt.from),-12)
  const h=copy(g)
  assert.ok(wanted(h))
  assert.equal(rob(h,salt,p),false)
  h.bag.inventory.addAll({item:silver,count:22})
  assert.equal(fine(h),18)
  assert.equal(fine(h),0)
  assert.ok(!wanted(h))
})
test('escort credits nearby steps, pays once at destination and rejects a time skip',()=>{
  for(const walk of [true,false]){
    const g=newGame()
    g.clock.state.seconds=iron.start
    advance(g,iron)
    assert.ok(enlist(g,iron,position(g,iron)!))
    assert.ok(bounty(g,iron))
    assert.ok(!bounty(g,iron))
    const h=copy(g)
    assert.ok(safe(h,iron))
    const pay=h.bag.inventory.count(silver)
    if(walk)for(let d=1;d<135;d++){
      h.clock.state.seconds=iron.start+d*iron.secondsPerMetre
      advance(h,iron,along(iron,d))
    }
    h.clock.state.seconds=iron.finish+1
    const end=along(iron,iron.total)
    advance(h,iron,end)
    advance(h,iron,end)
    assert.equal(h.bag.inventory.count(silver),pay+(walk?12:0))
    assert.equal(run(h,iron)?.status,'delivered')
    h.clock.skip(86400)
    assert.ok(!safe(h,iron))
  }
})
test('ambush telegraphs contact, rechecks range, accepts a guard or parry, and ends after three strikes',()=>{
  for(const guard of ['up','parry','none'] as const){
    const foe=new Ambush({x:1,z:0}),at={x:0,z:0}
    assert.equal(foe.step(at,undefined,guard,.1),'swing')
    assert.equal(foe.step(at,undefined,guard,.6),guard==='up'?'block':guard==='none'?'hit':'parry')
    assert.ok(foe.strike() && foe.strike() && foe.strike())
    assert.ok(!foe.strike())
  }
  const foe=new Ambush({x:0,z:0})
  foe.step({x:0,z:1},undefined,'none',.1)
  assert.equal(foe.step({x:0,z:3},undefined,'none',.6),'miss')
})
test('a merchant sold out on the road neither pays for an escort nor causes a raid',()=>{
  const g=newGame()
  advance(g,salt)
  g.bag.inventory.addAll({item:silver,count:90})
  buyGoods(g,salt.cart,salt.item,3)
  assert.equal(cargo(g,salt),0)
  assert.ok(!enlist(g,salt,along(salt,0)))
  assert.ok(!rob(g,salt,along(salt,0)))
  g.clock.state.seconds=salt.finish+1
  advance(g,salt)
  assert.equal(run(g,salt)?.status,'empty')
  assert.ok(!shortage(g,salt.id))
})
