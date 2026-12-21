import {inspectTrail} from './traces.ts'
import type { Vec } from '../combat/archery.ts'
import type { GameState } from '../save/session.ts'
import { practice } from '../simulation/skills.ts'

import { huntingCamp } from './hunt-camp.ts'
import { elkAbroad, elkGround, takeElk } from '../npc/elk-hunt.ts'
import { passage, predators, pursue, spacePredators, predatorGap, travel, type Cover, type Defence } from './woodland.ts'

// Proposed ranges, alert distances and yields. IDs also key the daily save.
const smallGame = 'northbound:game-meat'
// `wary` scales the distance at which an animal startles.
const prey = { health:1, danger:false, portions:1, meat:smallGame, wary:1 }
const wolf = { ...prey, kind:'wolf', name:'Grey wolf', low:-31, high:-8, range:10,
  chest:.73, health:2, danger:true, portions:0 }
const clearings = [
  { ...prey, id:'ravnhavn:game/stag', kind:'stag', name:'Red deer', x:-7.35, z:104,
    low:-16, high:-2, range:5, chest:.96, meat:'northbound:venison', portions:3 },
  { ...prey, id:'ravnhavn:game/boar', kind:'boar', name:'Wild boar', x:-11, z:132,
    low:-18, high:-2, range:5, chest:.57, meat:'northbound:boar-meat', portions:2 },
  { ...prey, id:'ravnhavn:game/hare', kind:'hare', name:'Mountain hare', x:-4, z:94,
    low:-10, high:-1, range:5, chest:.25 },
  { ...prey, id:'ravnhavn:game/fox', kind:'fox', name:'Red fox', x:-7, z:118,
    low:-13, high:-2, range:6, chest:.4, portions:0 },
  { ...wolf, id:'ravnhavn:game/wolf-1', x:-22, z:110 },
  { ...wolf, id:'ravnhavn:game/wolf-2', x:-24, z:114 },
  { ...prey, id:'ravnhavn:game/bear', kind:'bear', name:'Brown bear', x:-17.5, z:139,
    low:-26, high:-8, range:8, chest:.91, health:3, danger:true, portions:4 },
  // Ketil's bull (src/npc/elk-hunt.ts): only in the woods while the hunt is on.
  { ...prey, id:'ravnhavn:game/elk', kind:'elk', name:'Bull elk', x:elkGround.x, z:elkGround.z,
    low:-30, high:-8, range:4, chest:1.3, health:3, meat:'northbound:venison', portions:5, wary:1.6 },
]

export type Walker = { x: number; z: number; speed: number; travel?: {sneak:number;crawl:number;brush:number} }
/** The elk is drawn and hit as the red deer at this size. */
export const elkScale = 1.35
type Ground = (x: number, z: number) => number

function animal(site: typeof clearings[number], ground: Ground) {
  return {
    site, x: Number(site.x), z: Number(site.z), y: ground(site.x, site.z),
    speed: 0, yaw: Math.PI, phase: 0, time: 0, alert: false,
    health:site.health, recoil:0, attackAngle:0, windup:0, cooldown:0, chasing:false, escape:0, heading:Math.PI,
    state: 'live' as 'live' | 'down' | 'taken', fall: 0,
    /** Not in the woods now (the elk outside Ketil's hunt): not drawn, hit or hinted. */
    away: false,
  }
}
export type Quarry = ReturnType<typeof animal>

// First intersection of an arrow segment and an ellipsoid in metres.
function entry(a: Vec, b: Vec, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const u = (a.x-x)/rx, v = (a.y-y)/ry, w = (a.z-z)/rz
  const dx = (b.x-a.x)/rx, dy = (b.y-a.y)/ry, dz = (b.z-a.z)/rz
  const c = u*u + v*v + w*w - 1
  if (c <= 0) return 0
  const d = dx*dx + dy*dy + dz*dz
  const dot = u*dx + v*dy + w*dz
  const disc = dot*dot - d*c
  if (disc < 0 || dot >= 0 || !d) return Infinity
  const t = (-dot-Math.sqrt(disc))/d
  return t <= 1 ? t : Infinity
}

