import { separate } from './spacing.ts'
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
  /** Wounds he can take: a plain blow gives one, a mighty blow or an arrow two. */
  health:number
  readonly max:number
  /** Seconds a plain blow no longer breaks off his attack. */
  private poise=0
  hits=0
  clip='Alert'
  /** Counts the blows he has taken, so that a second one on the same spot shows. */
  blows=0
  private attackAngle=0
  private attacks=0
  /** The way back of a double stroke is still to come. */
  private again=false
  private side=1
  private recoil=0
  private time=0
  get bearing(){return this.windup>0 ? this.attackAngle : undefined}
  private windup=0
  private recovery=0
  private stagger=0
  private retreat=0
  constructor(home:Spot,health=5){
    this.health=this.max=health
    this.home=home
    this.at={...home}
  }
  fallBack() {
    this.retreat=12
    this.windup=0
    this.again=false
    this.hits=0
  }
  get attacking(){ return this.windup>0 }
  strike(damage:1|2=1,zone:HitZone='body',force=.6){
    if(!this.health || this.retreat>0)return false
    this.health=Math.max(0,this.health-damage)
    // He takes the next plain blow on his feet after a mighty one, so an
    // endless string is answered.
    if(damage===1 && this.poise>0 && this.health)return true
    if(damage===2)this.poise=2.1
    this.windup=0
    this.again=false
    this.recoil=.12+.17*force
    this.stagger=(zone==='legs' ? .88 : .55) + .18*(force-.6)
    this.clip=zone==='head' ? 'Hit_React_2' : 'Hit_React'
    this.blows++
    return true
  }
  step(player:Spot,cart:Spot|undefined,defence:Defence,dt:number,guardYaw?:number,flank?:Spot){
    if(!this.health || dt<=0)return
    this.time+=dt
    separate(this.at,player,.97)
    const angle=Math.atan2(this.at.x-player.x,this.at.z-player.z)
    const step=(away:number,side:number)=>{
      this.at.x+=(Math.sin(angle)*away+Math.cos(angle)*side)*dt
      this.at.z+=(Math.cos(angle)*away-Math.sin(angle)*side)*dt
      separate(this.at,player,.97)
    }
    const range=distance(player,this.at)
    this.recovery-=dt
    this.poise-=dt
    this.retreat-=dt
    this.stagger-=dt
    if(this.recoil>0){
      step(1.75*this.recoil/.22,0)
      this.recoil=Math.max(0,this.recoil-dt)
    }
    if(this.stagger>0)return
    if(this.windup>0){
      this.windup-=dt
      if(this.windup>0){
        if(this.windup<.24 && range>1.16)step(-1.22,0)
        return
      }
      this.recovery=1.15
      const facing=this.attackAngle
      if(this.again){
        // The axe comes straight back, turned a little after a sidestep.
        this.again=false
        this.windup=.45
        const off=Math.atan2(Math.sin(angle-this.attackAngle),Math.cos(angle-this.attackAngle))
        this.attackAngle+=Math.max(-.5,Math.min(.5,off))
      }
      if(range>2.05 || Math.cos(facing-angle)<.72)return 'miss'
      if (guardYaw!==undefined) {
        const bearing=Math.atan2(player.x-this.at.x,player.z-this.at.z)
        if (!guardCovers(guardYaw,bearing,false)) defence='none'
        else if (defence==='parry' && !guardCovers(guardYaw,bearing,true)) defence='up'
      }
      if(defence==='up')return 'block'
      if(defence==='parry'){
        this.again=false
        this.windup=0
        this.recoil=.26
        this.stagger=1.25
        this.clip='Reeled'
        this.blows++
        return 'parry'
      }
      if(++this.hits>=3){
        this.hits=0
        this.again=false
        this.windup=0
        this.retreat=12
        return 'defeat'
      }
      this.again=false
      this.windup=0
      return 'hit'
    }
    const chasing=this.retreat<=0 && range<17 && distance(player,this.home)<29
    if (flank && chasing) {
      this.clip=distance(this.at,flank)>.2 ? 'Walking' : 'Alert'
      if (this.clip==='Walking') approach(this.at,flank,2.45,dt)
      separate(this.at,player,1.16)
      return
    }
    const target=chasing?player:cart && distance(cart,this.home)<14?cart:this.home
    const moving=distance(target,this.at)>(target===this.home?.1:1.45)
    this.clip=moving?'Walking':'Alert'
    if(chasing && this.recovery>0 && range<1.98){
      this.clip='Walking'
      step(this.recovery>.76?.64:0,this.side*.81)
    }
    else if(moving){
      approach(this.at,target,chasing?2.55:2.18,dt)
      if(chasing && range<5)step(0,.47*Math.sin(this.time*2.1))
      separate(this.at,player,.97)
    }
    else if(chasing && this.recovery<=0){
      this.side*=-1
      this.attackAngle=angle
      // Two of three attacks are a cut and the way back.
      this.again=this.attacks++%3!==0
      this.clip=this.again ? 'reap' : this.attacks%2 ? 'chop' : 'cut'
      this.windup=.57
      return 'swing'
    }
  }
}
