import type { GameState } from '../save/session.ts'
import { iron, vik, sites, type Site } from './hrafnfjord.ts'

type Stack = [string, number]
export interface Job {
  id: string
  x: number
  z: number
  label: string
  reply: string
  cost?: Stack
  reward?: Stack
  daily?: number
  travel?: 'vik'|'home'
}
const loot: Record<Site['kind'],Stack> = {
  camp:['barley-stew',1], logs:['pine-board',2], rack:['fishing-line',1],
  cart:['iron-ore',1], stone:['silver-penny',1], kiln:['pine-board',1],
  sign:['dried-fish',1], cache:['silver-penny',4],
}
const finds = sites.map(s=>({
  id:s.id,x:s.x,z:s.z,label:'Search · '+s.name, reply:s.story,
  reward:s.id==='salt' ? ['salt',1] as Stack : loot[s.kind],
}))
// Daily quantities and exchange rates are proposed balance.
export const jobs:Job[] = [
  {id:'passage',x:0,z:2,label:'Work passage to Vikstrand · 45 min',travel:'vik',
    reply:'You haul nets for the skipper. The red sheds of Vikstrand come into view.'},
  {id:'return',x:vik.x,z:4,label:'Work passage to Ravnhavn · 45 min',travel:'home',
    reply:'The skipper drops you at Ravnhavn after a watch on the oars.'},
  {id:'curing',x:1155,z:14,label:'Run the drying racks · collect 2 dried fish',daily:3,
    reward:['dried-fish',2],reply:'Eydis pays your share in dried fish. The miners pay well for it.'},
  {id:'salt-house',x:1165,z:15,label:'Sell 1 iron bar for 6 silver',cost:['iron-bar',1],
    reward:['silver-penny',6],daily:4,reply:'Torleif needs iron for the boat rivets.'},
  {id:'fish-salt',x:1156,z:24,label:'Buy a sack of salt for 2 silver',cost:['silver-penny',2],
    reward:['salt',1],daily:3,reply:'Keep the sack dry on the pass.'},
  {id:'mine',x:610,z:1196,label:'Mine 2 iron ore',reward:['iron-ore',2],daily:4,
    reply:'You work the seam with the pit tools. Take two ore to the glowing furnace.'},
  {id:'bloom',x:604,z:1171,label:'Smelt 2 ore into 1 iron bar',cost:['iron-ore',2],
    reward:['iron-bar',1],daily:5,reply:'The bloom is hammered into a bar. Vikstrand needs rivets.'},
  {id:'mess',x:616,z:1171,label:'Sell 2 dried fish for 5 silver',cost:['dried-fish',2],
    reward:['silver-penny',5],daily:4,reply:'Runa buys the fish for the night shift.'},
  {id:'saw',x:604,z:1160,label:'Saw timber into 3 boards',cost:['pine-timber',1],
    reward:['pine-board',3],daily:4,reply:'Three boards, cut to boat length.'},
  {id:'timber',x:616,z:1158,label:'Haul a pine log',reward:['pine-timber',1],
    daily:3,reply:'The sawyers across the road can cut this log into boards.'},
  ...finds,
]
export function nearest(at:{x:number;z:number}) {
  return jobs.find(j=>Math.hypot(at.x-j.x,at.z-j.z)<(j.travel ? 2.3 : 3.4))
}
export function remaining(game:GameState,job:Job) {
  const saved=game.deltas.get('hrafnfjord:job/'+job.id)
  if(job.travel) return Infinity
  if(!job.daily) return saved ? 0 : 1
  return job.daily-(Array.isArray(saved) && saved[0]===game.clock.date.dayNumber ?
    Number(saved[1]) : 0)
}
export function complete(game:GameState,job:Job) {
  if(job.travel) {
    game.clock.skip(45*60)
    return job.reply
  }
  const left=remaining(game,job)
  if(left<=0) return job.daily ? 'Come back tomorrow.' : 'Already searched.'
  const inventory=game.bag.inventory
  const next=inventory.clone()
  if(job.cost && !next.take('northbound:'+job.cost[0],job.cost[1]))
    return 'You lack the goods for this exchange.'
  if(job.reward && !next.addAll({item:'northbound:'+job.reward[0],count:job.reward[1]}))
    return 'Make room in your pack first.'
  inventory.adopt(next)
  game.deltas.set('hrafnfjord:job/'+job.id,job.daily ?
    [game.clock.date.dayNumber,job.daily-left+1] : true)
  const gain=job.reward ? '  +'+job.reward[1]+' '+job.reward[0].replaceAll('-',' ') : ''
  return job.reply+gain
}
export const arrivals = { vik:{ x:vik.x,z:5,y:1.04 },home:{x:0,z:2,y:.9} }
export const towns = [vik,iron]
