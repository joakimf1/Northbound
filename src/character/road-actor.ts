import { AnimationMixer, Group, LoopOnce, type AnimationAction } from 'three'
import { regionalWorker } from './residents.ts'
import { foeAttacks, type FoeAttack } from '../combat/foe-attacks.ts'
import { foeBody } from './foe-body.ts'
import { brigand, letGo, type Fighter, type Person } from './brigands.ts'
import { frostfang } from './sparring-partner.ts'

/** The wind-up of an ambush, in seconds (src/combat/ambush.ts). */
const windup=.57
const attackOf=(clip:string)=>clip in foeAttacks ? clip as FoeAttack : undefined

export function roadActor(file:'merchant'|'guard'|'draug'|Person){
  const root=new Group()
  let mixer:AnimationMixer|undefined,playing:AnimationAction|undefined,loading=false
  const actions=new Map<string,AnimationAction>()
  const fighter=file!=='merchant' && file!=='guard'
  let drop:ReturnType<typeof letGo>|undefined
  let body:ReturnType<typeof foeBody>|undefined
  let attack:FoeAttack|undefined,asked='',time=0,count=0
  async function load(){
    loading=true
    const loaded:Fighter=await (file==='merchant'||file==='guard'?regionalWorker(file):file==='draug'?frostfang():brigand(file))
    const {root:model,clips}=loaded
    model.rotation.y=Math.PI
    model.traverse(node=>{node.layers.set(1);node.castShadow=true;node.receiveShadow=true;node.frustumCulled=false})
    root.add(model)
    if(loaded.weapon)drop=letGo(loaded.weapon,root)
    if(fighter)body=foeBody(root,model,loaded.weapon,loaded.shield)
    mixer=new AnimationMixer(model)
    for(const clip of clips){
      const action=mixer.clipAction(clip)
      if(['Hit_React','Hit_React_2','Surrender'].includes(clip.name)){
        action.setLoop(LoopOnce,1)
        action.clampWhenFinished=true
      }
      actions.set(clip.name,action)
    }
  }
  root.visible=false
  return {root,get ready(){return !!mixer},
    /** `clip` is one of his clips, or an attack (src/combat/foe-attacks.ts). `floor` is the height of the ground. */
    show(dt:number,clip:string,rate=1,floor:(x:number,z:number)=>number=()=>root.position.y){
      if(!loading)void load().catch(e=>console.warn('Road actor unavailable',file,e))
      body?.restore()
      const begins=clip!==asked ? attackOf(clip) : undefined
      asked=clip
      if(begins){
        attack=begins
        time=0
        count++
      }
      const struck=/^Hit_React|^Surrender/.test(clip)
      if(attack){
        const {hits,length}=foeAttacks[attack]
        // The axe comes down as the wind-up of an ambush ends.
        time+=dt*hits[0]![0]/windup
        // A stroke that has landed is carried through before he moves on.
        const spent=hits.at(-1)![1]+.28
        if(struck || time>=length || (clip==='Walking' && time>=spent))attack=undefined
      }
      const next=actions.get(attack || attackOf(clip) ? 'Alert' : clip)??actions.get('Idle')??actions.get('Idle_12')
      if(!next || !mixer)return
      root.visible=true
      drop?.(clip==='Surrender',dt)
      if(playing!==next){
        next.reset().setEffectiveWeight(1).play()
        if(playing)next.crossFadeFrom(playing,.18,false)
        playing=next
      }
      playing.timeScale=rate
      mixer.update(dt)
      if(!body)return
      root.updateMatrixWorld(true)
      body.update(dt,{guard:!attack && playing===actions.get('Alert'),attack,time,count,taken:struck},floor)
    }}
}
