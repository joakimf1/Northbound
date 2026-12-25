import { below } from '../hollows/layout.ts'
import { directions } from '../world/wayposts.ts'
import { prompt } from './hud.ts'
import type { GameState } from '../save/session.ts'
import { nearest, complete, arrivals, remaining, towns } from '../world/road-jobs.ts'
import { weatherAt } from '../simulation/weather.ts'
import type { Pose } from '../character/motor.ts'
import { placeName } from './place-name.ts'

export function roadWork(game:GameState, enabled:()=>boolean, pose:()=>Pose,
  arrive:(destination:typeof arrivals.home)=>void, say:(s:string)=>void, trade:(id:string)=>void, refresh:()=>void,
  hunting: Pick<ReturnType<typeof import('../world/hunt.ts').hunt>, 'dress' | 'hint'>,
  neighbour: (at: {x:number;z:number}, greet?: boolean) => string | undefined,
  /** A counter that is only there some days (src/npc/fair.ts). */
  counter: (at: {x:number;z:number}) => ReturnType<typeof nearest> = () => undefined) {
  const place=placeName()
  const hint=prompt('road-work')
  hint.node.addEventListener('click',e=>{
    if (hint.shown.includes('[N]') && enabled()) act(e)
  })
  function current() {
    const at=pose()
    if(!enabled() || !at.grounded)return
    return counter(at) ?? nearest(at)
  }
  window.addEventListener('keydown',e=>{
    if(e.repeat || e.ctrlKey || e.altKey || e.metaKey || (e.code!=='KeyN' && e.code!=='KeyF') ||
      e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)return
    if (e.code === 'KeyF') {
      if (!enabled() || !pose().grounded) return
      const reply = neighbour(pose(), true)
      if (reply) {
        e.preventDefault()
        say(reply)
      }
      return
    }
    act(e)
  })
  function act(e:Event){
    const j=current()
    if(!j){
      if(!enabled() || !pose().grounded)return
      const message=hunting.dress(pose())
      if(message!==undefined){e.preventDefault();refresh();if(message)say(message)}
      return
    }
    e.preventDefault()
    if(j.market) return trade(j.market)
    if(j.travel && weatherAt(game.clock.state.seconds).gale) return say('No passage in a gale.')
    const message=complete(game,j)
    refresh()
    if(j.travel)arrive(arrivals[j.travel])
    if(message)say(message)
  }
  return {
    /** A new game, or a loaded one, tells where it begins. */
    begin: place.forget,
    /** `seconds` is the time played. */
    update(at:{x:number;z:number},outdoors:boolean,seconds:number) {
      const nearby=towns.find(t=>Math.hypot(at.x-t.x,at.z-t.z)<59)
      if(enabled() || !outdoors)
        place.update(outdoors && below(pose()) ? 'The Drowned Halls' : outdoors?(nearby?.name??(Math.hypot(at.x,at.z)<120?'Ravnhavn':'Hrafnfjord')):'Training course',seconds)
      if(!enabled())return hint.show()
      const j=current()
      const left=j && remaining(game,j)
      const work=!j ? hunting.hint(pose()) :
        left===0 ? (j.daily?'Back tomorrow':'') :
        '[N] '+j.label+(j.daily?' · '+left+' left':'')
      const person=outdoors && pose().grounded ? neighbour(at) : undefined
      hint.node.style.pointerEvents = work?.startsWith('[N]') ? 'auto' : 'none'
      hint.show([directions(at.x,at.z),person,work].filter(Boolean).join('  '))
    },
  }
}
