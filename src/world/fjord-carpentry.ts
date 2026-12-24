import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { project, projectRound, projectSides, projectTimber, surface } from './grain.ts'
import { stone, stockfish } from './fjord-forms.ts'
import { exposed } from './weather.ts'
import { skin, worn } from './workpieces.ts'

type Finish = 'turf'|'wood'|'rock'|'cloth'|'glow'|'pane'
export function materials() {
  const create = (finish:Exclude<Finish,'glow'|'pane'>) => {
    const mat = new T.MeshStandardMaterial({...surface(finish==='turf'?'earth':finish),vertexColors:true})
    if (finish === 'cloth') mat.side = T.DoubleSide
    exposed(mat,{patina:finish==='wood'||finish==='turf',damp:finish==='rock'?.2:0,wetRoughness:.4})
    return mat
  }
  return {turf:create('turf'),wood:create('wood'),rock:create('rock'),cloth:create('cloth'),
    pane:new T.MeshBasicMaterial({vertexColors:true}),
    glow:new T.MeshBasicMaterial({vertexColors:true})}
}
export const tar=0x39271e, oak=0x92623e, edge=0xd1ab71, slate=0x55565a
// Author in local metres, bake the transform and batch by surface per site.
export class Yard {
  parts:Record<Finish,T.BufferGeometry[]>={turf:[],wood:[],rock:[],cloth:[],glow:[],pane:[]}
  frame=new T.Matrix4()
  origin(x:number,y:number,z:number,yaw=0) {
    this.frame.makeRotationY(yaw).setPosition(x,y,z)
  }
  /** `laid`: the grain already follows the piece (grain.ts); else it runs level. */
  part(g:T.BufferGeometry,color:number,finish:Finish='wood',laid=false) {
    g.applyMatrix4(this.frame)
    const geo=g.index?g.toNonIndexed():g
    const c=new T.Color(color), count=geo.attributes.position!.count
    const data=new Float32Array(count*3)
    const tint=geo.attributes.color
    for(let i=0;i<count;i++) {
      c.toArray(data,i*3)
      if(tint) {
        data[i*3]=c.r*tint.getX(i)
        data[i*3+1]=c.g*tint.getY(i)
        data[i*3+2]=c.b*tint.getZ(i)
      }
    }
    geo.setAttribute('color',new T.BufferAttribute(data,3))
    if(finish==='rock') projectSides(geo)
    else if(!laid) project(geo,finish==='wood')
    this.parts[finish].push(geo)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,f:Finish='wood',roll=0) {
    // Timber and stone have worn edges; thin slats and great blocks need none.
    const thin=Math.min(w,h,d)<.035, great=Math.min(w,h,d)>1.4
    const g=f==='glow'||f==='pane'||f==='cloth'||thin||great ? new T.BoxGeometry(w,h,d) : worn(w,h,d,f==='rock'?.02:.012)
    const piece=f==='wood' ? projectTimber(g,x*1.37+y*2.13+z*3.31) : g
    this.part(piece.rotateZ(roll).translate(x,y,z),c,f,f==='wood')
  }
  beam(a:number[],b:number[],r:number,color=tar) {
    const p=new T.Vector3().fromArray(a), q=new T.Vector3().fromArray(b)
    const dir=q.clone().sub(p),mid=q.add(p).multiplyScalar(.5)
    const g=projectRound(new T.CylinderGeometry(r*.95,r,dir.length(),r>.1?28:r>.03?16:8),r,mid.x*1.37+mid.y*2.13+mid.z*3.31)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
    this.part(g.translate(mid.x,mid.y,mid.z),color,'wood',true)
  }
  /** Coopered oak, with darker seams; `profile` is [radius, height] from the ground up. */
  staves(x:number,z:number,profile:readonly (readonly [number,number])[]) {
    const body=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48)
    const shades=[]
    for(let i=0;i<body.attributes.position!.count;i++){
      const column=Math.floor(i/profile.length)
      const tint=column%3===0?.43:1+.16*Math.sin(Math.floor(column/3)*4.3+x)
      shades.push(tint,tint,tint)
    }
    body.setAttribute('color',new T.Float32BufferAttribute(shades,3))
    this.part(projectRound(body,.31,x*1.37+z).translate(x,0,z),oak,'wood',true)
  }
  /** A recessed head goes inside the chime. */
  barrel(x:number,z:number,h=.9) {
    const radius=(t:number)=>.282+.062*Math.sin(Math.PI*t)
    const profile=[0,.15,.32,.5,.68,.85,1].map(t=>[radius(t),t*h] as const)
    this.staves(x,z,[...profile,[.257,h],[.257,h-.024]])
    for(const t of [.085,.28,.72,.915]){
      const band=new T.CylinderGeometry(radius(t+.024)+.009,radius(t-.024)+.009,.048*h,32)
      this.part(band.translate(x,t*h,z),0x443931,'rock')
    }
    // Five boards make the head. Their tones tell them apart: seams as thin as
    // a line would crumble into dots from a few steps away.
    for(let i=0;i<5;i++) {
      const rows=Array.from({length:6},(_,k)=>{
        const across=-.26+(i+k/5)*.104, half=Math.sqrt(Math.max(0,.26**2-across**2))
        return [[across,0,-half],[across,0,half]] as [number,number,number][]
      })
      this.part(projectTimber(skin(rows),x+z+i*.37,2).translate(x,h-.023,z),[0xa87b4f,0xbd8f60,0xb08455,0xc39565,0xaa7e51][i]!,'wood',true)
    }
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
        // Tied by the tail: the cord goes over the pole, the fish hangs clear.
        this.part(stockfish(i+s).translate(0,-1,0).scale(1,len*2,1).rotateY(.42*Math.sin(i*3+s))
          .rotateZ(Math.sin(i)*.1).translate(px,1.6,z+s*.3),i%3?0xc8a571:0xb79972,'cloth')
        this.part(new T.TorusGeometry(.071,.007,8,24).rotateY(Math.PI/2).translate(px,1.66,z+s*.3),0x8a6f4c,'cloth')
      }
    }
    this.beam([x-2,2.45,z],[x+2,2.45,z],.1,edge)
  }
  forge(x:number,z:number) {
    // Stagger the joints around a soot-darkened clay core.
    this.part(new T.CylinderGeometry(.62,1.22,2.55,32).translate(x,1.27,z),0x403733,'rock')
    for (let row=0;row<9;row++){
      const radius=1.18-.067*row
      const count=16-Math.floor(row*.69)
      for (let j=0;j<count;j++){
        const a=(j+.5*(row%2))*Math.PI*2/count
        const seed=row*17+j+x
        const block=stone(seed,true).scale(radius*3.2/count,.153+.012*Math.sin(seed),.16)
        block.rotateY(a).translate(x+radius*Math.sin(a),.119+row*.288,z+radius*Math.cos(a))
        this.part(block,row===8?0x443935:[0x6b594a,0x594f49,0x726055][(j+row)%3]!,'rock')
      }
    }
    // Fired clay throat ringed by rough voussoirs, with a dark ash lip.
    this.box(x,.43,z-1.26,.96,.86,.25,0x251d1a,'rock')
    this.box(x,.35,z-1.395,.72,.46,.04,0x5a1b0b,'glow')
    for (let i=0;i<11;i++) {
      const angle = Math.PI*i/10
      const block = stone(i+30,true).scale(.2,.105,.21).rotateZ(angle)
      this.part(block.translate(x+.53*Math.cos(angle),.42+.54*Math.sin(angle),z-1.38),
        i%2 ? 0x695043 : 0x786556, 'rock')
    }
    for (let i=0;i<22;i++) {
      const coal = stone(i).scale(.087,.069+.045*Math.sin(i)**2,.09)
      this.part(coal.translate(x+.39*Math.sin(i*2.4),.12+.14*Math.cos(i)**2,z-1.49+.06*Math.sin(i)),
        i%3 ? 0x30241e : 0xe0561a, i%3 ? 'rock' : 'glow')
    }
    this.box(x,.065,z-1.7,1.32,.14,.42,0x473935,'rock')
    this.part(new T.CylinderGeometry(.52,.52,.05,32).translate(x,2.57,z),0xff8b28,'glow')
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
