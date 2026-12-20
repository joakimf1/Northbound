import { AnimationMixer, Group, LoopOnce, type AnimationAction } from 'three'
import { regionalWorker } from './residents.ts'
import { roadRaider } from './sparring-partner.ts'

export function roadActor(file:'merchant'|'guard'|'raider'){
  const root=new Group()
  let mixer:AnimationMixer|undefined,playing:AnimationAction|undefined,loading=false
  const actions=new Map<string,AnimationAction>()
  async function load(){
    loading=true
    const {root:model,clips}=await (file==='raider'?roadRaider():regionalWorker(file))
    model.rotation.y=Math.PI
    model.traverse(node=>{node.layers.set(1);node.castShadow=true;node.receiveShadow=true;node.frustumCulled=false})
    root.add(model)
    mixer=new AnimationMixer(model)
    for(const clip of clips){
      const action=mixer.clipAction(clip)
      if(['Left_Slash','Hit_React','Hit_React_2','Surrender'].includes(clip.name)){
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
      if(playing!==next){
        next.reset().setEffectiveWeight(1).play()
        if(playing)next.crossFadeFrom(playing,.14,false)
        playing=next
      }
      playing.timeScale=rate
      mixer.update(dt)
    }}
}
