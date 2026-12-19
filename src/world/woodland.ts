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
  clear: ReturnType<typeof passage>, ground: Land['height']) {
  q.speed = 0
  if (!speed) return
  const step = dt * speed
  for (const offset of turns) {
    const yaw = heading + offset
    const dx = Math.cos(yaw), dz = Math.sin(yaw)
    if (!clear(q,q.x+dx*.72,q.z+dz*.72) || !clear(q,q.x+dx*step,q.z+dz*step)) continue
    const turn = yaw-q.yaw
    q.yaw += Math.atan2(Math.sin(turn),Math.cos(turn)) * Math.min(1,dt*16)
    q.x += dx*step
    q.z += dz*step
    q.y = ground(q.x,q.z)
    q.speed = speed
    q.phase += step*(speed>2 ? 3.6 : 5.4) / Math.sqrt(q.site.chest+.18)
    return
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
        if (d > reach) event = 'miss'
        else if (guard !== 'none') {
          event = 'block'
          if (guard === 'parry') q.cooldown += 2
        } else if (++wounds === 3) {
          event = 'defeat'
          respite = 15
          wounds = 0
        } else event = 'hurt'
      } else if (!recovery && !q.cooldown && d < reach-.15) {
        q.windup = bear ? .84 : .6
        recovery = q.windup+.25
      }
    }
    if (!threatened) wounds = 0
    return event
  }
  return {step, remaining:()=>3-wounds}
}
