import {separate} from './spacing.ts'
import { Ambush, type Defence, type Nature, type Quarry } from './ambush.ts'
import type { HitZone } from './contact.ts'
import type { Manner } from './manners.ts'
import type { Spot } from '../ui/navigation.ts'

/** Seconds one of them has the turn, and the least before another may take it. */
const turn=3.5, soonest=1.2

// Several raiders at once, each with his own manner. Only one of them commits
// at a time, and they share one count of hits on the traveller and one retreat
// timer. Whoever waits stands where his manner wants him, and one who goes for
// the back may take the turn early once he is there.
export class RoadBand {
  members: Ambush[]
  private lead=0
  private exchange=turn
  private recovering=0
  hits=0
  constructor(home:Spot, kinds:readonly Manner[]=['axe'], nature:Nature={}) {
    this.members=kinds.map((manner,i)=>
      new Ambush(i ? {x:home.x+2.6*i,z:home.z-1.4*i} : home,manner,nature))
  }
  get cleared() { return this.members.every(m=>!m.health) }
  /** Whose turn it is. */
  get leader() { return this.members[this.lead]! }
  strike(i:number,zone:HitZone,force?:number,damage:1|2=1,how:{from?:Spot;opens?:boolean}={}) {
    const m=this.members[i]!
    const result=m.strike(damage,zone,force,how)
    if (result!=='hit') return result
    const other=this.members[1-i]
    // A wounded survivor yields rather than fighting alone to the end.
    if (other && Math.min(m.health,other.health)===0 && Math.max(m.health,other.health)<=2) {
      m.health=other.health=0
    }
    if (!m.health) this.lead=1-i
    return result
  }
  step(at:Quarry,cart:Spot|undefined,defence:Defence,dt:number,yaw?:number) {
    if (dt<=0) return
    this.exchange-=dt
    this.recovering-=dt
    const lead=this.members[this.lead]
    if (!lead?.health) return
    const wing=this.members[1-this.lead]
    const apart=()=>wing && separate(wing.at,lead.at,1.14,(x,z)=>Math.hypot(x-at.x,z-at.z)>=1)
    if (wing?.health) {
      const {angle,out}=wing.fighting.wing
      const round=Math.atan2(lead.at.z-at.z,lead.at.x-at.x)+(this.lead ? -1 : 1)*angle
      wing.step(at,cart,defence,dt,yaw,{x:at.x+out*Math.cos(round),z:at.z+out*Math.sin(round)})
      apart()
      const comes=this.exchange<=0 || (this.exchange<turn-soonest && wing.ready(at))
      if (comes && !lead.attacking && this.recovering<=0) {
        this.lead=1-this.lead
        this.exchange=turn
        return
      }
    }
    lead.hits=this.hits
    const event=lead.step(at,cart,defence,dt,yaw)
    if(wing?.health)apart()
    this.hits=lead.hits
    if (event==='defeat') {
      this.recovering=12
      for(const m of this.members) m.fallBack()
    }
    if (event==='hit') this.exchange=0
    if (event==='parry') this.exchange=1.32
    // One who strikes from behind is away again, and leaves the turn.
    if (lead.fighting.flank && event && event!=='swing') this.exchange=Math.min(this.exchange,.5)
    return event
  }
}
