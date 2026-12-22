import { AnimationMixer, Group, LoopOnce, type AnimationAction } from 'three'
import { regionalWorker } from './residents.ts'
import { chop } from './axe-chop.ts'
import { brigand, letGo, type Fighter, type Person } from './brigands.ts'
import { frostfang } from './sparring-partner.ts'

export function roadActor(file:'merchant'|'guard'|'draug'|Person){
  const root=new Group()
  let mixer:AnimationMixer|undefined,playing:AnimationAction|undefined,loading=false
  const actions=new Map<string,AnimationAction>()
  const fighter=file!=='merchant' && file!=='guard'
  let drop:ReturnType<typeof letGo>|undefined
  async function load(){
    loading=true
    const loaded:Fighter=await (file==='merchant'||file==='guard'?regionalWorker(file):file==='draug'?frostfang():brigand(file))
    const {root:model,clips}=loaded
    model.rotation.y=Math.PI
    model.traverse(node=>{node.layers.set(1);node.castShadow=true;node.receiveShadow=true;node.frustumCulled=false})
    root.add(model)
    if(loaded.weapon)drop=letGo(loaded.weapon,root)
    mixer=new AnimationMixer(model)
    for(const clip of clips){
      const action=mixer.clipAction(clip)
      if(['Left_Slash','Reap','Hit_React','Hit_React_2','Surrender'].includes(clip.name)){
        action.setLoop(LoopOnce,1)
        action.clampWhenFinished=true
      }
      actions.set(clip.name,action)
    }
  }
  root.visible=false
  return {root,get ready(){return !!mixer},
    show(dt:number,clip:string,rate=1){
      if(!loading)void load().catch(e=>console.warn('Road actor unavailable',file,e))
      const next=actions.get(clip)??actions.get('Idle')??actions.get('Idle_12')
      if(!next || !mixer)return
      root.visible=true
      const swung=fighter && playing && (playing===actions.get('Left_Slash') || playing===actions.get('Reap'))
      const spent=playing===actions.get('Reap') ? chop.spent+.58 : chop.spent
      drop?.(clip==='Surrender',dt)
      // A stroke that has landed is carried through before he moves on.
      if(swung && (clip==='Walking' || clip==='Alert') && playing!.time<spent){
        mixer.update(dt)
        return
      }
      if(playing!==next){
        next.reset().setEffectiveWeight(1).play()
        if(playing)next.crossFadeFrom(playing,swung?.3:.14,false)
        playing=next
      }
      // The axe comes down as the wind-up of an ambush ends (src/combat/ambush.ts).
      playing.timeScale=fighter && (clip==='Left_Slash' || clip==='Reap') ? chop.lands/.57 : rate
      mixer.update(dt)
    }}
}
