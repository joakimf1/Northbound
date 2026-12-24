import { separate } from './spacing.ts'
import { guardCovers, type HitZone } from './contact.ts'
import { foeAttacks } from './foe-attacks.ts'
import { commits, manners, stepsIn, type Fighting, type Manner, type Move } from './manners.ts'
import { distance } from '../economy/caravans.ts'
import type { Spot } from '../ui/navigation.ts'

export function approach(at:Spot,target:Spot,speed:number,dt:number){
  const step=Math.min(1,speed*dt/Math.max(.001,distance(at,target)))
  at.x+=(target.x-at.x)*step
  at.z+=(target.z-at.z)*step
}
export type Defence='up'|'parry'|'none'
/** The player as a raider sees them. */
export interface Quarry extends Spot {
  /** The way they face: forward is (−sin, −cos). */
  yaw?: number
  /** In the middle of a stroke, and whether it is one that breaks a guard. */
  swings?: boolean
  mighty?: boolean
}
/** 'opened' is a guard knocked aside, or a push. */
export type Exchange='swing'|'miss'|'block'|'opened'|'parry'|'hit'|'defeat'
/** What became of a blow at him: caught on his shield, the shield thrown aside, or a wound. */
export type Struck='hit'|'caught'|'opened'
export interface Nature {
  /** Another number of wounds than others who fight like him. */
  health?: number
  /** Whether he can stand there. Without it all ground is open. */
  ground?: (x:number,z:number)=>boolean
  /** 0–1, for what he does next. */
  random?: () => number
}

const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const towards=(from:Spot,to:Spot)=>Math.atan2(from.x-to.x,from.z-to.z)
/** Tried in turn when something is in the way. */
const bends=[0,.5,-.5,1,-1,1.45,-1.45]
/** Seconds of standing behind a guard that invite a shove, and at close quarters that invite the shaft. */
const waits={guarded:1.1,crowded:.45}
/** Seconds between two answers from behind a guard, and that it stays aside after a kick. */
const guards={answers:2.6,open:1.3}
/**
 * Seconds between two wounds that still count as in a row. The last of them
 * throws him back, and then he covers himself for a while with what he has:
 * whoever only hammers away is caught on it and gets an answer.
 */
const loose={within:1.6,back:.4,covers:1.5}
/** Metres a second gained or lost in a second: walking, and as he throws himself forward. */
const quick={walking:8,lunging:24}

/**
 * One opponent on foot. His manner (manners.ts) decides what he carries,
 * how far off he keeps and when he strikes; the clock is the fight's own.
 */
