import { type Scene, type Group } from 'three'
import { roadActor } from '../character/road-actor.ts'
import { bandOn, type Raider } from '../npc/raiders.ts'
import { RoadBand } from '../combat/road-band.ts'
import type { Manner } from '../combat/manners.ts'
import { hitZone } from '../combat/contact.ts'
import type { Contact } from '../combat/sweep.ts'
import type { Strike } from '../character/strike.ts'
import { footing, type Round } from './footing.ts'
import { approach, type Defence, type Quarry } from '../combat/ambush.ts'
import { advance, along, bounty, camp, cargo, collect, distance, due, enlist, fine,
  lines, watchPlan, patrolled, position, progress, rob, run, safe, safeId, wanted } from '../economy/caravans.ts'
import { silver } from '../economy/trade.ts'
import type { GameState } from '../save/session.ts'
import type { Spot } from '../ui/navigation.ts'
import type { RoadMark } from '../ui/fjord-chart.ts'
import { materials } from './fjord-carpentry.ts'
import { hitch, horseCart, hideout } from './road-props.ts'
import { beast, still } from './beasts.ts'
import { regionHeight } from './region.ts'

export function roadMarks(game:GameState) {
  const marks:RoadMark[]=[]
  for(const l of lines){
    const p=position(game,l)
    if(p)marks.push({...p,kind:'wagon'})
    if(patrolled(game,l))marks.push({...camp(l),kind:'watch'})
    else if(!safe(game,l))marks.push({...camp(l),kind:'raider'})
  }
  return marks
}
function place(group:Group,p:Spot,yaw:number){
  group.position.set(p.x,regionHeight(p.x,p.z),p.z)
  group.rotation.y=yaw
}
const face=(p:Spot,q:Spot)=>Math.atan2(p.x-q.x,p.z-q.z)
/** The most who wait at one camp. */
const most=2
/** `from` is where the blow came from that knocked the player's guard open. */
export type Feedback=(sound:'parry'|'hurt'|'hit'|'swing'|'block'|'opened',from?:Spot)=>void
export function roadTraffic(scene:Scene,g:GameState,enabled:()=>boolean,player:()=>Spot,
  trade:(id:string)=>void,say:(s:string)=>void,refresh:()=>void,feedback:Feedback, strike?:Pick<Strike,'blow'|'contact'>){
  const mat=materials()
  // Someone is loaded the first time he is out, and is the same one after that.
  const people=new Map<string,ReturnType<typeof roadActor>>()
  function actorOf({person,manner}:Raider){
    const key=person+' '+manner
    let actor=people.get(key)
    if(!actor){
      people.set(key,actor=roadActor(person,manner))
      scene.add(actor.root)
    }
    return actor
  }
  const hint=document.createElement('div')
  hint.setAttribute('role','status')
  hint.id='road-traffic'
  hint.hidden=true
  document.body.append(hint)
  function report(text:string){say(text);refresh()}
  const routes=lines.map((l,i)=>{
    const origin=camp(l),centre=along(l,l.attack)
    const tent=hideout(mat),wagon=horseCart(mat,[0x41666b,0x944934,0x616048][i]!)
    const guard=roadActor('guard'),merchant=roadActor('merchant')
    const horse=beast('carthorse',i),stance=still({seed:i*1.9})
    let walked=0,pace=0
    const id='hrafnfjord:raider/'+l.id
    tent.name='Watch fire · '+l.name
    wagon.root.name=l.name
    const home={x:origin.x*.55+centre.x*.45+1.5*Math.cos(face(centre,origin)),
      z:origin.z*.55+centre.z*.45-1.5*Math.sin(face(centre,origin))}
    place(tent,origin,face(centre,origin))
    // The tent, its barrel and the fire in front of it, and the wagon while it is here.
    const pitch=face(centre,origin),aside=(x:number,z:number,radius:number):Round=>({
      x:origin.x+Math.cos(pitch)*x+Math.sin(pitch)*z,z:origin.z-Math.sin(pitch)*x+Math.cos(pitch)*z,radius})
    const fixed=[aside(0,-.9,1.6),aside(0,.9,1.6),aside(1.8,-1.28,.3),aside(0,3,.55)]
    const cart:Round[]=[]
    const ground=footing(()=>cart.length ? [...fixed,...cart] : fixed)
    let raiders:readonly Raider[]=[],met=-1
    /** Another band than the calendar's, whatever the watch does, until it is beaten (src/dev/tools.ts). */
    let chosen:readonly Raider[]|undefined
    function resetBand(){
      met=g.clock.date.dayNumber
      raiders=chosen ?? bandOn(l.id,met)
      return new RoadBand(home,raiders.map(r=>r.manner),{ground})
    }
    let yieldTime=0
    let band=resetBand(), memory=g.deltas, chasing:Spot|undefined
    const slots=Array.from({length:most},(_,index)=>{
      const capsule={x:home.x,z:home.z,y0:0,y1:0,radius:.34}
      const one=()=>band.members[index]
      const actor=()=>raiders[index] && people.get(raiders[index].person+' '+raiders[index].manner)
      const active=()=>!!one()?.health && !!actor()?.root.visible && actor()!.ready && enabled() && !safe(g,l)
      function struck(contact?:Contact){
        if(!active())return
        const zone=contact ? hitZone(contact.point[1]-actor()!.root.position.y) : 'body'
        const blow=contact && strike?.blow
        const told=band.strike(index,zone,blow?.force,!contact || blow?.mighty ? 2 : 1,contact && {from:player(),opens:blow?.opens})
        if(!told)return
        if(told==='caught'){
          strike?.contact(true)
          feedback('block')
          return
        }
        feedback('hit')
        if(told==='opened'){
          say(one()!.fighting.shield ? 'His shield is out of the way. Strike now.' : 'His guard is open. Strike now.')
          return
        }
        if(band.cleared && bounty(g,l)){
          chosen=undefined
          yieldTime=5
          report(l.name+' clear for one day. Bounty: 9 silver.'+(due(g)?' Make room and press Y.':''))
        } else if (!one()!.health) say('One raider yields. Watch the other.')
      }
      const health=()=>({name:one()?.fighting.name ?? '',hp:one()?.health ?? 0,max:one()?.max ?? 1,
        player:3-band.hits,warning:!!one()?.attacking,engaged:active()})
      return {bleeds:true,id:index ? id+'/flank' : id,get actor(){return actor()},capsule,active,struck,health,
        /** How he fights, while he is after the player. */
        get facing():Manner|undefined{return active() && one()!.wary ? one()!.manner : undefined}}
    })
    for(const prop of [tent,wagon.root])prop.traverse(node=>node.layers.set(1))
    horse.root.visible=false
    scene.add(tent,wagon.root,guard.root,merchant.root,horse.root)
    function update(dt:number,at:Quarry,outside:boolean,defence:Defence,tick:boolean,guardYaw?:number){
      // Others wait there another day, but nobody is swapped before the player's eyes.
      const near=outside && distance(at,origin)<88
      if(memory!==g.deltas || (!near && met!==g.clock.date.dayNumber)){
        memory=g.deltas
        band=resetBand()
        yieldTime=0
        chasing=undefined
      }
      if(tick){
        const message=advance(g,l,outside?at:undefined)
        if(message)report(message)
      }
      const p=position(g,l)
      tent.visible=near
      wagon.root.visible=horse.root.visible=!!p && outside && distance(p,at)<85
      guard.root.visible=merchant.root.visible=false
      for(const slot of slots)if(slot.actor)slot.actor.root.visible=false
      cart.length=0
      if(p && wagon.root.visible){
        const metres=progress(g,l,run(g,l)!)
        const nose=along(l,metres+1.6),tail=along(l,metres-.75)
        const yaw=face(tail,nose)
        place(wagon.root,p,yaw)
        wagon.root.rotation.order='YXZ'
        wagon.root.rotation.x=Math.atan2(regionHeight(nose.x,nose.z)-regionHeight(tail.x,tail.z),2.35)
        wagon.wheels.rotation.x=-metres/.47
        wagon.goods.visible=cargo(g,l)>0
        // The horse goes ahead between the shafts, the merchant at its head.
        const ahead=(z:number,left=0)=>({x:p.x-Math.sin(yaw)*z-Math.cos(yaw)*left,z:p.z-Math.cos(yaw)*z+Math.sin(yaw)*left})
        const stand=ahead(hitch),y=regionHeight(stand.x,stand.z)
        cart.push({...p,radius:.92},{...ahead(hitch*.55),radius:.6},{...stand,radius:.72},{...ahead(hitch+.85,-.86),radius:.3})
        place(horse.root,stand,yaw+Math.PI)
        const step=metres-walked
        walked=metres
        // A load or a jump in time is not a stride.
        const speed=dt>0 && step>0 && step<2 ? Math.min(2.4,step/dt) : 0
        pace+=(speed-pace)*Math.min(1,dt*5)
        stance.speed=pace
        stance.phase=horse.stride(pace*dt,pace)
        stance.time=g.clock.state.seconds/g.clock.rate
        stance.look=.18*Math.sin(stance.time*.4+i)
        stance.ground=(left,front)=>{const q=ahead(hitch+front,left);return regionHeight(q.x,q.z)-y}
        horse.update(stance,distance(stand,at))
        place(merchant.root,ahead(hitch+.85,-.86),yaw)
        merchant.show(dt,'Walking',{rate:g.clock.rate/l.secondsPerMetre/1.5})
      }
      if(!near)return
      const watched=!chosen && patrolled(g,l)
      if(watched || wanted(g)){
        const plan=watchPlan(g.clock.date.dayNumber,l)
        const phase=g.clock.state.seconds/(plan.reach*18)+plan.phase
        const post=along(l,l.attack+Math.sin(phase)*plan.reach)
        if(wanted(g) && distance(at,centre)<34 && enabled()){
          chasing??={...post}
          approach(chasing,at,3.45,dt)
          if(distance(at,chasing)<1.55){
            const paid=fine(g)
            report('Robbery fine: '+paid+' silver. The watch lets you go.')
          }
        }else if(!wanted(g))chasing=undefined
        const patrol=chasing??post
        place(guard.root,patrol,chasing?face(patrol,at):post.yaw+(Math.cos(phase)<0?Math.PI:0))
        guard.show(dt,'Walking',{rate:chasing?1.55:1})
      }
      yieldTime=Math.max(0,yieldTime-dt)
      if (watched || (safe(g,l) && !yieldTime)) return
      if (band.cleared && !safe(g,l)) band=resetBand()
      const actors=raiders.map(actorOf)
      if(enabled() && actors.every(a=>a.ready) && distance(at,centre)<49){
        const event=band.step(at,p,defence,dt,guardYaw)
        if(event==='swing')feedback('swing')
        if(event==='block'||event==='parry'){
          feedback(event)
          if(event==='parry')say('Parried! Strike now.')
        }
        if(event==='opened'){
          feedback('opened',band.leader.at)
          say(defence==='none' ? 'He drives you back.' : 'He knocks your guard aside.')
        }
        if(event==='hit'||event==='defeat'){
          feedback('hurt')
          if(event==='defeat'){
            const lost=Math.min(6,g.bag.inventory.count(silver))
            if(lost)g.bag.inventory.take(silver,lost)
            report('The raider takes '+lost+' silver. You have a moment to escape.')
          }else say('Ambush! '+(3-band.hits)+' hits before defeat. B to guard.')
        }
      }
      actors.forEach((actor,index)=>{
        const member=band.members[index]!
        const foe=member.at
        place(actor.root,foe,member.facing)
        actor.show(dt,member.health ? member.clip : 'Surrender',{rate:member.clip==='Walking'?1.28:1,floor:regionHeight,
          blows:member.blows,tempo:member.tempo,wary:member.wary,covers:member.covers,caught:member.caught,crowded:member.inside})
        const y=actor.root.position.y
        Object.assign(slots[index]!.capsule,{x:foe.x,z:foe.z,y0:y+.35,y1:y+1.56})
      })
    }
    /** The horse is solid from chest to rump. */
    const horseBodies=()=>!horse.root.visible?[]:[.42,-.42].map((along,k)=>{
      const {position:{x,y,z},rotation}=horse.root
      return {id:l.id+'/horse/'+k,x:x+Math.sin(rotation.y)*along,y,z:z+Math.cos(rotation.y)*along,stature:1.5,footprint:.36}
    })
    return {update,horseBodies,targets:slots,meet(own:readonly Raider[]){
      g.deltas.revert(safeId(l))
      chosen=own
      band=resetBand()
      yieldTime=0
    },actors:[
      ...slots,{id:l.cart,actor:merchant},{id:'hrafnfjord:watchman/'+l.id,actor:guard},
    ]}
  })
  const targets=routes.flatMap(r=>r.targets)
  /** Slots whose actor changes with the day, so they are read and never kept. */
  const actors=routes.flatMap(r=>r.actors)
  function nearest(){
    const at=player()
    return lines.find(l=>{const p=position(g,l);return p && distance(p,at)<=4})
  }
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||!['KeyY','KeyP'].includes(e.code)||
      e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||!enabled())return
    if(e.code==='KeyY' && due(g))return report(collect(g)?'Road pay collected.':'Make room for the silver.')
    const l=nearest()
    if(!l)return
    e.preventDefault()
    if(e.code==='KeyY')return trade(l.cart)
    if(e.shiftKey)return report(rob(g,l,player())?'Cargo stolen. Wanted for a day.':'No cargo or no room in your pack.')
    say(enlist(g,l,player())?'Stay within 13 m for at least 120 m and see the load home. Clear unguarded camps.':'Already escorting or too near the end.')
  })
  let last=-Infinity,world=g.deltas
  return {targets,
    actor:(id:string)=>actors.find(a=>a.id===id)?.actor?.root,
    bodies:()=>[
      ...actors.flatMap(({actor,id})=>{
        if(!actor?.root.visible || distance(actor.root.position,player())>=45)return []
        const {x,y,z}=actor.root.position
        return [{id,x,y,z,stature:1.79}]
      }),
      ...routes.flatMap(r=>r.horseBodies()).filter(b=>distance(b,player())<45),
    ],
    arrow(id:string){
      const target=targets.find(t=>t.id===id && t.active())
      target?.struck()
      return !!target
    },
    /** How the nearest raider fights who is after the player. */
    get facing(){
      const at=player()
      return targets.filter(t=>t.facing).sort((a,b)=>distance(a.capsule,at)-distance(b.capsule,at))[0]?.facing
    },
    /** Has these wait at the first camp until they are beaten. */
    meet(band:readonly Raider[]){routes[0]!.meet(band)},
    update(dt:number,at:Quarry,outside:boolean,defence:Defence,guardYaw?:number){
      const now=g.clock.state.seconds
      const tick=world!==g.deltas || Math.abs(now-last)>=3
      if(tick){last=now;world=g.deltas}
      for(const route of routes)route.update(dt,at,outside,defence,tick,guardYaw)
      const l=enabled()?nearest():undefined
      let text=''
      if(l){
        const state=run(g,l)!
        const metres=progress(g,l,state)
        const escort=state.escort?(state.walked>=120?'Escorted · Stay until arrival':'Escorted '+Math.floor(state.walked)+'/120 m'):
          metres<=l.total-120?'P · Escort for 12 silver':''
        text=l.route+'\n'+['Y · Trade',escort,'Shift+P · Rob'].filter(Boolean).join('     ')
      }else if(enabled()){
        const who=targets.filter(t=>t.active() && distance(at,t.capsule)<16).map(t=>t.health().name)
        if(who.length)text=[who[0],...who.slice(1).map(n=>n.toLowerCase())].join(' and ')+'   ·   9 silver bounty   ·   B to guard'
      }
      if(hint.textContent!==text)hint.textContent=text
      hint.hidden=!text
    }}
}
