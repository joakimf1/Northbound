import { directions } from '../world/wayposts.ts'
import type { GameState } from '../save/session.ts'
import { nearest, complete, arrivals, remaining, towns } from '../world/road-jobs.ts'
import { weatherAt } from '../simulation/weather.ts'
import type { Pose } from '../character/motor.ts'

/** What a finger presses, as a phone has no N: the offer without its key. */
export function offered(text:string) {
  const [,offer]=text.split(/(?:^|\s)N · /)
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
  const heading=document.querySelector('body > header h1')!
  const hint=document.createElement('div')
  hint.id='road-work'
  hint.hidden=true
  document.body.append(hint)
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
      if(!message)return false
      refresh()
      say(message)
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
      say(message)
    }
    return true
  }
  // On the click, not the touch: the panel it opens must not take the same tap.
  hint.addEventListener('click',()=>{if(hint.classList.contains('press'))work()})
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
  return (at:{x:number;z:number},outdoors:boolean)=>{
    const j=current()
    const land=away()
    const nearby=towns.find(t=>Math.hypot(at.x-t.x,at.z-t.z)<59)
    const title=land?land.name(at):outdoors?(nearby?.name??(Math.hypot(at.x,at.z)<120?'Ravnhavn':'Hrafnfjord')):'Training course'
    if(heading.textContent!==title)heading.textContent=title
    const town=land?undefined:towns.find(t=>Math.hypot(at.x-t.x,at.z-t.z)<34)
    let text=''
    if(j){
      const left=remaining(game,j)
      text=left===0 ? (j.daily?'Back tomorrow · '+j.label:'Searched · '+j.label.slice(9)) :
        'N · '+j.label+(j.daily?' · '+left+' left today':'')
    } else if(enabled() && town)
      text=town.name+'  ·  '+(town.name==='Ironwood'?'Mine uphill · Furnace west · Fish buyer east':'Drying racks west · Iron buyer east · Passage at the pier')
    if(!text && !land && enabled())text=hunting.hint(pose())
    const person = enabled() && outdoors && pose().grounded ? neighbour(at) : undefined
    if (person) {
      text = j ? person + '  ·  ' + text : [town?.name, person].filter(Boolean).join('  ·  ')
    }
    const sign=enabled() && !land?directions(at.x,at.z):undefined
    if(sign)text=sign+(text?'\n'+text:'')
    const offer=document.body.classList.contains('touch') ? offered(text) : undefined
    const press=offer!==undefined
    if(press)text=offer
    hint.classList.toggle('directions',!!sign && !press)
    if(press!==hint.classList.contains('press')){
      hint.classList.toggle('press',press)
      if(press)hint.setAttribute('role','button')
      else hint.removeAttribute('role')
    }
    if(hint.textContent!==text)hint.textContent=text
    hint.hidden=!text
  }
}
