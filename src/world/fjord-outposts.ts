import { openFires } from './night-lights.ts'
import { awning, stone, stockfish } from './fjord-forms.ts'
import { yards, flutter } from './outpost-yards.ts'
import { lamps } from './daylight.ts'
import { fjordSmoke } from './fjord-smoke.ts'
import { signBoards } from './wayposts.ts'
import * as T from 'three'
import { outpostLife } from '../character/outpost-life.ts'
import { Yard, materials, edge, oak, tar, slate } from './fjord-carpentry.ts'
import { crafted } from './craft.ts'
import { dock, houses, iron, vik, sites, type Site } from './hrafnfjord.ts'
import { jetty } from './jetty.ts'
import { adit, lanterns } from './mine.ts'
import { outpostHouse, panes } from './outpost-houses.ts'
import { regionHeight } from './region.ts'
import { random } from './cove.ts'
import { cartWheel, lantern, tent } from './workpieces.ts'

function stall(b:Yard,x:number,z:number,cloth:number) {
  for(const side of [-1,1]) for(const end of [-1,1])
    b.beam([x+side*1.65,0,z+end],[x+side*1.65,2.5,z+end],.07)
  for (const end of [-1,1]) {
    b.beam([x-1.87,2.37,z+end*1.12],[x+1.87,2.37,z+end*1.12],.05)
    for (const side of [-1,1])
      b.beam([x+side*1.65,2.41,z+end*1.14],[x+side*1.65,2.766,z],.049)
  }
  b.beam([x-1.86,2.642,z],[x+1.86,2.642,z],.056)
  for(let i=0;i<9;i++)
    b.part(awning(i).translate(x,0,z),i%2?0xd9c294:cloth,'cloth')
  b.box(x,.48,z-.83,3.48,.91,.74,oak)
  b.box(x,.97,z-.83,3.62,.09,.86,edge)
  b.barrel(x+2,z-.54)
  // A horn lantern suspended just under the front eave.
  const lampX = x - 1.42
  b.beam([lampX,2.43,z-1.05],[lampX,2.12,z-1.05],.015)
  lantern(b,lampX,1.95,z-1.05,.115,.3,0x35302d)
  // Pegged planks, a woven runner and each trader's actual wares.
  for (let i=-5;i<=5;i++) {
    b.box(x+i*.31,.48,z-1.21,.294,.86,.05,i%2 ? oak : 0x845438)
    for (const y of [.15,.77]) b.box(x+i*.31,y,z-1.25,.038,.038,.025,tar)
  }
  for (const y of [.15,.77]) b.box(x,y,z-1.237,3.44,.091,.032,tar)
  b.box(x,.67,z-1.285,.74,.7,.026,cloth,'cloth')
  for (const dx of [-.31,.31]) b.box(x+dx,.66,z-1.302,.03,.68,.012,edge,'cloth')
  b.box(x,.65,z-1.304,.27,.27,.012,edge,'cloth',Math.PI/4)
  b.box(x,.65,z-1.313,.18,.18,.012,cloth,'cloth',Math.PI/4)
  for (let i=0;i<3;i++) {
    const px = x-1.18+.38*i
    b.part(new T.SphereGeometry(1,18,12).scale(.214,.25,.2).translate(px,1.22,z-.86),0xb59a67,'cloth')
    b.part(new T.CylinderGeometry(.09,.045,.11,18).translate(px,1.47,z-.86),edge,'cloth')
    b.part(new T.TorusGeometry(.063,.013,8,18).rotateX(1.57).translate(px,1.425,z-.86),tar)
  }
  for(let j=0;j<6;j++) {
    const px = x+.28+j*.19
    b.part(stockfish(j).scale(.83,.59,.91).rotateX(Math.PI/2).translate(px,1.055,z-1.16),
      j%2 ? 0xaa8e5f : 0x96754c, 'cloth')
  }
}

