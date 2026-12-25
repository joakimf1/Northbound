import { AnimationMixer, Group, LoopOnce, type AnimationAction } from 'three'
import { regionalWorker } from './residents.ts'
import { foeAttacks, type FoeAttack } from '../combat/foe-attacks.ts'
import type { Manner } from '../combat/manners.ts'
import { foeBody } from './foe-body.ts'
import { foeLegs, paces, setsOff } from './foe-legs.ts'
import { cast } from './figures.ts'
import { travellerStrides } from './meshy.ts'
import type { Blow } from './reactions.ts'
import { brigand, letGo, type Fighter, type Person } from './brigands.ts'
import { frostfang } from './sparring-partner.ts'

/** What a fight has him do besides the clip (src/combat/ambush.ts). */
export interface Doing {
  /** How fast a clip that is no attack runs. */
  rate?:number
  /** The height of the ground. */
  floor?:(x:number,z:number)=>number
  /** Counts the blows he has taken. */
  blows?:number
  /** Seconds of the attack as told for each second of the fight. */
  tempo?:number
  /** His weapon is up, and his face toward the player, whatever his feet do. */
  wary?:boolean
  /** Behind his shield, or his weapon, and how many blows he has caught there. */
  covers?:boolean
  caught?:number
  /** The player stands inside the point of his spear. */
  crowded?:boolean
}
/** Seconds from one clip to another. */
const changes=.18
/** Blows are told (foe-body.ts), not played as clips. */
const blowOf:Partial<Record<string,Blow>>={Hit_React:'doubled',Hit_React_2:'rocked',Reeled:'reeled'}
const attackOf=(clip:string)=>clip in foeAttacks ? clip as FoeAttack : undefined

export function roadActor(file:'merchant'|'guard'|'draug'|Person,manner?:Manner){
  const root=new Group()
  let mixer:AnimationMixer|undefined,playing:AnimationAction|undefined,loading=false
  const actions=new Map<string,AnimationAction>()
  /** 0–1: how far each clip has him, while one takes over from another. */
  const shares=new Map<AnimationAction,number>()
  /**
   * Gives `next` more of him and the others less, `from` so far into it. He
   * changes his mind in the middle of a change, so nothing starts anew that
   * still has a share.
   */
  function turnTo(next:AnimationAction,dt:number,from=0){
    if(!shares.has(next)){
      next.reset().play().time=from
      shares.set(next,shares.size ? 0 : 1)
    }
    playing=next
    let sum=0
    for(const [action,share] of shares){
      const now=Math.min(1,Math.max(0,share+(action===next ? dt : -dt)/changes))
      shares.set(action,now)
      sum+=now
    }
    for(const [action,share] of shares){
      if(share || action===next)action.setEffectiveWeight(sum ? share/sum : 1)
      else{
        action.stop()
        shares.delete(action)
      }
    }
  }
  const fighter=file!=='merchant' && file!=='guard'
  let drop:ReturnType<typeof letGo>|undefined
  let body:ReturnType<typeof foeBody>|undefined
  let legs:ReturnType<typeof foeLegs>|undefined
  /** With both hands on it, or a shield on the arm, the weapon is always carried ready. */
  let ready=false
  let attack:FoeAttack|undefined,asked='',time=0,count=0
  async function load(){
    loading=true
    const own=file!=='merchant'&&file!=='guard'&&file!=='draug'
    const loaded:Fighter=await (own?brigand(file,manner):file==='draug'?frostfang():regionalWorker(file))
    const {root:model}=loaded
    let {clips}=loaded
    if(own){
      const strides=await travellerStrides(model)
      const {walkCycle}=cast(file)
      clips=[...clips,...strides.clips]
      legs=foeLegs(root,model,paces(clips,strides.size,walkCycle,walkCycle*1.75),setsOff(model,clips))
      ready=loaded.grip!=='one' || !!loaded.shield
    }
    model.rotation.y=Math.PI
    model.traverse(node=>{node.layers.set(1);node.castShadow=true;node.receiveShadow=true;node.frustumCulled=false})
    root.add(model)
    if(loaded.weapon)drop=letGo(loaded.weapon,root)
    if(fighter)body=foeBody(root,model,loaded.weapon,loaded.shield,loaded.grip)
    mixer=new AnimationMixer(model)
    for(const clip of clips){
      const action=mixer.clipAction(clip)
      if(clip.name==='Surrender'){
        action.setLoop(LoopOnce,1)
        action.clampWhenFinished=true
      }
      actions.set(clip.name,action)
    }
  }
  root.visible=false
  return {root,get ready(){return !!mixer},
    /** `clip` is one of his clips, or an attack (src/combat/foe-attacks.ts). */
    show(dt:number,clip:string,{rate=1,floor=()=>root.position.y,blows=0,tempo=1,wary=false,covers=false,caught=0,crowded=false}:Doing={}){
      if(!loading)void load().catch(e=>console.warn('Road actor unavailable',file,e))
      body?.restore()
      legs?.restore()
      const begins=clip!==asked || (attack && attackOf(clip) && time>=foeAttacks[attack].length) ? attackOf(clip) : undefined
      asked=clip
      if(begins){
        attack=begins
        time=0
        count++
      }
      const yields=clip==='Surrender',id=fighter ? blowOf[clip] : undefined
      if(attack){
        const {hits,length}=foeAttacks[attack]
        // It lands as the wind-up of the fight ends.
        time+=dt*(time<hits.at(-1)![1] ? tempo : 1)
        // A stroke that has landed is carried through before he moves on.
        const spent=hits.at(-1)![1]+.28
        if(yields || id || time>=length || (clip==='Walking' && time>=spent))attack=undefined
      }
      const guard=(wary || ready) && !yields
      const goes=yields ? undefined : legs?.follow(dt,!!attack,!!id)
      if(yields)legs?.reset()
      const plain=guard && legs && !id ? goes?.clip??'Alert' : attack || id || attackOf(clip) ? 'Alert' : clip
      const next=actions.get(plain)??actions.get('Idle')??actions.get('Idle_12')
      if(!next || !mixer)return
      root.visible=true
      drop?.(yields,dt)
      turnTo(next,dt,plain===goes?.clip ? goes.from : 0)
      next.timeScale=guard && goes ? goes.rate : rate
      mixer.update(dt)
      if(!body)return
      root.updateMatrixWorld(true)
      if(!yields)legs?.turn()
      body.update(dt,{guard:guard || !attack && playing===actions.get('Alert'),attack,time,count,blocks:covers && !attack && !id,jolts:caught,crowded,
        blow:id && {id,count:blows},taken:yields,strides:legs?.strides},floor)
    }}
}
