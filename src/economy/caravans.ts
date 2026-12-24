import { trail } from '../world/cove.ts'
import { roads } from '../world/hrafnfjord.ts'
import type { GameState } from '../save/session.ts'
import { cartId, traderFor, wagons } from './traders.ts'
import { loadMarket, silver, storeMarket } from './trade.ts'
import { SECONDS_PER_DAY as day } from '../simulation/calendar.ts'
import type { Spot } from '../ui/navigation.ts'

type Way = readonly [number,number,number]
const [north,coast,pit,high]=roads as [Way[],Way[],Way[],Way[]]
const approach:Way[]=[...Array.from({length:40},(_,i):Way=>[trail(33+i*3),33+i*3,0]),[0,175,0],[0,290,0],...north]
const junction=coast.findIndex(p=>p[0]===815)
const paths=[
  [...approach,...coast.slice(1)],
  [...coast.slice(junction).reverse(),...high.slice(1),pit.at(-1)!],
  [...approach,...pit.slice(1)].reverse(),
]
const endpoints=['Ravnhavn → Vikstrand','Vikstrand → Ironwood','Ironwood → Ravnhavn']
const departures=[7.75,8.25,9.5]
export const distance=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.z-b.z)
export const lines=wagons.map((w,i)=>{
  const points=paths[i]!
  const lengths=[0]
  for(let j=1;j<points.length;j++){
    const [x,z]=points[j]!,[a,b]=points[j-1]!
    lengths.push(lengths[j-1]!+Math.hypot(x-a,z-b))
  }
  const total=lengths.at(-1)!
  const hazard=[ [0,290],[854,682],[388,765] ][i]!
  const index=points.findIndex(p=>p[0]===hazard[0] && p[1]===hazard[1])
  const attack=lengths[index]!
  const start=departures[i]!*3600
  // At normal speed 30 game seconds elapse per real second.
  const secondsPerMetre=18
  return {...w,points,lengths,total,attack,route:endpoints[i]!,start,
    finish:start+total*secondsPerMetre, raid:start+attack*secondsPerMetre,
    secondsPerMetre,cart:cartId(w.id),key:'hrafnfjord:run/'+w.id}
})
export type Line=typeof lines[number]
export function along(line:Line,metres:number) {
  const d=Math.max(0,Math.min(line.total,metres))
  let i=1
  while(i<line.lengths.length-1 && line.lengths[i]!<d)i++
  const [x,z]=line.points[i-1]!,[a,b]=line.points[i]!
  const t=(d-line.lengths[i-1]!)/(line.lengths[i]!-line.lengths[i-1]!)
  return {x:x+(a-x)*t,z:z+(b-z)*t,yaw:Math.atan2(x-a,z-b)}
}
// Level ground beside each crossing, clear of the trees, rocks and refuge.
const camps={salt:{x:7,z:290},fish:{x:860,z:684},iron:{x:390,z:775}}
export const camp=(line:Line)=>camps[line.id]
export type Outcome='loaded'|'delivered'|'lost'|'robbed'|'empty'
interface Run {
  day:number
  status:Outcome
  escort:boolean
  walked:number
  last:number
  passed:boolean
}
export function run(game:GameState,line:Line):Run|undefined {
  const r=game.deltas.get(line.key)
  if(!r || typeof r!=='object'||Array.isArray(r)||typeof r.day!=='number'||
    !['loaded','delivered','lost','robbed','empty'].includes(String(r.status)))return
  return {day:r.day,status:r.status as Outcome,escort:r.escort===true,
    walked:typeof r.walked==='number'?r.walked:0,last:typeof r.last==='number'?r.last:0,passed:r.passed===true}
}
const save=(game:GameState,l:Line,r:Run)=>game.deltas.set(l.key,{...r})
const clock=(g:GameState)=>g.clock.state.seconds
const date=(g:GameState)=>Math.floor(clock(g)/day)
export const safeId=(l:Line)=>'hrafnfjord:watch/'+l.id
export const safe=(game:GameState,l:Line)=>
  Number(game.deltas.get(safeId(l))??-1)>clock(game)