function harbour(b:Yard) {
  for(const x of [-16,-9,9,17]){
    b.origin(vik.x+x,regionHeight(vik.x+x,7),7)
    b.rack(0,0)
    b.barrel(2,0)
  }
  // Cargo stands clear of the landing and the passage prompt.
  for (const side of [-1,1]) {
    for (let i=0;i<3;i++) {
      const x = vik.x+side*(3.55+i*.71), z = 9.8+.35*Math.sin(i*2)
      b.origin(x, regionHeight(x,z), z, side*.13)
      b.barrel(0,0,.89+.12*Math.cos(i))
    }
  }
  b.origin(vik.x,vik.y,vik.z)
  b.rack(-5,-6)
  stall(b,5,-5,0xa33928)
  stall(b,-4,4,0x295766)
  for(let j=0;j<3;j++) b.barrel(3+j*.74,2)
}
function works(b:Yard) {
  b.origin(iron.x,iron.y,iron.z)
  b.forge(-6,1)
  b.forge(-9,3)
  stall(b,6,1,0x4d673e)
  b.pile(5,-12)
  b.pile(7.4,-12)
  b.pile(-8,-11)
  for(const z of [-11,-9]){
    // Low trestles, with the timber as high as a man works with a chisel.
    b.beam([-5-.5,0,z],[-5+.13,.58,z],.07)
    b.beam([-5+.5,0,z],[-5-.13,.58,z],.07)
  }
  b.beam([-5,.74,-12],[-5,.74,-7],.21,oak)
  // Rock behind the adit's walls (mine.ts), and the shoulders of the fell.
  const rng=random(183)
  for(const s of [-1,1]){
    b.box(s*3.95,2.1,23.4,3.5,5,9.6,slate,'rock')
    for(let i=0;i<27;i++){
      const r=1+rng()*2.5
      const g=stone(i+s,true)
      g.scale(r,1+rng()*2.2,r*.85).rotateY(.5*rng())
      g.translate(s*(3.4+r+rng()*4),rng()*3.6,20+rng()*9)
      b.part(g,i%3===0?0x656853:0x535359,'rock')
    }
  }
  // Broken blocks piled round the mouth, leaning against each other.
  for(const s of [-1,1]) for(let row=0;row<6;row++) for(let col=0;col<6;col++){
    const y=.3+row*.92-.09*col*col+.35*rng()
    if(y<-.3) continue
    const wide=.62+.5*rng()
    b.part(stone(row*7+col+(s>0?40:0)).scale(wide*1.25,.62+.3*rng(),wide)
      .rotateZ((rng()-.5)*.5).rotateY((rng()-.5)*1.5)
      .translate(s*(2.62+col*1.12+.5*rng()),y,17.5+.5*rng()+.26*row+.2*col),
      [0x5f5a52,0x6b665c,0x57544f,0x666656][Math.floor(rng()*4)]!,'rock')
  }
  for(let j=0;j<9;j++)
    b.part(stone(j+90).scale(.75+.35*rng(),.55+.25*rng(),.8).rotateZ((rng()-.5)*.6).rotateY(rng()*3)
      .translate(-2.4+(j%5)*1.2,3.7+(j>4?.85:0)+.2*rng(),17.9+(j>4?.5:0)+.4*rng()),j%2?0x5f5a52:0x69645b,'rock')
  b.box(0,4.4,23.4,4.6,2,9.6,slate,'rock')
  b.box(0,2,29.4,11,6,1.6,tar,'rock')
  for(const {x,y,z} of lanterns)
    b.part(new T.CylinderGeometry(.075,.085,.3,28).translate(x,y-.01,z),0xffad43,'glow')
  for(let j=0;j<8;j++)
    b.part(stone(j,true).scale(2.1,1.5,2.5)
      .translate(Math.sin(j*3)*1.5,5+Math.sin(j*.5)*.7,20.2+j*1.15),0x5b5751,'rock')
}
function roadside(b:Yard,s:Site) {
  b.origin(s.x,regionHeight(s.x,s.z),s.z)
  switch(s.kind) {
    case 'logs': b.pile(-1,0);b.pile(.7,.32);break
    case 'kiln': b.forge(0,0); b.pile(2,0); break
    case 'rack': b.rack(0,0); break
    case 'camp':
      tent(b,1.57,1.89,-1.3,1.9,0x917647,-1)
      b.beam([0,1.84,-1.6],[0,1.84,2.3],.072)
      b.barrel(1.9,-1)
      for(let j=0;j<13;j++)
        b.part(stone(j).scale(.115,.08,.11).translate(.29*Math.sin(j*2.4),.1,-2.1+.23*Math.cos(j*3)),
          j%3?tar:0xff6b17,j%3?'wood':'glow')
      for(let j=0;j<9;j++)b.part(stone(j).scale(.16,.115,.15).translate(Math.cos(j*.7)*.5,.1,-2.1+Math.sin(j*.7)*.5),slate,'rock')
      break
    case 'sign': return signBoards(b,s.id,regionHeight(s.x,s.z))
    case 'stone':
      // A cairn laid course by course round a standing stone.
      for(let row=0;row<6;row++) {
        const count=9-row, round=.82-.115*row
        for(let j=0;j<count;j++) {
          const n=row*11+j, a=(j+.5*(row%2)+.16*Math.sin(n*2.3))*Math.PI*2/count
          b.part(stone(n+60,true).scale(round*3.3/count,.17+.025*Math.sin(n*1.7),.27+.03*Math.cos(n))
            .rotateZ(.07*Math.sin(n*3.1)).rotateY(a).translate(round*Math.sin(a),.1+row*.265,round*Math.cos(a)),
            [0x7a766d,0x68665f,0x85806f,0x5f5f5c][n%4]!,'rock')
        }
      }
      b.part(new T.CylinderGeometry(.2,.66,1.5,24).translate(0,.72,0),0x2c2b29,'rock')
      b.part(stone(71,4).scale(.27,.95,.15).translate(0,2,0),0x8a867c,'rock')
      break
    case 'cache':
      b.box(0,.44,0,1.47,.86,.81,oak)
      for(const s of [-1,1])b.box(s*.5,.44,0,.13,.93,.86,tar)
      b.box(0,.55,-.43,.18,.22,.1,edge)
      break
    case 'cart':
      for(let j=-3;j<=3;j++) b.box(.207*j,.68,0,.2,.05,2,j%2?oak:0x845438)
      for(const z of [-.7,.7]) b.box(0,.62,z,1.4,.08,.1,tar)
      b.box(0,.6,0,1.7,.1,.1,tar)
      for(const side of [-1,1]) {
        for(const y of [.8,1.02]) b.box(side*.7,y,0,.04,.205,2,y<1?oak:0x845438)
        for(const z of [-.88,0,.88]) b.box(side*.745,.9,z,.05,.56,.07,tar)
        b.beam([side*.6,.6,0],[side*.6,.1,-3],.05)
        cartWheel(b,.86*side,.6,0,.62)
      }
      b.barrel(-1.42,-1)
  }
}

