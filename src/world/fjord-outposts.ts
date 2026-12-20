import { openFires } from './night-lights.ts'
import { awning, stone, stockfish } from './fjord-forms.ts'
import { yards, flutter } from './outpost-yards.ts'
import { lamps } from './daylight.ts'
import { fjordSmoke } from './fjord-smoke.ts'
import { signBoards } from './wayposts.ts'
import * as T from 'three'
import { outpostLife } from '../character/outpost-life.ts'
import { Yard, materials, edge, oak, tar, slate } from './fjord-carpentry.ts'
import { houses, iron, vik, sites, type Site } from './hrafnfjord.ts'
import { regionHeight } from './region.ts'
import { random } from './cove.ts'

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
  b.part(new T.CylinderGeometry(.124,.124,.32,8).translate(lampX,1.96,z-1.05),0xffb34b,'pane')
  for (const y of [1.79,2.13])
    b.part(new T.CylinderGeometry(.137,.16,.064,8).translate(lampX,y,z-1.05),tar)
  for (const side of [-1,1])
    b.beam([lampX+.106*side,1.78,z-1.11],[lampX+.106*side,2.13,z-1.11],.012)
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
  b.origin(vik.x,0,0)
  for(let i=0;i<53;i++) b.box(0,.79,4.3-i*.32,2.62,.18,.31,i%3?oak:0x755232)
  for(const s of [-1,1]) for(let i=0;i<7;i++){
    b.beam([1.26*s,-6,3-i*2.5],[1.26*s,1.06,3-i*2.5],.105)
    b.beam([1.26*s,.97,3-i*2.5],[1.26*s,1.04,3-i*2.5],.117,edge)
  }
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
  // A clinker hull turned up on the shingle for repairs.
  b.origin(1174,1.45,7,.22)
  for(let i=0;i<17;i++){
    const u=(i-8)/8,r=1-u*u
    b.box(0,.58-.29*r,u*3,.22+1.8*r,.17,.38,tar)
    for(const s of [-1,1]) b.box((.08+.86*r)*s,.72-.24*r,u*3,.14,.47,.37,oak)
  }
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
    for(const s of [-1,1])b.beam([-5+s*.6,0,z],[-5,.93,z],.09)
  }
  b.beam([-5,1,-12],[-5,1,-7],.22,oak)
  // A timbered adit through a fractured outcrop. The central walk is clear.
  const rng=random(183)
  for(const s of [-1,1]){
    b.box(s*3.6,2.1,23,4,5,10,slate,'rock')
    for(let row=0;row<5;row++) for(let col=0;col<4;col++){
      const px=2.68+col*1.65+rng()*.5
      b.part(stone(row*4+col,true).scale(.93+rng()*(col ? .88 : .16),.67+rng()*.46,1+rng()*.74)
        .rotateZ(.16*s + .33*Math.sin(row)).rotateY((rng()-.5)*.4)
        .translate(s*px,row*(1.14+.34*Math.sin(col*2.4))+.4*rng(),17.58+rng()*.83),row%2?0x625d51:slate,'rock')
    }
    for(let i=0;i<27;i++){
      const r=1+rng()*2.5
      const g=stone(i+s,true)
      g.scale(r,1+rng()*2.2,r*.85).rotateY(.5*rng())
      g.translate(s*(2+r+rng()*5),rng()*3.6,19+rng()*10)
      b.part(g,i%3===0?0x656853:0x535359,'rock')
    }
    for(let j=0;j<5;j++){
      const z=17.32+j*2.5
      b.box(s*1.45,1.46,z,.27,3.1,.29,oak)
      b.box(0,2.94,z,3.48,.3,.35,oak)
      b.box(s*1.12,2.53,z,.14,1.12,.17,edge,'wood',s*.74)
      b.box(s*1.3,1.85,z-.21,.14,.31,.12,0xffad43,'glow')
    }
    b.box(s*.58,.08,21,.09,.09,15,tar)
  }
  b.box(0,4,23,4,2,10,slate,'rock')
  for (let j=-1;j<=1;j++)
    b.part(stone(j,true).scale(1.3,1.17,1.4).translate(j*1.94,4.35,17.9),slate,'rock')
  b.box(0,2,29,11,6,1.6,tar,'rock')
  for(let j=0;j<21;j++)b.box(0,.03,14+j*.68,1.63,.055,.19,oak)
  for(let i=0;i<24;i++)
    b.part(stone(i).scale(.24,.23,.26).translate(rng()*2.6-1.3,rng()*2.3,28),i%3?0x934b31:0x9d7954,'rock')
  for(let j=0;j<8;j++)
    b.part(stone(j,true).scale(2.1,1.5,2.5)
      .translate(Math.sin(j*3)*1.5,5.3+Math.sin(j*.5),19+j*1.25),slate,'rock')
}
function roadside(b:Yard,s:Site) {
  b.origin(s.x,regionHeight(s.x,s.z),s.z)
  switch(s.kind) {
    case 'logs': b.pile(-1,0);b.pile(.7,.32);break
    case 'kiln': b.forge(0,0); b.pile(2,0); break
    case 'rack': b.rack(0,0); break
    case 'camp':
      for(const side of [-1,1]) b.box(.75*side,.92,.3,2.55,.08,3.2,0x917647,'cloth',-side*.87)
      b.beam([0,1.84,-1.6],[0,1.84,2.3],.072)
      b.barrel(1.9,-1)
      for(let j=0;j<13;j++)
        b.part(stone(j).scale(.115,.08,.11).translate(.29*Math.sin(j*2.4),.1,-2.1+.23*Math.cos(j*3)),
          j%3?tar:0xff6b17,j%3?'wood':'glow')
      for(let j=0;j<9;j++)b.part(stone(j).scale(.16,.115,.15).translate(Math.cos(j*.7)*.5,.1,-2.1+Math.sin(j*.7)*.5),slate,'rock')
      break
    case 'sign': return signBoards(b,s.id,regionHeight(s.x,s.z))
    case 'stone':
      for(let i=0;i<6;i++)b.part(new T.DodecahedronGeometry(1-i*.12,1).scale(1,.38,1).rotateY(i*.8).translate(0,.22+i*.39-i*i*.024,0),slate,'rock')
      b.box(0,2,0,.48,1.4,.32,0x747069,'rock')
      break
    case 'cache':
      b.box(0,.44,0,1.47,.86,.81,oak)
      for(const s of [-1,1])b.box(s*.5,.44,0,.13,.93,.86,tar)
      b.box(0,.55,-.43,.18,.22,.1,edge)
      break
    case 'cart':
      b.box(0,.65,0,1.45,.16,2,oak)
      for(const side of [-1,1]) {
        b.box(side*.68,.99,0,.1,.61,2,oak)
        b.beam([side*.6,.6,0],[side*.6,.1,-3],.068)
        b.part(new T.TorusGeometry(.56,.07,6,18).rotateY(Math.PI/2).translate(.86*side,.6,0),tar)
        for(let i=0;i<4;i++)b.beam([.86*side,.6+.56*Math.cos(i*.785),.56*Math.sin(i*.785)],[.86*side,.6-.56*Math.cos(i*.785),-.56*Math.sin(i*.785)],.035,oak)
      }
      b.barrel(-1.42,-1)
  }
}

