import { below } from '../hollows/layout.ts'
import { directions } from '../world/wayposts.ts'
import { prompt } from './hud.ts'
import type { GameState } from '../save/session.ts'
import { nearest, complete, arrivals, remaining, towns } from '../world/road-jobs.ts'
import { weatherAt } from '../simulation/weather.ts'
import type { Pose } from '../character/motor.ts'
import { placeName } from './place-name.ts'

/** What a finger presses, as a phone has no N: the offer without its key. */
export function offered(text:string) {
  const [,offer]=text.split(/(?:^|\s)(?:N · |\[N\] )/)
  if(offer!==undefined)return offer
  return / · N to /.test(text) ? text.replace(' · N to ',' · Tap to ') : undefined
}

export function roadWork(game:GameState, enabled:()=>boolean, pose:()=>Pose,
  arrive:(destination:typeof arrivals.home)=>void, say:(s:string)=>void, trade:(id:string)=>void, refresh:()=>void,
  hunting: Pick<ReturnType<typeof import('../world/hunt.ts').hunt>, 'dress' | 'hint'>,
  neighbour: (at: {x:number;z:number}, greet?: boolean) => string | undefined,
  /** A counter that is only there some days (src/npc/fair.ts). */
  counter: (at: {x:number;z:number}) => ReturnType<typeof nearest> = () => undefined,
  /** Another land the traveller is in, with work and names of its own (src/westreach/). */
  away: () => { job(at: {x:number;z:number}): ReturnType<typeof nearest>; name(at: {x:number;z:number}): string } | undefined = () => undefined) {
  const place=placeName()
  const hint=prompt('road-work')
  function current() {
    const at=pose()
    if(!enabled() || !at.grounded)return
    const land=away()
    return land ? land.job(at) : counter(at) ?? nearest(at)
  }
  /** Does what the words offer; false when they offer nothing. */
  function work() {
    const j=current()
    if(!j){
      if(!enabled() || !pose().grounded || away())return false
      const message=hunting.dress(pose())
      if(message===undefined)return false
      refresh()
      if(message)say(message)
      return true
    }
    if(j.market)trade(j.market)
    else if(j.act) {
      const message=j.act()
      refresh()
      if(message)say(message)
    } else if(j.travel && weatherAt(game.clock.state.seconds).gale) say('No passage in a gale.')
    else {
      const message=complete(game,j)
      refresh()
      if(j.travel)arrive(arrivals[j.travel])
      if(message)say(message)
    }
    return true
  }
  // On the click, not the touch: the panel it opens must not take the same tap.
  hint.node.addEventListener('click',()=>{if(hint.node.classList.contains('press') || hint.shown.includes('[N]'))work()})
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
    if(work())e.preventDefault()
  })
  return {
    begin: place.forget,
    update(at:{x:number;z:number},outdoors:boolean,seconds:number) {
      const land=away()
      const nearby=towns.find(t=>Math.hypot(at.x-t.x,at.z-t.z)<59)
      if(enabled() || !outdoors)
        place.update(land ? land.name(at) : outdoors && below(pose()) ? 'The Drowned Halls' :
          outdoors ? (nearby?.name ?? (Math.hypot(at.x,at.z)<120?'Ravnhavn':'Hrafnfjord')) : 'Training course',seconds)
      if(!enabled())return hint.show()
      const j=current()
      const left=j && remaining(game,j)
      const action=!j ? (land ? '' : hunting.hint(pose())) :
        left===0 ? (j.daily?'Back tomorrow':'') :
        '[N] '+j.label+(j.daily?' · '+left+' left':'')
      const person=outdoors && pose().grounded ? neighbour(at) : undefined
      const text=[!land && directions(at.x,at.z),person,action].filter(Boolean).join('  ')
      const offer=document.body.classList.contains('touch') ? offered(text) : undefined
      hint.node.classList.toggle('press',offer!==undefined)
      hint.node.style.pointerEvents = offer!==undefined || action?.startsWith('[N]') ? 'auto' : 'none'
      hint.show(offer ?? text)
    },
  }
}