export function outposts() {
  const root=new T.Group(), mat=materials()
  const smoke=fjordSmoke()
  root.add(smoke.mesh)
  const live=new Map<string,T.Group>()
  const building:(()=>void)[]=[]
  const laundry = new Map<T.Group, T.Mesh[]>()
  const life = outpostLife()
  const firelight = new T.PointLight(0xffa055, 0, 6.5, 1.7)
  firelight.visible = false
  root.add(firelight)
  const clock = { value: 0 }
  const hearths = [
    new T.Vector3(iron.x-6, iron.y+.42, iron.z-.56),
    new T.Vector3(iron.x-9, iron.y+.42, iron.z+1.44),
  ]
  for (const s of sites) {
    const y = regionHeight(s.x,s.z)
    if (s.kind === 'kiln') hearths.push(new T.Vector3(s.x,y+.42,s.z-1.56))
    if (s.kind === 'camp') hearths.push(new T.Vector3(s.x,y+.36,s.z-2.1))
  }
  const flames = openFires(hearths, clock)
  root.add(flames)
  root.add(life.root)
  const places=[...sites,vik,iron]
  function load(p:typeof places[number]) {
    const b=new Yard()
    let labels:T.Group|undefined
    let strips: T.Mesh[] = []
    if('kind' in p) labels=roadside(b,p)
    else {
      for (const house of houses) if (Math.abs(house.x-p.x)<40) {
        b.origin(house.x,p.y,house.z,house.yaw)
        for (const [x,y,z,w,h,d] of panes(house)) b.box(x,y,z,w,h,d,0xf6b76a,'pane')
      }
      if(p===vik) harbour(b)
      else works(b)
      strips = yards(b, p === vik, mat.cloth)
    }
    const group=b.finish(mat)
    if(labels)group.add(labels)
    // The carpenter raises one house a frame.
    if(!('kind' in p)) houses.forEach((house,i)=>{
      if(Math.abs(house.x-p.x)<40) building.push(()=>{
        if(live.get(p.name)!==group) return
        const built=outpostHouse(house,p.y,i)
        built.traverse(node=>node.layers.set(1))
        group.add(built)
      })
    })
    if(p===vik||p===iron) building.push(()=>{
      if(live.get(p.name)!==group) return
      const built=p===vik
        ? crafted(5301,j=>jetty(j,{x:vik.x,width:dock.w,south:dock.z-dock.d/2,north:dock.z+dock.d/2,
            top:dock.y+dock.h/2,piles:[0,1,2,3,4,5,6].map(i=>3-i*2.5),spread:1.2,rise:.16},regionHeight),
            {name:'outpost:jetty',reach:22})
        : crafted(5302,adit,{name:'outpost:mine',frame:new T.Matrix4().makeTranslation(iron.x,iron.y,iron.z),reach:24})
      built.traverse(node=>node.layers.set(1))
      group.add(built)
    })
    if (strips.length) {
      group.add(...strips)
      laundry.set(group, strips)
    }
    group.name='hrafnfjord:'+p.name
    group.traverse(node=>node.layers.set(1))
    live.set(p.name,group)
    root.add(group)
  }
  function update(x:number,z:number,dt:number) {
    smoke.update(x,z,dt)
    building.shift()?.()
    clock.value += dt
    const time = clock.value
    flames.visible = hearths.some(c => Math.hypot(c.x-x,c.z-z) < 64)
    // One local light shared between the two distant settlements.
    const harbourLight = lamps.value > .03 && Math.hypot(x-vik.x, z-vik.z) < 44
    const underground = Math.abs(x-iron.x) < 3 && z > iron.z+14
    firelight.visible = harbourLight || Math.hypot(x-604, z-1169) < 44
    if (harbourLight) {
      firelight.position.set(vik.x+3.58, vik.y+1.96, vik.z-6.34)
      firelight.distance = 10
      firelight.intensity = lamps.value * (12 + .5*Math.sin(time*8))
    } else if (underground) {
      const { x: dx, y, z: dz } = lanterns.reduce((a,b)=>Math.abs(b.z-(z-iron.z))<Math.abs(a.z-(z-iron.z))?b:a)
      firelight.position.set(iron.x+dx*.8, iron.y+y-.1, iron.z+dz)
      firelight.distance = 9
      firelight.intensity = 7 + .4*Math.sin(time*9) + .3*Math.sin(time*14)
    } else if (firelight.visible) {
      firelight.position.set(604, 92.8, 1168.8)
      firelight.distance = 6
      firelight.intensity = 6.4 + Math.sin(time*12) + .6*Math.sin(time*17)
    }
    mat.pane.color.setScalar(.057+lamps.value*1.48)
    for(const p of places) {
      const d=Math.hypot(x-p.x,z-p.z), range='kind' in p ? 82 : 144
      const group=live.get(p.name)
      if(!group && d<range)load(p)
      const line = group && laundry.get(group)
      if (line && d < 50) flutter(line)
      if(group && d>range+20){
        root.remove(group)
        group.traverse(node=>{
          if(node instanceof T.Mesh)node.geometry.dispose()
          if(node instanceof T.SkinnedMesh)node.skeleton.dispose()
        })
        laundry.delete(group)
        group.clear()
        live.delete(p.name)
      }
    }
  }
  return {root,update,life}
}
