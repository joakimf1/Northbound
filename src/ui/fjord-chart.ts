import { iron, vik, roads, seaLane, sites } from '../world/hrafnfjord.ts'
import { sample } from '../world/region.ts'
import type { Spot } from './navigation.ts'

// Chart the inhabited portion in detail. Compress the empty open sea.
export function offChart(p:Spot) {
  return p.x < -150 || p.x>1390 || p.z < -155 || p.z>1300
}
const ports=[{name:'Ravnhavn',x:0,z:0},vik,iron]
export function chartSpot(px:number,py:number,wide=false) {
  const spot=chartPoint(px,py,wide)
  return [...ports,...sites].find(p=>Math.hypot(p.x-spot.x,p.z-spot.z)<27)??spot
}
const coastlines=new Map<boolean,HTMLCanvasElement>()
/** Where the compass points on the sheets, which have inland (south) at the top. */
export function compassRose(ctx:CanvasRenderingContext2D,x:number,y:number,r=25) {
  ctx.save()
  ctx.translate(x,y)
  ctx.lineWidth=1.2
  ctx.strokeStyle='#5a3a26'
  ctx.beginPath()
  ctx.arc(0,0,r*.62,0,Math.PI*2)
  ctx.stroke()
  // Eight points, the four between them shorter; each is half in shade.
  for(let i=0;i<8;i++) {
    const long=i%2===1
    ctx.save()
    ctx.rotate((long ? i-1 : i+1)*Math.PI/4)
    const tip=long ? r : r*.56, waist=r*.17
    for(const s of [-1,1]) {
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(s*waist,-waist)
      ctx.lineTo(0,-tip)
      ctx.closePath()
      ctx.fillStyle=s<0 ? '#f3e2b8' : '#5a3a26'
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.lineWidth=3.5
  ctx.strokeStyle='#e9d7ac'
  for(const [name,dx,dy] of [['N',0,1],['E',-1,0],['S',0,-1],['W',1,0]] as const) {
    ctx.font=name==='N' ? 'bold 17px Georgia' : '13px Georgia'
    ctx.strokeText(name,dx*(r+9),dy*(r+10))
    ctx.fillStyle=name==='N' ? '#8c2f1c' : '#392c20'
    ctx.fillText(name,dx*(r+9),dy*(r+10))
  }
  ctx.restore()
}
export interface RoadMark extends Spot { kind:'wagon'|'raider'|'watch' }
export function chart(ctx:CanvasRenderingContext2D,at:Spot,markers:Spot[],wide=false,traffic:RoadMark[]=[]) {
  const X=(x:number)=>wide ? 315-x*.1575 : 556-x*.39
  const Y=(z:number)=>wide ? 285-z*.1425 : 499-z*.376
  ctx.save()
  let paper=coastlines.get(wide)
  if(!paper){
    paper=document.createElement('canvas')
    paper.width=630
    paper.height=570
    const terrain=paper.getContext('2d')!
    terrain.fillStyle='#e1cc9f'
    terrain.fillRect(0,0,630,570)
    for(let y=0;y<570;y+=5)for(let x=0;x<630;x+=5) {
      const p=chartPoint(x,y,wide)
      const h=sample(p.x,p.z)
      terrain.fillStyle=h<0?'#628b92':h>114?'#b4a995':h>77?'#b6b087':h>35?'#aeb287':'#d5c599'
      terrain.fillRect(x,y,5,5)
    }
    coastlines.set(wide,paper)
  }
  ctx.drawImage(paper,0,0)
  function trace(nodes:readonly (readonly number[])[],ink:string,width:number) {
    ctx.beginPath()
    for(const v of nodes)ctx.lineTo(X(v[0]!),Y(v[1]!))
    ctx.lineWidth=width
    ctx.strokeStyle=ink
    ctx.stroke()
  }
  for(const path of [...roads,[[0,0],[0,380]]]) {
    trace(path,'#f6ddab',6)
    trace(path,'#895734',2.5)
  }
  ctx.setLineDash([6,5])
  trace(seaLane,'#e5f4de',2)
  ctx.setLineDash([])
  function dot(p:Spot,r:number,ink:string) {
    ctx.beginPath()
    ctx.arc(X(p.x),Y(p.z),r,0,Math.PI*2)
    ctx.fillStyle=ink
    ctx.fill()
    ctx.lineWidth=1.6
    ctx.strokeStyle='#ffeabe'
    ctx.stroke()
  }
  function label(s:string,x:number,y:number,size=16) {
    ctx.font='bold '+size+'px Georgia'
    ctx.strokeStyle='#e9d7ac'
    ctx.lineWidth=4
    ctx.strokeText(s,x,y)
    ctx.fillStyle='#372818'
    ctx.fillText(s,x,y)
  }
  label('Hrafnfjord',22,35,26)
  label('↑ Inland',525,34)
  compassRose(ctx,577,86)
  for(const site of sites)dot(site,4,'#764123')
  for(const p of ports) {
    dot(p,7,'#70351f')
    label(p.name,X(p.x)-45,Y(p.z)-16,21)
  }
  if (!wide) label('High road',136,225)
  if (!wide) label('Falls',568,416)
  ctx.fillStyle='#f8eacc'
  ctx.font='italic 17px Georgia'
  ctx.fillText(wide?'Hrafnfjord    4 × 4 km':'Coastal passage',246,555)
  for(const m of traffic)dot(m,m.kind==='wagon'?6:4,m.kind==='wagon'?'#107964':m.kind==='watch'?'#416395':'#be2717')
  if(traffic.length)label('Green: cart    Red: raiders    Blue: watch',16,65,14)
  markers.forEach((m,i)=>{
    dot(m,8,'#c3861c')
    label(String(i+1),X(m.x)+7,Y(m.z)-5)
  })
  dot(at,6,'#092d53')
  ctx.restore()
}
function chartPoint(px:number,py:number,wide:boolean) {
  if (wide) return {x:(315-px)/.1575,z:(285-py)/.1425}
  return {x:(556-px)/.39,z:(499-py)/.376}
}
