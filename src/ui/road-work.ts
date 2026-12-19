import type { GameState } from '../save/session.ts'
import { nearest, complete, arrivals, remaining, towns } from '../world/road-jobs.ts'
import type { Pose } from '../character/motor.ts'

export function roadWork(game:GameState, enabled:()=>boolean, pose:()=>Pose,
  arrive:(destination:typeof arrivals.home)=>void, say:(s:string)=>void) {
  const hint=document.createElement('div')
  hint.id='road-work'
  hint.hidden=true
  document.body.append(hint)
  function current() {
    const at=pose()
    if(!enabled() || !at.grounded)return
    return nearest(at)
  }
  window.addEventListener('keydown',e=>{
    if(e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.code!=='KeyL' ||
      e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)return
    const j=current()
    if(!j)return
    e.preventDefault()
    const message=complete(game,j)
    if(j.travel)arrive(arrivals[j.travel])
    say(message)
  })
  return ()=>{
    const j=current(), at=pose()
    const town=towns.find(t=>Math.hypot(at.x-t.x,at.z-t.z)<34)
    let text=''
    if(j){
      const left=remaining(game,j)
      text=left===0 ? (j.daily?'Back tomorrow · '+j.label:'Searched · '+j.label.slice(9)) :
        'L · '+j.label+(j.daily?' · '+left+' left today':'')
    } else if(enabled() && town)
      text=town.name+'  ·  '+(town.name==='Ironwood'?'Mine uphill · Furnace west · Fish buyer east':'Drying racks east · Iron buyer west · Passage at the pier')
    if(hint.textContent!==text)hint.textContent=text
    hint.hidden=!text
  }
}
