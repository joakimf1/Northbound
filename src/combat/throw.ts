import { Vector3, type Object3D } from 'three'
import { javelin } from '../items/armoury.ts'
import { forged } from '../items/forged.ts'
import { applyFinish, finishFor } from '../items/finishes.ts'
import type { ItemStack } from '../items/inventory.ts'
import { fly, launch, type Flight, type Vec, type Hit } from './archery.ts'
import type { ArmsHost } from './arms.ts'

const key='ravnhavn:player/cast-spear'
const up=new Vector3(0,1,0)

// A saved throw has a recovery point even if the save happened in flight.
// Loading never replays its impact or duplicates the equipped copy.
export function throwingSpear(host:ArmsHost) {
  const {game,scene}=host
  const direction=new Vector3(), point=new Vector3()
  let loaded:typeof game.deltas|undefined
  let flight:Flight|undefined, node:Object3D|undefined, stack:ItemStack|undefined
  function clear(){
    node?.removeFromParent()
    node=flight=stack=undefined
  }
  function place(at:Vec,velocity?:Vec){
    if (!node) {
      node=forged(javelin)
      node.layers.set(1)
      node.traverse(o=>o.layers.set(1))
      applyFinish(node,finishFor(javelin,stack?.variant) ?? 'Original')
      scene.add(node)
    }
    if(velocity) direction.copy(velocity).normalize()
    else direction.set(.22,-1,.25).normalize()
    node.quaternion.setFromUnitVectors(up,direction)
    node.position.copy(at).addScaledVector(direction,-.94)
  }
  function sync(){
    if(loaded===game.deltas)return
    clear()
    loaded=game.deltas
    const data=loaded.get(key)
    if(!Array.isArray(data))return
    const [x,y,z,variant,condition]=data
    if(typeof x!=='number'||typeof y!=='number'||typeof z!=='number')return
    stack={item:javelin,count:1}
    if(typeof variant==='string' && game.bag.inventory.registry.get(javelin).variants?.includes(variant)) stack.variant=variant
    if(typeof condition==='number' && condition>=0 && condition<=1)stack.condition=condition
    place(point.set(x,y,z))
  }
  function save(at:Vec) {
    game.deltas.set(key,[at.x,at.y,at.z,stack?.variant??null,stack?.condition??null])
  }
  function release(item:Object3D) {
    sync()
    if(stack || game.bag.equipment.at('mainHand/0')?.item!==javelin)return
    stack=game.bag.equipment.releaseMainHand()
    const hand=item.getWorldPosition(point)
    host.camera.getWorldDirection(direction)
    direction.y+=.095
    flight=launch(hand,direction,0)
    save(hand)
    place(hand,flight.velocity)
    host.worn?.sync(game.bag.equipment)
    host.redrawBag()
  }
  function recover(at:Vec) {
    sync()
    if(!stack || !node)return false
    if(flight)return true
    const distance=Math.hypot(node.position.x-at.x,node.position.z-at.z)
    if(distance>3 && distance<50) host.say('Throwing spear · '+Math.round(distance)+' m away. Approach and press 4.')
    else if(!game.bag.inventory.addAll(stack)) host.say('Make room for the spear first.')
    else {
      game.deltas.revert(key)
      clear()
      host.redrawBag()
      host.say(distance>=50?'A traveller returned your spear.':'Throwing spear recovered.')
    }
    return true
  }
  function step(dt:number,outside:boolean,cast:(a:Vec,b:Vec)=>Hit|undefined){
    sync()
    if(node) node.visible=outside
    if(!outside || !flight)return
    for(let remaining=dt;remaining>0;remaining-=1/60){
      const hit=fly(flight,Math.min(remaining,1/60),cast)
      if(hit || flight.age>4){
        const at=flight.position
        const message=hit?.kind==='animal' && hit.id ? host.hunting?.hit(hit.id,'spear') : undefined
        if(hit?.kind==='resident' && hit.id)host.roadArrow(hit.id)
        host.say(message || 'Approach the spear and press 4 to retrieve it.')
        save(at)
        place(at)
        flight=undefined
        return
      }
    }
    place(flight.position,flight.velocity)
  }
  return {release,recover,step}
}