export function hunt(game: GameState, ground: Ground, cover?: Cover) {
  const herd = clearings.map(site => animal(site, ground))
  const dangerous=herd.filter(q=>q.site.danger)
  const trace=inspectTrail(herd)
  const clear = passage(cover,ground)
  const hare = herd.find(q=>q.site.kind==='hare')!
  const camp = huntingCamp(game,hare)
  let encounter = predators(herd)
  let loaded: GameState['deltas'] | undefined
  let day = -1
  function sync() {
    const today = game.clock.date.dayNumber
    if (loaded === game.deltas && today === day) return
    loaded = game.deltas
    day = today
    encounter = predators(herd)
    for (const q of herd) {
      Object.assign(q, animal(q.site, ground))
      q.away = absent(q)
      const data = loaded.get(q.site.id)
      if (!data || typeof data !== 'object' || Array.isArray(data) || data.day !== day) continue
      if (typeof data.x !== 'number' || data.x < q.site.low || data.x > q.site.high) continue
      q.x = data.x
      if (typeof data.z === 'number' && Math.abs(data.z-q.site.z)<=q.site.range) q.z=data.z
      q.yaw = typeof data.yaw==='number' ? data.yaw : data.direction===1 ? 0 : Math.PI
      q.y = ground(q.x, q.z)
      if (typeof data.health==='number' && data.health>0 && data.health<q.site.health) {
        q.health=data.health
        continue
      }
      q.state = data.taken ? 'taken' : 'down'
      q.fall = 1
    }
  }
  function absent(q: Quarry) {
    return q.site.kind === 'elk' && !elkAbroad(game)
  }
  function save(q: Quarry) {
    game.deltas.set(q.site.id, { day, x: q.x, z:q.z, yaw:q.yaw, health:q.health, taken: q.state === 'taken' })
  }
  function step(dt: number, player: Walker, guard: Defence='none') {
    sync()
    if (camp.check()) {
      hare.y = ground(hare.x,hare.z)
      hit(hare.site.id,'snare')
    }
    const event = encounter.step(dt,player,guard)
    for (const q of herd) {
      q.away = absent(q)
      if (q.away) continue
      if (q.state !== 'live') {
        q.fall = Math.min(1, q.fall + dt * (q.site.kind === 'bear' ? 1.32 : q.site.danger ? 1.68 : 2.6))
        continue
      }
      const distance = Math.hypot(q.x - player.x, q.z - player.z)
      if (distance > 65) continue
      q.time += dt
      q.alert = distance < 15
      const {site} = q
      const low=player.travel
      const cover=low ? 1-.24*low.sneak-.18*low.crawl-.1*low.brush*low.sneak : 1
      const startled = distance < (player.speed > 2 ? 13 : 5*cover) * site.wary
      const toward = Math.atan2(player.z-q.z,player.x-q.x)
      let speed = 0
      if (q.chasing) {
        pursue(q,player,dt,clear,ground)
        continue
      } else if (!site.danger && (startled || q.escape>0)) {
        q.escape = startled ? .85 : q.escape-dt
        q.heading = toward+Math.PI
        speed = site.kind==='hare' ? 5.7 : site.kind==='elk' ? 5.2 : 4.8
      } else {
        const home = Math.hypot(q.x-site.x,q.z-site.z)
        if (home > 4 && (!q.alert || site.danger)) {
          q.heading = Math.atan2(site.z-q.z,site.x-q.x)
          speed = 1
        } else if (!q.alert && q.time%11>7) {
          q.heading = Math.PI + Math.sin(q.time*.37+site.z)*2.9
          speed = .62
        }
      }
      travel(q,dt,q.heading,speed,clear,ground)
    }
    spacePredators(dangerous,player,clear,ground)
    return event
  }
  function cast(a: Vec, b: Vec) {
    let closest: { fraction: number; animal: string } | undefined
    for (const q of herd) {
      if (q.state !== 'live' || absent(q)) continue
      // The elk is the deer's shape, larger (src/world/hunt-view.ts).
      const elk = q.site.kind === 'elk'
      const stag = q.site.kind === 'stag' || elk
      const y = q.y + q.site.chest*(q.site.kind==='hare'?.86:1)
      const scale = elk ? elkScale : stag || q.site.kind==='boar' ? 1 : q.site.chest/.73
      const dx = Math.cos(q.yaw), dz = Math.sin(q.yaw)
      const local = (v:Vec) => ({
        x: (v.x-q.x)*dx+(v.z-q.z)*dz, y:v.y-y, z:(v.z-q.z)*dx-(v.x-q.x)*dz,
      })
      const from=local(a), to=local(b)
      const fraction = Math.min(
        entry(from,to,0,0,0,.66*scale,.34*scale,.265*scale),
        entry(from,to,.69*scale,stag ? .31*scale : .1*scale,0,.26*scale,stag ? .39*scale : .22*scale,.19*scale),
      )
      if (fraction < (closest?.fraction ?? Infinity)) closest = { fraction, animal: q.site.id }
    }
    return closest
  }
  function hit(id: string, weapon: 'arrow' | 'spear' | 'blade' | 'snare' = 'arrow') {
    sync()
    const q = herd.find(a => a.site.id === id)
    if (!q || q.state !== 'live' || absent(q)) return
    q.windup=0
    q.cooldown=.55
    q.recoil=.32
    if (--q.health > 0) {
      // Wounded prey bolts, within its clearing.
      if (!q.site.danger) q.escape = 2
      save(q)
      return q.site.name+' · '+q.health+' hits left'
    }
    q.chasing=false
    q.state = 'down'
    q.speed = 0
    save(q)
    if (weapon==='arrow') practice(game, 'archery', 2)
    return q.site.name + ' down. Approach and press N to dress it before midnight.'
  }
  function nearby(p: Walker) {
    return herd.find(q => q.state === 'down' && !absent(q) && Math.hypot(q.x-p.x,q.z-p.z) < 2.6)
  }
  function dress(p: Walker, targetId?:string) {
    sync()
    const q = nearby(p)
    if(targetId && q?.site.id!==targetId)return 'The animal is out of reach.'
    if (!q) return camp.work(p,true)
    const pack = game.bag.inventory.clone()
    if ((q.site.portions && !pack.addAll({ item: q.site.meat, count: q.site.portions })) ||
        !pack.addAll({ item: 'northbound:game-hide', count: 1 }))
      return 'Make room for both meat and hide, then try again.'
    if(q.site.kind==='stag' && !pack.addAll({item:'northbound:stag-antlers',count:1}))
      return 'Make room for the antlers as well, then try again.'
    game.bag.inventory.adopt(pack)
    q.state = 'taken'
    save(q)
    if (q.site.kind === 'elk') {
      takeElk(game)
      q.away = true
      return 'Venison ×' + q.site.portions + ' and a hide from the bull. Go and tell Ketil.'
    }
    if(q.site.kind==='stag')return 'Venison ×'+q.site.portions+' and a hide · Stag antlers ×1. Ketil buys both hide and antlers.'
    if (!q.site.portions) return 'Game hide ×1 · Tan it or sell to Ketil.'
    return pack.registry.get(q.site.meat).name + ' ×' + q.site.portions + ' and a hide. Asmund buys meat, Ketil buys hides.'
  }
  function hint(p: Walker) {
    const foe = herd.find(q=>q.chasing && q.windup) ?? herd.find(q=>q.chasing)
    if (foe) return (foe.windup ? 'Guard now! ' : '') + foe.site.name +
      ' · B to guard · 8 to dodge'
    const down = nearby(p)
    if (down) return 'N · Dress ' + down.site.name.toLowerCase()
    const job = camp.work(p,false)
    if (job) return job
    const sign=trace(p)
    if(sign)return sign.name+' tracks · '+sign.direction+' · N to inspect'
    // The elk first: it is what the player came for.
    for (const q of [...herd].sort((a, b) => +(b.site.kind === 'elk') - +(a.site.kind === 'elk'))) {
      if (q.state === 'taken' || absent(q) || Math.abs(p.z-q.z)>6 || p.x < q.site.low-3 || p.x > 3) continue
      if (q.state === 'down') return q.site.name + ' down · Approach to collect'
      if (q.site.danger) return q.site.name + ' tracks · Beware of predators east of the trail'
      return q.site.name + ' tracks · ' + (p.x > q.x ? 'East' : 'West') + ' · C to walk quietly'
    }
    return ''
  }
  sync()
  function bodies(p:Walker){
    return dangerous.filter(q=>q.state==='live'&&Math.hypot(p.x-q.x,p.z-q.z)<18)
      .map(q=>({id:q.site.id,x:q.x,y:q.y,z:q.z,stature:q.site.chest+.25,footprint:predatorGap(q)-.33}))
  }
  return { herd, bodies, remaining:()=>encounter.remaining(), step, cast, hit, dress, hint, nearby, trace, work:(p:Walker)=>camp.work(p,false) }
}
