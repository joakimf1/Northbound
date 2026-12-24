import { Mesh, MeshStandardMaterial, PointLight, type Scene } from 'three'
import { fallRig } from '../character/fall.ts'
import { roadActor } from '../character/road-actor.ts'
import { hitZone } from '../combat/contact.ts'
import type { Contact } from '../combat/sweep.ts'
import { Ambush, type Defence } from '../combat/ambush.ts'
import type { GameState } from '../save/session.ts'
import { barrow, barrowHome } from './barrow.ts'
import type { Strike } from '../character/strike.ts'
import { bautaStone } from './routes.ts'
import { forged } from '../items/forged.ts'
import { ravenbite } from '../items/armoury.ts'

export function barrowWatch(scene:Scene,game:GameState,strike:Strike,ground:(x:number,z:number)=>number,
  say:(line:string)=>void, feedback:(s:'swing'|'hurt'|'block'|'hit'|'parry')=>void) {
  const stone=barrow(game)
  const draug=roadActor('draug')
  const axe=forged(ravenbite)
  const x=bautaStone.x-1,z=bautaStone.z+.35
  axe.position.set(x,ground(x,z)+.28,z)
  axe.rotation.set(.23,.5,-.42)
  axe.traverse(o=>o.layers.set(1))
  axe.visible=false
  const glow=new PointLight(0x9bd5ec,3.8,4.5,1.7)
  glow.visible=false
  scene.add(draug.root,axe,glow)
  // The dead do not tire: more than any raider can take.
  const wake=()=>new Ambush(barrowHome,'axe',{health:8})
  let fight=wake()
  let collapse: ReturnType<typeof fallRig>
  let linger = 0
  let loaded=game.deltas, tinted=false, awake=false
  /** Where the player stood last, and so where the blows come from. */
  let last={x:0,z:0}
  const capsule={x:0,z:0,y0:0,y1:0,radius:.36}
  const active=()=>awake && draug.ready && draug.root.visible && fight.health>0
  function struck(contact:Contact){
    if(!active())return
    const {mighty,force,opens}=strike.blow
    const told=fight.strike(mighty ? 2 : 1,hitZone(contact.point[1]-draug.root.position.y),force,{from:last,opens})
    if(!told)return
    if(told==='caught'){
      strike.contact(true)
      feedback('block')
      return
    }
    feedback('hit')
    if (!fight.health) {
      stone.defeat()
      collapse = fallRig(draug.root, ground)
      linger = 1.65
      say('The draug fades. Return to the stone and press N.')
    }
  }
  function update(dt:number,at:{x:number;z:number},outside:boolean,defence:Defence,guardYaw?:number){
    collapse?.restore()
    last={x:at.x,z:at.z}
    if(loaded!==game.deltas){
      linger = 0
      loaded=game.deltas
      fight=wake()
    }
    glow.visible=false
    const close=outside && Math.hypot(at.x-barrowHome.x,at.z-barrowHome.z)<13
    const state=stone.state()
    axe.visible=outside && state==='open'
    if (linger > 0 && close) {
      linger = Math.max(0, linger - dt)
      // Keep the fallen pose until the spirit has fully faded.
      collapse?.update(1, dt, draug.root.rotation.y)
      draug.root.traverse(o => {
        if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) {
          o.material.transparent = true
          o.material.opacity = Math.min(1, linger / .72)
        }
      })
      if (linger > 0) return
    }
    if (collapse) {
      linger = 0
      collapse = undefined
      draug.root.traverse(o => {
        if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) {
          o.material.transparent = false
          o.material.opacity = 1
        }
      })
    }
    if(!close || state!=='awake'){
      if(awake) fight=wake()
      awake=false
      draug.root.visible=false
      return
    }
    awake=true
    if(draug.ready && !tinted){
      // Only the spirit instance gets the cold, oxidised finish.
      draug.root.traverse(o=>{
        if(o instanceof Mesh && o.material instanceof MeshStandardMaterial){
          const m=o.material.clone()
          m.color.set(0xcce7ea)
          m.emissive.set(0x051115)
          o.material=m
        }
      })
      tinted=true
    }
    if(draug.ready && dt>0){
      const result=fight.step(at,undefined,defence,dt,guardYaw)
      if(result==='swing')feedback('swing')
      if(result==='parry')feedback('parry')
      if(result==='block')feedback('block')
      if(result==='hit'||result==='defeat') {
        feedback('hurt')
        if(result==='defeat'){
          game.clock.skip(8*3600)
          say('The draug drives you away. Eight hours pass before you recover.')
          draug.root.visible=false
          return
        }
        say('Draug · '+(3-fight.hits)+' hits before defeat')
      }
    }
    const p=fight.at
    const y=ground(p.x,p.z)
    draug.root.position.set(p.x,y,p.z)
    draug.root.rotation.y=fight.facing
    glow.visible=draug.ready
    glow.position.set(p.x+.95*Math.sin(draug.root.rotation.y+Math.PI+.65),y+2,
      p.z+.95*Math.cos(draug.root.rotation.y+Math.PI+.65))
    draug.show(dt,fight.clip,{floor:ground,blows:fight.blows,tempo:fight.tempo,covers:fight.covers,caught:fight.caught})
    Object.assign(capsule,{...p,y0:y+.36,y1:y+1.5})
  }
  const health=()=>({name:'Draug',hp:fight.health,max:fight.max,player:3-fight.hits,warning:fight.attacking,engaged:active()})
  const bodies=()=>active()?[{id:'ravnhavn:barrow/draug',...fight.at,y:draug.root.position.y,stature:1.85}]:[]
  return {stone,update,bodies,target:{id:'ravnhavn:barrow/draug',capsule,active,struck,health}}
}