export class Ambush {
  at:Spot
  home:Spot
  readonly manner:Manner
  readonly fighting:Fighting
  /** Wounds he can take: a plain blow gives one, a mighty blow or an arrow two. */
  health:number
  readonly max:number
  /** The way he faces, as a yaw like the player's, and the way the blow he has begun will go. */
  facing=0
  private aim=0
  /** Seconds a plain blow no longer breaks off his attack. */
  private poise=0
  hits=0
  clip='Alert'
  /** Counts the blows he has taken, so that a second one on the same spot shows, and those he has caught. */
  blows=0
  caught=0
  /** The player is inside the point of his spear. */
  inside=false
  /** The attack he has begun. */
  move:Move|undefined
  private attacks=0
  /** The way back of a double stroke is still to come. */
  private again=false
  private side=1
  private recoil=0
  private time=0
  private windup=0
  private recovery=0
  private stagger=0
  private retreat=0
  /** Seconds he covers himself, that his guard is out of the way, and until he may answer from behind it. */
  private cover=0
  private aside=0
  private answers=0
  private answering=false
  /** Seconds the player has only guarded, and has stood inside his reach. */
  private guarded=0
  private crowded=0
  /** Seconds since he could have struck, and that he runs in, springs away and keeps his way round. */
  private waited=0
  private dash=0
  private away=0
  private turning=2
  private near=false
  private seen=false
  /** The mighty blow he has already made up his mind about. */
  private saw=false
  /** Wounds taken in a row, and when the last one was. */
  private pressed=0
  private wounded=-Infinity
  /** How fast the player comes at him, from where they were. */
  private closing=0
  private last:Spot={x:0,z:0}
  /** How he goes, in metres a second, and how he wants to: nobody starts or stops at once. */
  private pace:Spot={x:0,z:0}
  private wants:Spot={x:0,z:0}
  private heft=quick.walking
  private readonly ground?:Nature['ground']
  private readonly random:()=>number
  constructor(home:Spot,manner:Manner='axe',{health,ground,random}:Nature={}){
    this.manner=manner
    this.fighting=manners[manner]
    this.health=this.max=health??this.fighting.health
    this.home=home
    this.at={...home}
    this.ground=ground
    let seed=Math.abs(Math.round(home.x*131+home.z*977))+7
    this.random=random??(()=>(seed=(seed*16807)%2147483647)/2147483647)
  }
  fallBack() {
    this.retreat=12
    this.windup=this.dash=this.away=0
    this.again=this.answering=false
    this.hits=0
  }
  get attacking(){ return this.windup>0 || this.dash>0 }
  /** Close enough to a fight that he keeps his weapon up. */
  get wary(){ return this.near && this.health>0 }
  /** Behind his shield, or for a moment behind his weapon: plain blows from the front stop there. */
  get covers(){
    return (!!this.fighting.shield || this.cover>0) && this.wary && this.windup<=0 && this.aside<=0 && this.stagger<=0 && this.retreat<=0
  }
  /** Seconds of the wind-up under way, for the body to keep time with. */
  get tempo(){
    return this.move ? foeAttacks[this.move.attack].hits[0]![0]/this.move.windup : 1
  }
  /**
   * A blow at him. `from` is where it comes from, `opens` a kick or a shove
   * with a shield. Undefined when he is out of it.
   */
  strike(damage:1|2=1,zone:HitZone='body',force=.6,{from,opens=false}:{from?:Spot;opens?:boolean}={}):Struck|undefined{
    if(!this.health || this.retreat>0)return undefined
    if(this.covers && from && Math.abs(wrap(towards(this.at,from)-this.facing))<this.fighting.covers){
      if(opens){
        this.throwOpen()
        return 'opened'
      }
      if(damage===1){
        this.caught++
        this.recoil=Math.max(this.recoil,.07)
        // Not every time, and never at once again: it has to be earned.
        if(this.answers<=0){
          this.answering=true
          this.answers=guards.answers
        }
        return 'caught'
      }
      // A mighty blow goes through with half its weight, and the guard is down.
      this.aside=.9
      this.cover=0
      damage=1
    }
    this.health=Math.max(0,this.health-damage)
    // He takes the next plain blow on his feet after a mighty one, so an
    // endless string is answered.
    if(damage===1 && this.poise>0 && this.health)return 'hit'
    if(damage===2)this.poise=2.1
    this.windup=this.dash=0
    this.again=this.answering=false
    this.pace={x:0,z:0}
    this.recoil=.12+.17*force
    this.stagger=(zone==='legs' ? .88 : .55) + .18*(force-.6)
    this.clip=zone==='head' ? 'Hit_React_2' : 'Hit_React'
    this.blows++
    this.pressed=this.time-this.wounded<loose.within ? this.pressed+1 : 1
    this.wounded=this.time
    if(this.pressed>=this.fighting.breaks){
      this.recoil=loose.back
      this.stagger=Math.min(this.stagger,.3)
      this.cover=loose.covers
      this.pressed=this.recovery=this.aside=this.answers=0
    }
    return 'hit'
  }
  /** His guard thrown aside, and he with it. */
  private throwOpen(){
    this.cover=0
    this.aside=guards.open
    this.stagger=.95
    this.recoil=.24
    this.windup=this.dash=0
    this.again=this.answering=false
    this.pace={x:0,z:0}
    this.clip='Reeled'
    this.blows++
  }
  /** Wants to go that way, in metres a second, or round what is there; false when there is no way. */
  private go(x:number,z:number){
    const speed=Math.hypot(x,z)
    if(!speed)return true
    // Pushed to where he could not have walked, he gets out of it any way he can.
    const free=this.ground?.(this.at.x,this.at.z) ? this.ground : undefined
    for(const bend of free?bends:[0]){
      const c=Math.cos(bend),s=Math.sin(bend),wx=x*c-z*s,wz=x*s+z*c,ahead=.35/speed+.1
      if(free && !free(this.at.x+wx*ahead,this.at.z+wz*ahead))continue
      this.wants={x:wx,z:wz}
      return true
    }
    return false
  }
  /** Straight toward `to`, slowing down over the last bit. */
  private walkTo(to:Spot,speed:number){
    const d=distance(to,this.at),v=Math.min(speed,Math.sqrt(2*quick.walking*.7*d))
    return d>0 && this.go((to.x-this.at.x)*v/d,(to.z-this.at.z)*v/d)
  }
  /** Metres a second away from the player and round them, `angle` being the way from them to him. */
  private shift(angle:number,away:number,side:number){
    return this.go(Math.sin(angle)*away+Math.cos(angle)*side,Math.cos(angle)*away-Math.sin(angle)*side)
  }
  private turn(to:number,dt:number){
    const most=this.fighting.turns*dt
    this.facing+=Math.max(-most,Math.min(most,wrap(to-this.facing)))
  }
  /** Moves him as he goes now, and nearer to how he wants to. */
  private carry(dt:number){
    const {pace,wants}=this,x=wants.x-pace.x,z=wants.z-pace.z
    const share=Math.min(1,this.heft*dt/(Math.hypot(x,z)||1))
    pace.x+=x*share
    pace.z+=z*share
    const to={x:this.at.x+pace.x*dt,z:this.at.z+pace.z*dt}
    if(this.ground?.(this.at.x,this.at.z) && !this.ground(to.x,to.z))this.pace={x:0,z:0}
    else this.at=to
  }
  private commit(move:Move,angle:number){
    // An answer from behind the shield is not stopped by another plain blow.
    if(this.answering)this.poise=Math.max(this.poise,move.windup+.1)
    this.move=move
    this.aim=angle
    this.windup=move.windup
    this.again=!!move.again
    this.clip=move.attack
    this.dash=this.waited=this.guarded=this.crowded=this.cover=0
    this.answering=false
    return 'swing' as const
  }
  /** What is left of the way he struck and the way to the player. */
  private lands(move:Move,player:Spot,angle:number,range:number,defence:Defence,guardYaw?:number):Exchange{
    this.recovery=move.rest
    if(this.fighting.flank)this.away=.5
    const facing=this.facing
    if(this.again){
      // It comes straight back, turned a little after a sidestep.
      this.again=false
      this.windup=move.again!
      this.away=0
      this.aim=this.facing+Math.max(-.5,Math.min(.5,wrap(angle-this.facing)))
    }
    if(range>move.to || range<move.from || Math.abs(wrap(facing-angle))>move.wide)return 'miss'
    if (guardYaw!==undefined) {
      const bearing=towards(player,this.at)
      if (!guardCovers(guardYaw,bearing,false)) defence='none'
      else if (defence==='parry' && !guardCovers(guardYaw,bearing,true)) defence='up'
    }
    const stop=()=>{
      this.again=false
      this.windup=0
    }
    if(defence==='parry'){
      stop()
      this.away=0
      this.aside=guards.open
      this.recoil=.26
      this.stagger=1.25
      this.clip='Reeled'
      this.blows++
      return 'parry'
    }
    if(move.shoves || (defence==='up' && move.opens)){
      stop()
      // He follows it up.
      this.recovery=Math.min(this.recovery,.5)
      return 'opened'
    }
    if(defence==='up')return 'block'
    stop()
    if(++this.hits>=3){
      this.hits=0
      this.retreat=12
      return 'defeat'
    }
    return 'hit'
  }
  /** Behind the player, or on a side they do not watch. */
  behind(player:Quarry){
    const {flank}=this.fighting
    return !!flank && player.yaw!==undefined && Math.abs(wrap(towards(player,this.at)-player.yaw))>flank.angle
  }
  /** Ready to strike from where he is, when it is his turn. */
  ready(player:Quarry){
    return this.recovery<=0 && this.stagger<=0 && this.behind(player) && distance(player,this.at)<this.fighting.far+.6
  }
  step(player:Quarry,cart:Spot|undefined,defence:Defence,dt:number,guardYaw?:number,wing?:Spot):Exchange|undefined{
    if(!this.health || dt<=0)return
    this.time+=dt
    this.wants={x:0,z:0}
    this.heft=quick.walking
    separate(this.at,player,.97)
    const range=distance(player,this.at),angle=towards(this.at,player)
    for(const timer of ['recovery','poise','retreat','stagger','cover','aside','answers','away'] as const)this[timer]-=dt
    const chasing=this.retreat<=0 && range<17 && distance(player,this.home)<29
    this.near=chasing && range<5
    this.inside=chasing && !!this.fighting.crowded && range<(this.inside ? 1.75 : 1.5)
    const comes=(Math.sin(angle)*(player.x-this.last.x)+Math.cos(angle)*(player.z-this.last.z))/dt
    if(this.seen)this.closing+=(Math.max(-6,Math.min(6,comes))-this.closing)*Math.min(1,dt*9)
    this.last={x:player.x,z:player.z}
    if(this.recoil>0){
      // Thrown, whatever his feet want.
      const thrown=1.75*this.recoil/.22*dt,x=this.at.x+Math.sin(angle)*thrown,z=this.at.z+Math.cos(angle)*thrown
      if(!this.ground?.(this.at.x,this.at.z) || this.ground(x,z))this.at={x,z}
      this.recoil=Math.max(0,this.recoil-dt)
    }
    const event=this.act(player,cart,defence,dt,range,angle,chasing,guardYaw,wing)
    this.carry(dt)
    separate(this.at,player,chasing && wing && this.stagger<=0 && this.windup<=0 ? 1.16 : .97)
    return event
  }
  /** What he does now; the going is done by `carry`. */
  private act(player:Quarry,cart:Spot|undefined,defence:Defence,dt:number,range:number,angle:number,chasing:boolean,guardYaw?:number,wing?:Spot):Exchange|undefined{
    const {fighting}=this
    if(this.stagger>0)return
    if(this.windup>0){
      const move=this.move!
      this.turn(this.aim,dt)
      this.windup-=dt
      if(this.windup<=0)return this.lands(move,player,angle,range,defence,guardYaw)
      if(this.windup<stepsIn && range>move.best){
        this.heft=quick.lunging
        this.shift(angle,-move.lunge,0)
      }
      return
    }
    // A step to his side does not turn a man at once.
    const looks=chasing || range<17 ? angle : cart && distance(cart,this.home)<14 ? towards(this.at,cart) : this.facing
    if(!this.seen)this.facing=looks
    this.seen=true
    this.turn(looks,dt)
    if(chasing && wing){
      this.clip=distance(this.at,wing)>.2 ? 'Walking' : 'Alert'
      if(this.clip==='Walking')this.round(player,angle,wing)
      return
    }
    if(!chasing){
      const target=cart && distance(cart,this.home)<14 ? cart : this.home
      const moving=distance(target,this.at)>(target===this.home ? .1 : 1.45)
      this.clip=moving ? 'Walking' : 'Alert'
      if(!moving)return
      // Backing off, he keeps his eyes on the player.
      if(range>=17)this.facing=towards(this.at,target)
      this.walkTo(target,2.18)
      return
    }
    // A guard that never comes down, and a player who has come inside the point.
    this.guarded=defence!=='none' && range<2.4 ? this.guarded+dt : 0
    this.crowded=range<fighting.near-.45 ? this.crowded+dt : Math.max(0,this.crowded-dt)
    const begun=this.strikes(player,angle,range)
    if(!begun)this.keep(player,angle,range,dt)
    return begun
  }
  /** Whether he strikes now, and with what. */
  private strikes(player:Quarry,angle:number,range:number){
    // A mighty blow takes time to raise. Some are out of the way by then.
    if(player.mighty && !this.saw && range<2.6 && this.random()<this.fighting.evades)this.away=.45
    this.saw=!!player.mighty
    const {moves,crowded,opener,answer,flank,far}=this.fighting
    const faces=Math.abs(wrap(angle-this.facing))<.4
    if(this.answering && faces && range<commits(answer))return this.commit(answer,angle)
    if(this.recovery>0 || this.away>0 || !faces)return
    // He stays behind what he covers himself with, and behind a shield while something heavy comes.
    if(this.fighting.shield ? player.mighty : this.cover>0)return
    if(opener && this.guarded>waits.guarded && range<commits(opener))return this.commit(opener,angle)
    if(crowded && this.crowded>waits.crowded && range<crowded.to)return this.commit(crowded,angle)
    if(flank && this.dash<=0){
      // He runs in while the player looks another way, swings, or lets him wait.
      if(range>far+.8 || !(this.behind(player) || player.swings || this.waited>flank.patience))return
      this.dash=.9
      return
    }
    // In turn, passing over what does not reach. Others than the axe men choose freely.
    const wide=moves.length
    let next=this.manner==='axe' ? this.attacks%wide : Math.floor(this.random()*wide)
    for(let i=0;i<wide;i++,next=(next+1)%wide){
      const move=moves[next]!
      // A long point is on its way before whoever runs onto it has come.
      const then=move.from && this.closing>1 ? Math.max(range-this.closing*move.windup,Math.min(range,move.best)) : range
      if(then>Math.min(commits(move),this.manner==='axe' ? far : Infinity) || range<move.from+(move.from ? .3 : 0))continue
      this.side*=-1
      this.attacks++
      return this.commit(move,angle)
    }
    return
  }
  /** Moves about between his attacks. */
  private keep(player:Quarry,angle:number,range:number,dt:number){
    const {near,far,pace,flank}=this.fighting
    if(this.recovery<=0)this.waited+=dt
    this.clip='Walking'
    if(this.away>0){
      this.shift(angle,Math.max(pace.out,2.6),this.side*pace.round*.5)
      return
    }
    if(this.cover>0 && !this.fighting.shield){
      this.shift(angle,.5,0)
      return
    }
    // Coming up, he slows down to where he strikes from.
    const comes=Math.min(pace.in,1.1+2.2*(range-far))
    if(this.manner==='axe'){
      if(this.recovery>0 && range<1.98)this.shift(angle,this.recovery>.76 ? pace.out : 0,this.side*pace.round)
      else if(range>far)this.shift(angle,-comes,range<5 ? .47*Math.sin(this.time*2.1) : 0)
      else this.clip='Alert'
      return
    }
    if(this.dash>0){
      this.dash-=dt
      this.heft=quick.lunging
      this.shift(angle,-flank!.dash,0)
      return
    }
    // Round the player: the shorter way to their back, or as he pleases.
    this.turning-=dt
    if(flank && player.yaw!==undefined){
      // 0 is right behind them, half a turn right in front.
      const off=wrap(angle-player.yaw)
      if(Math.abs(off)>.35 && Math.abs(off)<2.9)this.side=-Math.sign(off)
    }
    if(this.turning<=0){
      this.turning=1.6+3*this.random()
      if(!flank)this.side=this.random()<.5 ? -1 : 1
    }
    const close=range<near
    // He eases into his distance, so he does not tread to and fro.
    const radial=range>far ? -Math.min(comes,pace.in*Math.min(1,(range-far)/.35+.25)) : close ? pace.out*Math.min(1,(near-range)/.3+.25) : 0
    const rounds=range>far+2.5 ? 0 : this.side*pace.round*(range>far ? .5 : 1)
    if(!this.shift(angle,radial,rounds)){
      // Nothing but water and rock that way.
      this.side*=-1
      this.turning=1.5
      if(close)this.crowded+=dt
    }
    if(!radial && !rounds)this.clip='Alert'
  }
  /** To his place in the ring, never through the player. */
  private round(player:Spot,angle:number,wing:Spot){
    const {pace,flank}=this.fighting
    const speed=flank ? pace.round+.45 : this.manner==='axe' ? 2.45 : pace.in
    const off=wrap(towards(wing,player)-angle)
    if(Math.abs(off)<.6 || distance(player,this.at)>4.5){
      this.walkTo(wing,speed)
      return
    }
    const out=distance(wing,player)-distance(this.at,player)
    this.shift(angle,Math.max(-1,Math.min(1,out*2)),Math.sign(off)*speed)
  }
}
