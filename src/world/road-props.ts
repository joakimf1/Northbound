import { stone } from './fjord-forms.ts'
import { openFires } from './night-lights.ts'
import { windTime } from './weather.ts'
import { Group, Vector3, TorusGeometry, IcosahedronGeometry, PlaneGeometry } from 'three'
import { Yard, tar, oak, edge, type materials } from './fjord-carpentry.ts'

type Wood=ReturnType<typeof materials>
/** Where the horse stands between the shafts, metres ahead of the axle. */
export const hitch=2.35
/** A two-wheeled cart; it goes toward -z. */
export function horseCart(mat:Wood,colour:number) {
  const body=new Yard(),wheel=new Yard(),load=new Yard()
  body.box(0,.47,0,1.47,.12,.12,tar)
  body.box(0,.6,-.82,1,.09,.09,tar)
  for(let j=-2;j<=2;j++) body.box(.21*j,.59,0,.204,.1,1.53,oak)
  for(const sign of [-1,1]){
    // The shafts rise to the rings on the pad and end at the collar.
    body.beam([sign*.46,.56,.73],[sign*.46,.6,-.8],.045,tar)
    body.beam([sign*.46,.6,-.76],[sign*.37,.97,-hitch],.041,tar)
    body.beam([sign*.37,.97,-hitch+.03],[sign*.31,1.03,-hitch-.5],.036,tar)
    body.beam([sign*.31,1.03,-hitch-.44],[sign*.24,1.06,-hitch-.46],.014,edge)
    for(const z of [-.7,.7])body.box(sign*.5,.8,z,.07,.62,.065,tar)
    for(const y of [.73,.93]){
      body.box(sign*.51,y,0,.065,.16,1.5,oak)
      body.box(0,y,sign*.72,.98,.16,.05,edge)
    }
    const x=sign*.64
    wheel.part(new TorusGeometry(.415,.055,6,24).rotateY(Math.PI/2).translate(x,0,0),tar)
    wheel.box(x,0,0,.22,.18,.18,oak)
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5
      wheel.beam([x,0,0],[x,.41*Math.sin(a),.41*Math.cos(a)],.022,edge)
    }
    for(const z of [-.36,.36]){
      load.part(new IcosahedronGeometry(1,1).scale(.25,.2,.33).translate(sign*.23,.94,z*1.05),0xb89b69,'cloth')
    }
  }
  // A tarpaulin pulled tight over chests and bales, and lashed down.
  const top=(x:number,z:number)=>{
    const u=Math.min(1,Math.abs(x)/.5),w=Math.min(1,Math.abs(z)/.66)
    const lump=.055*Math.sin(z*5.1+1)*Math.cos(x*4.3)+.03*Math.sin(z*11+x*7)
    const lashed=.028*Math.max(0,1-Math.abs(Math.abs(z)-.3)/.09)
    return .98+(.3+lump)*(1-u**4)**.6*(1-w**6)**.7-lashed
  }
  const sheet=new PlaneGeometry(1,1.32,20,28).rotateX(-Math.PI/2),at=sheet.attributes.position!
  for(let i=0;i<at.count;i++)at.setY(i,top(at.getX(i),at.getZ(i)))
  sheet.computeVertexNormals()
  load.part(sheet,colour,'cloth')
  for(const z of [-.3,.3])for(let i=0;i<10;i++){
    const a=-.5+i*.1,b=a+.1
    load.beam([a,top(a,z)+.012,z],[b,top(b,z)+.012,z],.013,0xb99a68)
  }
  const root=body.finish(mat),wheels=wheel.finish(mat),goods=load.finish(mat)
  wheels.position.y=.47
  root.add(wheels,goods)
  return {root,wheels,goods}
}
export function hideout(mat:Wood):Group {
  const b=new Yard()
  for(const s of [-1,1]){
    b.box(.73*s,.84,0,2.52,.05,3.4,0x69513b,'cloth',-.91*s)
    for(const z of [-1.51,1.51])b.beam([s*1.68,-.28,z],[-s*.22,2.15,z],.058,tar)
    b.beam([s*.75,1.01,1.41],[s*1.87,-.24,2.22],.023,edge)
  }
  b.beam([0,1.88,-1.94],[0,1.88,1.94],.07,oak)
  b.barrel(1.8,-1.28)
  b.box(.1,.11,0,1.7,.22,2.6,0x514339,'cloth')
  for(let i=0;i<10;i++){
    const a=Math.PI*i/5
    b.part(stone(i).scale(.18,.136,.195).translate(.54*Math.sin(a),.07,3+.54*Math.cos(a)),0x57514f,'rock')
    b.beam([.36*Math.sin(a),.09,3+.36*Math.cos(a)],[0,.42,3],.054,tar)
  }
  const tent=b.finish(mat)
  tent.add(openFires([new Vector3(0,.33,3)],windTime))
  return tent
}