export function bounty(game:GameState,l:Line){
  if(safe(game,l))return false
  game.deltas.set(safeId(l),clock(game)+day)
  credit(game,9)
  return true
}
const payId='hrafnfjord:reward/road'
export const due=(g:GameState)=>Math.max(0,Number(g.deltas.get(payId))||0)
function credit(g:GameState,n:number) {
  g.deltas.set(payId,due(g)+n)
  collect(g)
}
export function collect(g:GameState) {
  if(!due(g)||!g.bag.inventory.addAll({item:silver,count:due(g)}))return false
  g.deltas.revert(payId)
  return true
}
function inventory(g:GameState,id:string,at:number) {
  const trader=traderFor(id)!
  const state=loadMarket(g,trader,at)
  return {
    stock:(item:string)=>Math.floor(state.stock[item]??0),
    change(item:string,n:number){
      state.stock[item]=(state.stock[item]??0)+n
      storeMarket(g,trader,state)
    },
  }
}
export function cargo(g:GameState,l:Line){
  return inventory(g,l.cart,clock(g)).stock(l.item)
}
function depart(g:GameState,l:Line,d:number):Run {
  const source=inventory(g,l.from,d*day+l.start)
  const n=Math.min(3,source.stock(l.item))
  source.change(l.item,-n)
  const wagon=inventory(g,l.cart,d*day+l.start)
  wagon.change(l.item,n-wagon.stock(l.item))
  return {day:d,status:n?'loaded':'empty',escort:false,walked:0,last:0,passed:false}
}
export function progress(g:GameState,l:Line,r:Run) {
  return (clock(g)-day*r.day-l.start)/l.secondsPerMetre
}
export function position(g:GameState,l:Line) {
  const r=run(g,l)
  if(!r || r.status!=='loaded')return
  const m=progress(g,l,r)
  if(m<0||m>l.total)return
  return along(l,m)
}
export function enlist(g:GameState,l:Line,player:Spot) {
  const r=run(g,l),p=position(g,l)
  if(!p||!r||distance(p,player)>5||r.escort||!cargo(g,l)||progress(g,l,r)>l.total-120)return false
  save(g,l,{...r,escort:true,last:progress(g,l,r)})
  return true
}
// One or two of the three crossings have a watch. A calendar seed keeps
// the chart, the encounter and a time-skipped delivery in agreement.
export function watchPlan(dayNumber:number,l:Line) {
  const lane=lines.indexOf(l)
  let roll=Math.imul(dayNumber+13,0x45d9f3b)
  roll=Math.imul(roll^(roll>>>16),0x45d9f3b)
  const seed=(roll^(roll>>>16))>>>0
  const mask=dayNumber===0?2:dayNumber===1?5:1+seed%6
  const variation=(seed>>>(lane*8))&255
  return {guarded:!!(mask & (1<<lane)),phase:variation*.025,
    reach:19+variation%16,deadline:l.raid+580+variation}
}
export function patrolled(game:GameState,l:Line) {
  return watchPlan(date(game),l).guarded
}
export function fine(game:GameState) {
  if(!wanted(game))return 0
  const amount=Math.min(18,game.bag.inventory.count(silver))
  if(amount)game.bag.inventory.take(silver,amount)
  game.deltas.revert('hrafnfjord:wanted/until')
  return amount
}
function loss(g:GameState,l:Line,r:Run,at:number,player:boolean) {
  const wagon=inventory(g,l.cart,at)
  wagon.change(l.item,-wagon.stock(l.item))
  r.status=player?'robbed':'lost'
  // The receiver has to draw emergency rations from the remaining stock.
  const dest=inventory(g,l.to,at)
  const stock=dest.stock(l.item)
  // Runa sets any surplus aside for the households until the next supply.
  const reserve=l.id==='fish'?Math.max(0,stock-4):0
  dest.change(l.item,-Math.min(stock,Math.max(2,reserve)))
  g.deltas.set('hrafnfjord:shortage/'+l.id,at+day)
  save(g,l,r)
}
export function rob(g:GameState,l:Line,player:Spot) {
  const r=run(g,l),p=position(g,l),n=cargo(g,l)
  if(!r||!p||distance(p,player)>4||!n||!g.bag.inventory.addAll({item:l.item,count:n}))return false
  loss(g,l,r,clock(g),true)
  g.standing.apply(l.from,{kind:'friendship',delta:-12})
  g.deltas.set('hrafnfjord:wanted/until',clock(g)+day)
  return true
}
export const wanted=(g:GameState)=>Number(g.deltas.get('hrafnfjord:wanted/until')??0)>clock(g)
export const shortage=(g:GameState,id:string)=>Number(g.deltas.get('hrafnfjord:shortage/'+id)??0)>clock(g)
// One active load per route. Distant runs advance without a scene or physics.
// Resolve a pending run on a time jump. Never replay a day on a clock rewind.
export function advance(g:GameState,l:Line,player?:Spot) {
  const now=clock(g),today=date(g)
  let r=run(g,l)
  let message=''
  function resolve(s:Run){
    if(s.status!=='loaded')return
    if(!cargo(g,l)){
      s.status='empty'
      save(g,l,s)
      return
    }
    const t=now-s.day*day
    if(t<l.start)return
    const d=progress(g,l,s)
    let changed=false
    if(s.escort && d>s.last){
      const gap=d-s.last
      if(gap<=8 && player && distance(player,along(l,d))<13)s.walked+=gap
      s.last=d
      changed=true
    }
    const plan=watchPlan(s.day,l)
    if(!s.passed && t>=plan.deadline){
      const when=s.day*day+plan.deadline
      const watched=Number(g.deltas.get(safeId(l))??0)>when
      // Patrols change at midnight. An escort must defeat the raider
      // or have cleared this camp before the wagon leaves the danger zone.
      if(!watched && !plan.guarded){
        loss(g,l,s,when,false)
        message=l.name+' raided. A nine-silver bounty is posted.'
        return
      }
      s.passed=true
      changed=true
    }
    if(t>=l.finish){
      const at=s.day*day+l.finish
      const wagon=inventory(g,l.cart,at),n=wagon.stock(l.item)
      wagon.change(l.item,-n)
      inventory(g,l.to,at).change(l.item,n)
      if(n)g.deltas.revert('hrafnfjord:shortage/'+l.id)
      changed=true
      s.status=n?'delivered':'empty'
      if(n && s.escort && s.walked>=120 && player && distance(player,along(l,l.total))<16){
        credit(g,12)
        message=l.name+' delivered. Escort pay: 12 silver.'
      }
    }
    if(changed)save(g,l,s)
  }
  if(r)resolve(r)
  if((!r||r.day<today) && now-today*day>=l.start){
    r=depart(g,l,today)
    save(g,l,r)
    resolve(r)
  }
  return message
}
export function roadNotes(g:GameState){
  const notes=lines.map(l=>{
    const s=run(g,l)
    const time=new Date(l.start*1000).toISOString().slice(11,16)
    const state=s?.day===date(g)?s.status:'waiting'
    const escort=s?.escort&&state==='loaded'?' · escorted '+Math.floor(s.walked)+' m':''
    return time+' '+l.route+' · '+state+escort+(safe(g,l)?' · safe':patrolled(g,l)?' · patrol':' · bounty 9')
  })
  if(shortage(g,'fish'))notes.push('Ironwood lacks food. Sell dried fish to Runa until she has six to restore the full shift.')
  if(wanted(g))notes.push('Wanted for robbery. Keep clear of the patrols until tomorrow.')
  if(due(g))notes.push('Make room for '+due(g)+' silver. Press Y to collect.')
  return notes
}
