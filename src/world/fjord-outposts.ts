import { lamps } from './daylight.ts'
import { fjordSmoke } from './fjord-smoke.ts'
import { signBoards } from './wayposts.ts'
import * as T from 'three'
import { regionalWorker } from '../character/residents.ts'
import { Yard, materials, edge, oak, tar, slate } from './fjord-carpentry.ts'
import { houses, iron, vik, sites, type Site } from './hrafnfjord.ts'
import { regionHeight } from './region.ts'
import { random } from './cove.ts'

function stall(b:Yard,x:number,z:number,cloth:number) {
  for(const side of [-1,1]) for(const end of [-1,1])
    b.beam([x+side*1.65,0,z+end],[x+side*1.65,2.5,z+end],.07)
  for(let i=0;i<9;i++){
    const color=i%2?0xe0c491:cloth
    b.box(x+(i-4)*.42,2.42,z,.424,.05,2.6,color,'cloth')
    b.box(x+(i-4)*.42,2.28,z-1.3,.424,.29,.052,color,'cloth')
  }
  b.box(x,.48,z-.83,3.48,.91,.74,oak)
  b.box(x,.97,z-.83,3.62,.09,.86,edge)
  b.barrel(x+2,z-.54)
  for(const s of [-1,1])for(let j=0;j<4;j++)
    b.box(x+s*(.55+j*.16),1.13,z-.83,.141,.19,.46,cloth,'cloth')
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
    b.box(s*3.6,2.1,23,4,5,11,slate,'rock')
    for(let i=0;i<27;i++){
      const r=1+rng()*2.5
      const g=new T.DodecahedronGeometry(1,1)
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
  b.box(0,4,23,4,2,11,slate,'rock')
  b.box(0,2,29,11,6,1.6,tar,'rock')
  for(let j=0;j<21;j++)b.box(0,.03,14+j*.68,1.63,.055,.19,oak)
  for(let i=0;i<24;i++)
    b.part(new T.DodecahedronGeometry(.18+rng()*.19).translate(rng()*2.6-1.3,rng()*2.3,28),i%3?0x934b31:0x9d7954,'rock')
  for(let j=0;j<8;j++)
    b.part(new T.IcosahedronGeometry(1,1).scale(2.1,1.5,2.5)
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
      b.box(0,.16,-2.1,.6,.19,.55,0xff7622,'glow')
      for(let j=0;j<9;j++)b.part(new T.DodecahedronGeometry(.15).translate(Math.cos(j*.7)*.5,.1,-2.1+Math.sin(j*.7)*.5),slate,'rock')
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

const workers = [
  ['fisherman','Idle',1154,15.1],['merchant','Talk',1165,15.1],['shipwright','Idle',1172,9],
  ['smith','Idle_Alt',605.7,1170],['merchant','Talk',616,1171.1],['peasant','Idle_02',614,1159],
] as const

export function outposts() {
  const root=new T.Group(), mat=materials()
  const smoke=fjordSmoke()
  root.add(smoke.mesh)
  const live=new Map<string,T.Group>()
  const actors=new Map<T.Group,T.AnimationMixer[]>()
  const places=[...sites,vik,iron]
  function load(p:typeof places[number]) {
    const b=new Yard()
    let labels:T.Group|undefined
    if('kind' in p) labels=roadside(b,p)
    else {
      houses.forEach((house,i)=>{
        if(Math.abs(house.x-p.x)<40) b.house(house,p.y,i)
      })
      if(p===vik) harbour(b)
      else works(b)
    }
    const group=b.finish(mat)
    if(labels)group.add(labels)
    group.name='hrafnfjord:'+p.name
    group.traverse(node=>node.layers.set(1))
    const mixers:T.AnimationMixer[]=[]
    if(!('kind' in p)){
      actors.set(group,mixers)
      for(const [file,clip,x,z] of workers) {
        if(Math.abs(p.x-x)>35) continue
        void regionalWorker(file).then(({root:model,clips})=>{
          if(!actors.has(group))return
          model.position.set(x,regionHeight(x,z),z)
          model.rotation.y=Math.PI
          model.traverse(o=>{o.layers.set(1);o.castShadow=true})
          group.add(model)
          const mixer=new T.AnimationMixer(model)
          const action=clips.find(c=>c.name===clip)??clips[0]
          if(action)mixer.clipAction(action).play()
          mixers.push(mixer)
        }).catch(e=>console.warn('Worker model unavailable',file,e))
      }
    }
    live.set(p.name,group)
    root.add(group)
  }
  function update(x:number,z:number,dt:number) {
    smoke.update(x,z,dt)
    mat.pane.color.setScalar(.057+lamps.value*1.48)
    for(const p of places) {
      const d=Math.hypot(x-p.x,z-p.z), range='kind' in p ? 82 : 144
      const group=live.get(p.name)
      if(!group && d<range)load(p)
      if(group && d>range+20){
        root.remove(group)
        for(const mesh of group.children)
          if(mesh instanceof T.Mesh)mesh.geometry.dispose()
        group.traverse(node=>{if(node instanceof T.SkinnedMesh)node.skeleton.dispose()})
        group.clear()
        actors.delete(group)
        live.delete(p.name)
      } else if(group && d<58) for(const mixer of actors.get(group)??[])mixer.update(dt)
    }
  }
  return {root,update}
}