export function outposts() {
  const root=new T.Group(), mat=materials()
  const smoke=fjordSmoke()
  root.add(smoke.mesh)
  const live=new Map<string,T.Group>()
  const laundry = new Map<T.Group, T.Mesh[]>()
  const life = outpostLife()
  const firelight = new T.PointLight(0xff802c, 0, 6, 1.7)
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
      houses.forEach((house,i)=>{
        if(Math.abs(house.x-p.x)<40) b.house(house,p.y,i)
      })
      if(p===vik) harbour(b)
      else works(b)
      strips = yards(b, p === vik, mat.cloth)
    }
    const group=b.finish(mat)
    if(labels)group.add(labels)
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
    clock.value += dt
    const time = clock.value
    flames.visible = hearths.some(c => Math.hypot(c.x-x,c.z-z) < 64)
    // One local light shared between the two distant settlements.
    const harbourLight = lamps.value > .03 && Math.hypot(x-vik.x, z-vik.z) < 44
    firelight.visible = harbourLight || Math.hypot(x-604, z-1169) < 44
    if (harbourLight) {
      firelight.position.set(vik.x+3.58, vik.y+1.96, vik.z-6.34)
      firelight.distance = 10
      firelight.intensity = lamps.value * (12 + .5*Math.sin(time*8))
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
        for(const mesh of group.children)
          if(mesh instanceof T.Mesh)mesh.geometry.dispose()
        group.traverse(node=>{if(node instanceof T.SkinnedMesh)node.skeleton.dispose()})
        laundry.delete(group)
        group.clear()
        live.delete(p.name)
      }
    }
  }
  return {root,update,life}
}
