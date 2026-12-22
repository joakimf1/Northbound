import {separate} from './spacing.ts'
import { Ambush, type Defence } from './ambush.ts'
import type { HitZone } from './contact.ts'
import type { Spot } from '../ui/navigation.ts'

// The high road has a flanker. Only one fighter commits at a time, and
// both share one count of hits on the traveller and one retreat timer.
export class RoadBand {
  members: Ambush[]
  private lead=0
  private exchange=3.5
  private recovering=0
  hits=0
  constructor(home:Spot, paired:boolean) {
    this.members=[new Ambush(home)]
    if (paired) this.members.push(new Ambush({x:home.x+2.6,z:home.z-1.4}))
  }
  get cleared() { return this.members.every(m=>!m.health) }
  strike(i:number,zone:HitZone,force?:number,damage:1|2=1) {
    const m=this.members[i]!
    if (!m.strike(damage,zone,force)) return false
    const other=this.members[1-i]
    // A wounded survivor yields rather than fighting alone to the end.
    if (other && Math.min(m.health,other.health)===0 && Math.max(m.health,other.health)<=2) {
      m.health=other.health=0
    }
    if (!m.health) this.lead=1-i
    return true
  }
  step(at:Spot,cart:Spot|undefined,defence:Defence,dt:number,yaw?:number) {
    if (dt<=0) return
    this.exchange-=dt
    this.recovering-=dt
    const lead=this.members[this.lead]
    if (!lead?.health) return
    const wing=this.members[1-this.lead]
    if (wing?.health) {
      const angle=Math.atan2(lead.at.z-at.z,lead.at.x-at.x)+(this.lead ? -1 : 1)*1.42
      const flank={x:at.x+2.55*Math.cos(angle),z:at.z+2.55*Math.sin(angle)}
      wing.step(at,cart,defence,dt,yaw,flank)
      separate(wing.at,lead.at,1.14,(x,z)=>Math.hypot(x-at.x,z-at.z)>=1)
      if (this.exchange<=0 && !lead.attacking && this.recovering<=0) {
        this.lead=1-this.lead
        this.exchange=3.5
        return
      }
    }
    lead.hits=this.hits
    const event=lead.step(at,cart,defence,dt,yaw)
    if(wing?.health)separate(wing.at,lead.at,1.14,(x,z)=>Math.hypot(x-at.x,z-at.z)>=1)
    this.hits=lead.hits
    if (event==='defeat') {
      this.recovering=12
      for(const m of this.members) m.fallBack()
    }
    if (event==='hit') this.exchange=0
    if (event==='parry') this.exchange=1.32
    return event
  }
}
