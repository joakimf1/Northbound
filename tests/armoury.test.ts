import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Mesh, Object3D, PerspectiveCamera, Scene } from 'three'
import { newGame, load, snapshot } from '../src/save/session.ts'
import { armoury, javelin, ravenbite } from '../src/items/armoury.ts'
import { itemModel } from '../src/items/item-models.ts'
import { registry } from '../src/items/kit.ts'
import { throwingSpear } from '../src/combat/throw.ts'
import type { ArmsHost } from '../src/combat/arms.ts'
import { bautaStone } from '../src/world/routes.ts'
import { barrow } from '../src/world/barrow.ts'
import { Guard, parryWindow } from '../src/character/guard.ts'
import { Strike } from '../src/character/strike.ts'
import { Sheath } from '../src/character/draw.ts'
import { traders } from '../src/economy/traders.ts'

test('every new pattern has a working edge and only the four ordinary arms are sold',()=>{
  const smith=traders.find(t=>t.id==='ravnhavn:npc/smith')!
  for(const [id,weapon] of Object.entries(armoury)){
    const model=itemModel(registry.get(id))!
    assert.ok(model.children.length>10)
    assert.deepEqual(model.userData.blade,[weapon.start,weapon.tip])
    if(weapon.family!=='spear'){
      const bevel=model.children.find(o=>o instanceof Mesh && o.material.name==='Honed steel')
      assert.ok(bevel)
      const box=new Box3().setFromObject(bevel)
      assert.ok(box.min.z < model.userData.edgeOffset && box.max.z > model.userData.edgeOffset)
      assert.ok(box.max.z < 0, 'bevel must face the cutting direction')
    }
    assert.equal(smith.listings.some(l=>l.item===id && l.sells),id!==ravenbite)
  }
})

test('Ravnebitt waits for space, survives Continue and can only be claimed once',()=>{
  const game=newGame()
  const stone=barrow(game)
  game.clock.state.seconds=12*3600
  stone.defeat()
  assert.equal(stone.state(),'asleep')
  game.clock.state.seconds=21*3600
  assert.equal(stone.state(),'awake')
  assert.equal(stone.claim(bautaStone),undefined)
  stone.defeat()
  assert.equal(stone.claim({x:0,z:0}),undefined)
  const bag=game.bag.inventory
  while(bag.entries().length<bag.capacity)bag.addAll({item:javelin,count:1})
  assert.match(stone.claim(bautaStone)!,/room/)
  bag.take(javelin,1)
  assert.match(stone.claim(bautaStone)!,/Ravnebitt/)
  load(game,snapshot(game,undefined,'manual-1','Barrow'))
  assert.equal(stone.claim(bautaStone),undefined)
  assert.equal(game.bag.inventory.count(ravenbite),1)
})

test('a throw transfers exactly one spear, preserves the finish and does not replay a hit after Continue',()=>{
  const game=newGame()
  const {equipment,inventory}=game.bag
  const stack={item:javelin,count:1,variant:'Fjord',condition:.72}
  inventory.addAll(stack)
  equipment.equip(inventory,inventory.entries().find(e=>e.stack.item===javelin)!.index)
  const scene=new Scene()
  const host={game,scene,camera:new PerspectiveCamera(),say(){},redrawBag(){}}
  const spear=throwingSpear(host as unknown as ArmsHost)
  const item=new Object3D()
  item.position.y=1.4
  spear.release(item)
  assert.equal(equipment.mainHand(),undefined)
  let impacts=0
  spear.step(.1,true,()=>{ impacts++;return {kind:'scenery',fraction:.8} })
  load(game,snapshot(game,undefined,'manual-1','Thrown'))
  spear.step(.1,true,()=>{ impacts++;return undefined })
  assert.equal(impacts,1)
  assert.ok(spear.recover({x:0,y:0,z:0}))
  assert.equal(spear.recover({x:0,y:0,z:0}),false)
  assert.deepEqual(game.bag.inventory.entries().find(e=>e.stack.item===javelin)?.stack,stack)
  assert.equal(scene.children.length,0)
})

test('only a confirmed parry opens the counter and the heavy attack commits for longer',()=>{
  const guard=new Guard(),blade=new Sheath(),strike=new Strike()
  blade.setDrawn()
  guard.bonus=.09
  guard.update(.2,true,blade)
  guard.update(parryWindow+.04,true,blade)
  assert.equal(guard.parrying,true)
  assert.equal(guard.counter,0)
  guard.parried()
  guard.update(.1,false,blade)
  assert.ok(guard.counter>0)
  function duration(kind:'light'|'heavy'|'counter'){
    strike.reset()
    strike.press(blade,kind)
    let frames=0
    do{
      strike.update(1/60,blade)
      guard.update(1/60,false,blade,strike)
      frames++
    }while(strike.committed && frames<240)
    return frames
  }
  const counter=duration('counter')
  assert.equal(guard.counter,0)
  const light=duration('light')
  assert.ok(counter<light && light<duration('heavy'))
})
