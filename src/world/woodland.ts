import {separate} from '../combat/spacing.ts'
import type { Land } from './cove.ts'
import type { Quarry, Walker } from './hunt.ts'

export type Cover = Pick<Land, 'trees' | 'rocks'>
export type Defence = 'none' | 'guard' | 'parry'
export type Encounter = 'miss' | 'block' | 'hurt' | 'defeat'

// Only keep obstacles within reach of a clearing. Probe ahead as well as at
// the next footfall, turning around a trunk before making contact.
export function passage(cover: Cover | undefined, ground: Land['height']) {
  const obstacles = cover ? [
    ...cover.trees.map(t => ({ x:t.x, z:t.z, radius:.38 })),
    ...cover.rocks.map(t => ({ x:t.x, z:t.z, radius:t.size })),
  ].filter(o => o.x > -37 && o.x < 6 && o.z > 76 && o.z < 153) : []
  return (q: Quarry, x: number, z: number) => {
    const {site} = q
    if (x < site.low || x > site.high || Math.abs(z-site.z) > site.range) return false
    const radius = site.chest * .48 + .18
    for (const o of obstacles)
      if ((o.x-x)**2 + (o.z-z)**2 < (o.radius+radius)**2) return false
    return Math.abs(ground(x,z)-q.y) <= .72*Math.hypot(x-q.x,z-q.z)+.01
  }
}

const turns = [0,.5,-.5,1,-1,1.55,-1.55,2.05,-2.05,2.65,-2.65,Math.PI]
export function travel(q: Quarry, dt: number, heading: number, speed: number,
  clear: ReturnType<typeof passage>, ground: Land['height'], face?: number) {
  q.speed = 0
  if (!speed) return
  const step = dt * speed
  for (const offset of turns) {
    const yaw = heading + offset
    const dx = Math.cos(yaw), dz = Math.sin(yaw)
    if (!clear(q,q.x+dx*.72,q.z+dz*.72) || !clear(q,q.x+dx*step,q.z+dz*step)) continue
    const turn = (face ?? yaw)-q.yaw
    q.yaw += Math.atan2(Math.sin(turn),Math.cos(turn)) * Math.min(1,dt*16)
    q.x += dx*step
    q.z += dz*step
    q.y = ground(q.x,q.z)
    q.speed = speed
    q.phase += step*(speed>2 ? 3.6 : 5.4) / Math.sqrt(q.site.chest+.18)
    return
  }
}

export const predatorGap=(q:Quarry)=>q.site.kind==='bear'?1.55:1.24

export function pursue(q:Quarry,p:Walker,dt:number,clear:ReturnType<typeof passage>,ground:Land['height']){
  const bear=q.site.kind==='bear',side=q.site.id.endsWith('2')?-1:1
  const toward=Math.atan2(p.z-q.z,p.x-q.x)
  const d=Math.hypot(q.x-p.x,q.z-p.z)
  const gap=predatorGap(q)
  const recovery=q.cooldown>0
  const recoil=q.recoil>0
  const close=d<gap+.85
  // Circle during the other wolf's bite. Brace, spring forward and withdraw,
  // keeping the jaws facing the quarry through the side and backward steps.
  const lunge=q.windup>0 && q.windup<.18
  let heading=toward+side*(bear?0:Math.min(.57,Math.max(0,d-2)*.18))
  let speed=bear?4.4:5.3
  if (recoil || (recovery && close)) {
    heading=toward+(recoil?Math.PI:side*(d<gap+.46?2.55:1.32))
    speed=recoil?1.95*q.recoil/.32:bear?.56:1.15
  } else if(q.windup) {
    heading=toward
    speed=lunge?Math.min(3.6,Math.max(0,d-gap)/dt):0
  } else if (d<gap+.24) {
    heading=toward+side*1.73
    speed=bear?.42:.98
  } else if(close) speed=Math.min(speed,1.6+4*(d-gap))
  if(!speed){
    const a=toward-q.yaw
    q.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*15)
  }
  q.heading=heading
  travel(q,dt,heading,speed,clear,ground,close||recoil?toward:undefined)
}

export function spacePredators(pack:Quarry[],p:Walker,clear:ReturnType<typeof passage>,ground:Land['height']){
  for(const q of pack){
    if(q.state!=='live'||Math.hypot(q.x-p.x,q.z-p.z)>18)continue
    const gap=predatorGap(q)
    const legal=(x:number,z:number)=>clear(q,x,z)
    separate(q,p,gap,legal,q.yaw+Math.PI)
    for(const other of pack){
      if(other===q || other.state!=='live')continue
      separate(q,other,(gap+predatorGap(other))*.42,
        (x,z)=>legal(x,z)&&Math.hypot(x-p.x,z-p.z)>=gap,q.yaw+Math.PI/2)
    }
    q.y=ground(q.x,q.z)
  }
}

export function predators(herd: Quarry[]) {
  const pack = herd.filter(q => q.site.kind === 'wolf')
  let recovery = 0, wounds = 0, respite = 0
  const distance = (q: Quarry, p: Walker) => Math.hypot(q.x-p.x,q.z-p.z)
  function step(dt: number, p: Walker, guard: Defence) {
    recovery = Math.max(0,recovery-dt)
    respite = Math.max(0,respite-dt)
    const wolves = pack.filter(q => q.state==='live')
    const hunting = wolves.some(q => distance(q,p)<10 || q.health < q.site.health && distance(q,p)<14)
    let event: Encounter | undefined
    let threatened = false
    for (const q of herd) {
      if (!q.site.danger || q.state !== 'live') continue
      const bear = q.site.kind==='bear'
      const d = distance(q,p)
      q.chasing = !respite && p.x < -8 && (bear ? d < (q.health<3 ? 13 : 8) : hunting)
        && p.z >= q.site.z-q.site.range-1 && p.z <= q.site.z+q.site.range+1
      q.cooldown = Math.max(0,q.cooldown-dt)
      q.recoil=Math.max(0,q.recoil-dt)
      if (!q.chasing) {
        q.windup = 0
        continue
      }
      threatened = true
      const reach = bear ? 2.1 : 1.65
      if (q.windup > 0) {
        q.windup = Math.max(0,q.windup-dt)
        if (q.windup > 0) continue
        q.cooldown = bear ? 2.6 : 2
        recovery = 1
        const offset=Math.atan2(p.z-q.z,p.x-q.x)-q.attackAngle
        if (d > reach || Math.cos(offset)<.69) event = 'miss'
        else if (guard !== 'none') {
          event = 'block'
          q.recoil=guard==='parry'?.32:.16
          if (guard === 'parry') q.cooldown += 2
        } else if (++wounds === 3) {
          event = 'defeat'
          respite = 15
          wounds = 0
        } else event = 'hurt'
      } else if (!recovery && !q.cooldown && d < reach-.15) {
        q.attackAngle=Math.atan2(p.z-q.z,p.x-q.x)
        q.windup = bear ? .84 : .6
        recovery = q.windup+.25
      }
    }
    if (!threatened) wounds = 0
    return event
  }
  return {step, remaining:()=>3-wounds}
}
