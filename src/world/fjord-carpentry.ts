import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { project, surface } from './grain.ts'
import { exposed } from './weather.ts'
import type { House } from './hrafnfjord.ts'

type Finish = 'wood'|'rock'|'cloth'|'glow'|'pane'
export function materials() {
  const create = (finish:Exclude<Finish,'glow'|'pane'>) => {
    const mat = new T.MeshStandardMaterial({...surface(finish),vertexColors:true})
    exposed(mat,{damp:finish==='rock'?.2:0,wetRoughness:.4})
    return mat
  }
  return {wood:create('wood'),rock:create('rock'),cloth:create('cloth'),
    pane:new T.MeshBasicMaterial({vertexColors:true}),
    glow:new T.MeshBasicMaterial({vertexColors:true})}
}
export const tar=0x39271e, oak=0x92623e, edge=0xd1ab71, slate=0x55565a
// Author in local metres, bake the transform and batch by surface per site.
export class Yard {
  parts:Record<Finish,T.BufferGeometry[]>={wood:[],rock:[],cloth:[],glow:[],pane:[]}
  frame=new T.Matrix4()
  origin(x:number,y:number,z:number,yaw=0) {
    this.frame.makeRotationY(yaw).setPosition(x,y,z)
  }
  part(g:T.BufferGeometry,color:number,finish:Finish='wood') {
    g.applyMatrix4(this.frame)
    const geo=g.index?g.toNonIndexed():g
    const c=new T.Color(color), count=geo.attributes.position!.count
    const data=new Float32Array(count*3)
    for(let i=0;i<count;i++) c.toArray(data,i*3)
    geo.setAttribute('color',new T.BufferAttribute(data,3))
    project(geo,finish==='wood')
    this.parts[finish].push(geo)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,f:Finish='wood',roll=0) {
    this.part(new T.BoxGeometry(w,h,d).rotateZ(roll).translate(x,y,z),c,f)
  }
  beam(a:number[],b:number[],r:number,color=tar) {
    const p=new T.Vector3().fromArray(a), q=new T.Vector3().fromArray(b)
    const dir=q.clone().sub(p),mid=q.add(p).multiplyScalar(.5)
    const g=new T.CylinderGeometry(r*.95,r,dir.length(),8)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
    this.part(g.translate(mid.x,mid.y,mid.z),color)
  }
  barrel(x:number,z:number,h=.9) {
    this.part(new T.CylinderGeometry(.32,.34,h,14).translate(x,h/2,z),oak)
    for(const y of [.13,.8]) this.part(new T.CylinderGeometry(.346,.352,.06,14).translate(x,y*h,z),tar)
    this.part(new T.CylinderGeometry(.28,.28,.015,14).translate(x,h+.01,z),edge)
  }
  pile(x:number,z:number) {
    for(let j=0;j<3;j++) for(let i=0;i<4-j;i++) {
      const X=x+i*.36+j*.18,Y=.18+j*.32
      this.beam([X,Y,z],[X,Y,z+2.8],.18,j===1?tar:oak)
      this.beam([X,Y,z-.02],[X,Y,z+.015],.145,edge)
    }
  }
  rack(x:number,z:number) {
    for(const s of [-1,1]) {
      this.beam([x+s*1.6,0,z-.8],[x+s*1.6,2.6,z],.08)
      this.beam([x+s*1.6,0,z+.8],[x+s*1.6,2.6,z],.08)
      this.beam([x-1.9,1.66,z+s*.3],[x+1.9,1.66,z+s*.3],.065,oak)
      for(let i=0;i<12;i++){
        const px=x-1.4+i*.253, len=.36+.19*Math.sin(i*4)**2
        this.part(new T.SphereGeometry(1,8,5).scale(.081,len,.047)
          .rotateZ(Math.sin(i)*.12).translate(px,1.64-len,z+s*.3),i%3?0xbfa071:0x977859,'cloth')
        this.part(new T.ConeGeometry(.11,.18,4).rotateZ(Math.PI)
          .translate(px,1.71,z+s*.3),0x91765a,'cloth')
      }
    }
    this.beam([x-2,2.45,z],[x+2,2.45,z],.1,edge)
  }
  forge(x:number,z:number) {
    this.part(new T.CylinderGeometry(.72,1.34,2.55,14).translate(x,1.27,z),slate,'rock')
    for(let i=0;i<6;i++){
      const r=1.33-i*.103
      this.part(new T.CylinderGeometry(r,r+.04,.14,14).translate(x,.16+i*.42,z),0x393431,'rock')
    }
    // Fired clay throat ringed by rough voussoirs, with a dark ash lip.
    this.box(x,.43,z-1.26,.96,.86,.25,0x251d1a,'rock')
    this.box(x,.35,z-1.395,.72,.46,.04,0xa5310e,'glow')
    for (let i=0;i<11;i++) {
      const angle = Math.PI*i/10
      const block = new T.DodecahedronGeometry(1).scale(.2,.17,.21).rotateZ(angle)
      this.part(block.translate(x+.53*Math.cos(angle),.42+.54*Math.sin(angle),z-1.38),
        i%2 ? 0x695043 : 0x786556, 'rock')
    }
    for (let i=0;i<22;i++) {
      const coal = new T.IcosahedronGeometry(.077+.045*Math.sin(i)**2)
      this.part(coal.translate(x+.39*Math.sin(i*2.4),.12+.14*Math.cos(i)**2,z-1.49+.06*Math.sin(i)),
        i%3 ? 0x30241e : 0xff9818, i%3 ? 'rock' : 'glow')
    }
    for (let i=-2;i<=2;i++) {
      const h = .25+.17*Math.cos(i)**2
      this.part(new T.ConeGeometry(.09,h,6).rotateZ(.17*i).translate(x+.12*i,.3+h/2,z-1.45),
        i%2 ? 0xff7c17 : 0xffcb51,'glow')
    }
    this.box(x,.065,z-1.7,1.32,.14,.42,0x473935,'rock')
    this.part(new T.CylinderGeometry(.52,.52,.05,16).translate(x,2.57,z),0xff8b28,'glow')
  }
  house({x,z,h,w,d,yaw,style}:House,y:number, n:number) {
    this.origin(x,y,z,yaw)
    const coast=style==='fish', half=w/2, face=-d/2
    const wall=coast?[0x993e2c,0xc08a48,0x823126,0x686c60][n%4]!:0x65412e
    const rise=coast?w*.44:w*.278, slope=Math.atan2(rise,half)
    this.box(0,.13,0,w+.14,.54,d+.12,slate,'rock')
    this.box(0,h/2,0,w,h,d,wall)
    if(coast) {
      for(let j=0;j<w/.36;j++)
        this.box(j*.36-half+.1,h/2,0,.044,h,d+.06,0x723626)
    } else {
      for(let j=0;j<h/.26;j++) for(const s of [-1,1]){
        this.beam([-half-.3,.25+j*.26,s*d/2],[half+.3,.25+j*.26,s*d/2],.144,j%2?oak:wall)
        this.beam([half*s,.36+j*.26,face-.29],[half*s,.36+j*.26,-face+.29],.145,wall)
      }
    }
    for(let j=0;j<12;j++) this.box(0,h+rise*(j+.5)/12,0,w*(1-j/12),rise/12+.012,d,wall)
    for(const s of [-1,1]) {
      for(const side of [-1,1]) this.box(s*half,h/2,side*face,.24,h+.35,.24,tar)
      const len=Math.hypot(half,rise)+.8
      this.box(s*half/2,h+rise/2,0,len,.26,d+1.32,coast?0x403733:0x475037,coast?'wood':'rock',-s*slope)
      for(let j=0;j<7;j++) {
        const t=(j+.38)/7
        this.box(s*half*t,h+rise*(1-t)+.15,0,.084,.085,d+1.34,coast?0x584737:0x55533e)
      }
      for(const end of [-1,1]) this.box(s*half/2,h+rise/2,end*(face-.71),len+.26,.22,.21,coast?edge:tar,'wood',-s*slope)
      this.box(s*.69,1.12,face-.21,.16,2.3,.2,coast?edge:tar)
      this.box(s*half*.67,1.49,face-.2,.77,.93,.12,tar)
      for(const k of [-1,1]) this.box(s*half*.67+k*.135,1.49,face-.27,.21,.65,.04,0xffbb59,'pane')
      this.box(s*half*.67,1.51,face-.31,.76,.076,.06,tar)
      for(let i=-1;i<=1;i++){
        this.box(s*(half+.15),1.58,i*d*.29,.16,.87,.81,tar)
        this.box(s*(half+.24),1.58,i*d*.29,.035,.57,.54,0xf6b76a,'pane')
        this.box(s*(half+.27),1.58,i*d*.29,.045,.7,.065,tar)
      }
    }
    this.box(0,1.03,face-.14,1.24,2.12,.18,tar)
    this.box(0,2.18,face-.24,1.86,.2,.25,coast?edge:oak)
    for(let i=0;i<5;i++)this.box((i-2)*.215,1.04,face-.24,.197,1.94,.052,0x714429)
    for(const t of [.48,1.6])this.box(0,t,face-.28,1.1,.09,.08,tar)
    this.beam([0,h+rise+.16,face-1],[0,h+rise+.16,-face+1],.145,tar)
    this.box(1.5,h+rise-.55,1,.84,2.7,.78,slate,'rock')
    this.box(1.5,h+rise+.81,1,.96,.17,.91,0x39363a,'rock')
    this.barrel(-half+.48,face-.78)
  }
  finish(mat:ReturnType<typeof materials>) {
    const group=new T.Group()
    for(const key of Object.keys(this.parts) as Finish[]) {
      const parts=this.parts[key]
      if(!parts.length) continue
      const mesh=new T.Mesh(mergeGeometries(parts),mat[key])
      mesh.castShadow=mesh.receiveShadow=key!=='glow' && key!=='pane'
      group.add(mesh)
    }
    return group
  }
}
