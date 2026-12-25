import { shortage } from '../economy/caravans.ts'
import { fishMarket, pitMarket } from '../economy/traders.ts'
import type { GameState } from '../save/session.ts'
import { iron, vik, sites, type Site } from './hrafnfjord.ts'

type Stack = [string, number]
export interface Job {
  id: string
  x: number
  z: number
  label: string
  /** What the place has to tell, once: the goods gained are told after it. */
  reply?: string
  cost?: Stack
  reward?: Stack
  market?: string
  daily?: number
  travel?: 'vik'|'home'
  /** Does the work itself and says what came of it (src/westreach/). */
  act?: () => string | undefined
}
const loot: Record<Site['kind'],Stack> = {
  camp:['barley-stew',1], logs:['pine-board',2], rack:['fishing-line',1],
  cart:['iron-ore',1], stone:['silver-penny',1], kiln:['pine-board',1],
  sign:['dried-fish',1], cache:['silver-penny',4],
}
const finds = sites.map(s=>({
  id:s.id,x:s.x,z:s.z,label:'Search '+s.name.replace(/^The /,'the '), reply:s.story,
  reward:s.id==='salt' ? ['salt',1] as Stack : loot[s.kind],
}))
// Daily quantities and exchange rates are proposed balance.
export const jobs:Job[] = [
  {id:'passage',x:0,z:2,label:'Passage to Vikstrand',travel:'vik'},
  {id:'return',x:vik.x,z:4,label:'Passage to Ravnhavn',travel:'home'},
  {id:'curing',x:1155,z:14,label:'Work the drying racks',daily:3,
    reward:['dried-fish',2]},
  {id:'salt-house',x:1165,z:15,label:'Trade with Torleif',market:fishMarket},
  {id:'fish-salt',x:1156,z:24,label:'Vikstrand market',market:fishMarket},
  {id:'mine',x:610,z:1196,label:'Mine iron ore',reward:['iron-ore',2],daily:4},
  {id:'bloom',x:604,z:1171,label:'Smelt 2 ore to 1 bar',cost:['iron-ore',2],
    reward:['iron-bar',1],daily:5},
  {id:'mess',x:616,z:1171,label:'Trade with Runa',market:pitMarket},
  {id:'saw',x:604,z:1160,label:'Saw a log into 3 boards',cost:['pine-timber',1],
    reward:['pine-board',3],daily:4},
  {id:'timber',x:616,z:1158,label:'Haul a pine log',reward:['pine-timber',1],
    daily:3},
  ...finds,
]
export function nearest(at:{x:number;z:number}) {
  return jobs.find(j=>Math.hypot(at.x-j.x,at.z-j.z)<(j.travel ? 2.3 : 3.4))
}
function capacity(game:GameState,job:Job) {
  return job.id==='bloom' && shortage(game,'fish') ? 2 : job.daily!
}
export function remaining(game:GameState,job:Job) {
  const saved=game.deltas.get('hrafnfjord:job/'+job.id)
  if(job.travel || job.market || job.act) return Infinity
  if(!job.daily) return saved ? 0 : 1
  return Math.max(0,capacity(game,job)-(Array.isArray(saved) && saved[0]===game.clock.date.dayNumber ?
    Number(saved[1]) : 0))
}
const goods=([item,count]:Stack)=>count+' '+item.replaceAll('-',' ')
export function complete(game:GameState,job:Job) {
  if(job.market) return job.label
  if(job.act) return job.act() ?? ''
  if(job.travel) {
    game.clock.skip(45*60)
    return ''
  }
  const left=remaining(game,job)
  if(left<=0) return job.daily ? 'Come back tomorrow.' : 'Already searched.'
  const inventory=game.bag.inventory
  const next=inventory.clone()
  if(job.cost && !next.take('northbound:'+job.cost[0],job.cost[1]))
    return 'Needs '+goods(job.cost)+'.'
  if(job.reward && !next.addAll({item:'northbound:'+job.reward[0],count:job.reward[1]}))
    return 'No room in your bag.'
  inventory.adopt(next)
  game.deltas.set('hrafnfjord:job/'+job.id,job.daily ?
    [game.clock.date.dayNumber,capacity(game,job)-left+1] : true)
  return [job.reply,job.reward && '+'+goods(job.reward)].filter(Boolean).join(' · ')
}
export const arrivals = { vik:{ x:vik.x,z:5,y:1.04 },home:{x:0,z:2,y:.9} }
export const towns = [vik,iron]
