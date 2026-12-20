import { guardCovers, type HitZone } from './contact.ts'
import { distance } from '../economy/caravans.ts'
import type { Spot } from '../ui/navigation.ts'

export function approach(at:Spot,target:Spot,speed:number,dt:number){
  const step=Math.min(1,speed*dt/Math.max(.001,distance(at,target)))
  at.x+=(target.x-at.x)*step
  at.z+=(target.z-at.z)*step
}
export type Defence='up'|'parry'|'none'
export class Ambush {
  at:Spot
  home:Spot
  health=3
  hits=0
  clip='Fight_Idle'
  private windup=0
  private recovery=0
  private stagger=0
  private retreat=0
  constructor(home:Spot){
    this.home=home
    this.at={...home}
  }
  fallBack() {
    this.retreat=12
    this.windup=0
    this.hits=0
  }
  get attacking(){ return this.windup>0 }
  strike(damage:1|2=1,zone:HitZone='body'){
    if(!this.health || this.retreat>0)return false
    this.windup=0
    this.stagger=zone==='legs' ? .88 : .55
    this.clip=zone==='head' ? 'Hit_React_2' : 'Hit_React'
    this.health=Math.max(0,this.health-damage)
    return true
  }
  step(player:Spot,cart:Spot|undefined,defence:Defence,dt:number,guardYaw?:number,flank?:Spot){
    const range=distance(player,this.at)
    this.recovery-=dt
    this.retreat-=dt
    this.stagger-=dt
    if(this.stagger>0 || !this.health)return
    if(this.windup>0){
      this.windup-=dt
      if(this.windup>0)return
      this.recovery=1.15
      if(range>2.05)return 'miss'
      if (guardYaw!==undefined) {
        const bearing=Math.atan2(player.x-this.at.x,player.z-this.at.z)
        if (!guardCovers(guardYaw,bearing,false)) defence='none'
        else if (defence==='parry' && !guardCovers(guardYaw,bearing,true)) defence='up'
      }
      if(defence==='up')return 'block'
      if(defence==='parry'){
        this.stagger=1.25
        this.clip='Hit_React'
        return 'parry'
      }
      if(++this.hits>=3){
        this.hits=0
        this.retreat=12
        return 'defeat'
      }
      return 'hit'
    }
    const chasing=this.retreat<=0 && range<17 && distance(player,this.home)<29
    if (flank && chasing) {
      this.clip=distance(this.at,flank)>.2 ? 'Walking' : 'Fight_Idle'
      if (this.clip==='Walking') approach(this.at,flank,2.18,dt)
      return
    }
    const target=chasing?player:cart && distance(cart,this.home)<14?cart:this.home
    const moving=distance(target,this.at)>(target===this.home?.1:1.45)
    this.clip=moving?'Walking':'Fight_Idle'
    if(moving)approach(this.at,target,2.18,dt)
    else if(chasing && this.recovery<=0){
      this.clip='Left_Slash'
      this.windup=.57
      return 'swing'
    }
  }
}
