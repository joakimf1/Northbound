import * as T from 'three'
import { lines, type Line } from '../economy/caravans.ts'
import { sites } from './hrafnfjord.ts'
import { tar, oak, type Yard } from './fjord-carpentry.ts'

function arm(line:Line,junction:number,forward:boolean){
  const i=line.points.findIndex(p=>p[0]===junction)
  const [x,z]=line.points[i]!, [a,b]=line.points[i+(forward?1:-1)]!
  const metres=forward?line.total-line.lengths[i]!:line.lengths[i]!
  return {name:line.route.split(' → ')[forward?1:0]!,yaw:Math.atan2(z-b,a-x),
    distance:Math.round(metres/10)*10}
}
const salt=lines[0]!,fish=lines[1]!,iron=lines[2]!
export const wayposts=sites.filter(s=>s.kind==='sign').map(s=>({
  ...s, arms:s.id==='fork'
    ?[arm(salt,205,true),arm(iron,205,false),arm(salt,205,false)]
    :[arm(salt,815,true),arm(fish,815,true),arm(salt,815,false)],
}))
export function directions(x:number,z:number){
  // The boards can be read from the road; close up, the text helps.
  const p=wayposts.find(p=>Math.hypot(x-p.x,z-p.z)<5)
  return p?.arms.map(a=>a.name+' '+a.distance+' m').join(' · ')
}

// Each vane points down the actual first road segment. A shared texture
// on opposite faces keeps lettering upright from either approach.
export function signBoards(b:Yard,id:string,y:number){
  const post=wayposts.find(p=>p.id===id)!
  const group=new T.Group()
  b.box(0,1.52,0,.21,3.32,.21,tar)
  b.box(0,3.17,0,.28,.12,.28,oak)
  post.arms.forEach(({name,distance,yaw},i)=>{
    const h=2.86-i*.51
    b.origin(post.x,y,post.z,yaw)
    b.box(.99,h,0,2.19,.43,.15,i===0?tar:oak)
    for(const s of [-1,1])b.box(2.14,h+s*.095,0,.38,.095,.17,oak,'wood',-s*.53)
    const c=document.createElement('canvas')
    c.width=512
    c.height=96
    const ctx=c.getContext('2d')!
    ctx.textAlign='center'
    ctx.font='bold 53px Georgia, serif'
    ctx.fillStyle='#fff0c5'
    ctx.shadowBlur=4
    ctx.shadowColor='#201006'
    ctx.fillText(name+'  '+distance+' m',256,65,480)
    const map=new T.CanvasTexture(c)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const ink=new T.MeshBasicMaterial({map,alphaTest:.24})
    const board=new T.PlaneGeometry(1.93,.37)
    for(const sign of [-1,1]){
      const label=new T.Mesh(board,ink)
      label.position.set(1.075,h,sign*.079).applyAxisAngle(new T.Vector3(0,1,0),yaw)
      label.rotation.y=yaw+(sign<0?Math.PI:0)
      group.add(label)
    }
    group.addEventListener('removed',()=>{map.dispose();ink.dispose();board.dispose()})
  })
  group.position.set(post.x,y,post.z)
  return group
}
