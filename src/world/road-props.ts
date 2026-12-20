import { stone } from './fjord-forms.ts'
import { openFires } from './night-lights.ts'
import { windTime } from './weather.ts'
import { Group, Vector3, TorusGeometry, IcosahedronGeometry } from 'three'
import { Yard, tar, oak, edge, type materials } from './fjord-carpentry.ts'

type Wood=ReturnType<typeof materials>
export function handcart(mat:Wood,colour:number) {
  const body=new Yard(),wheel=new Yard(),load=new Yard()
  body.box(0,.47,0,1.47,.12,.12,tar)
  for(let j=-2;j<=2;j++) body.box(.21*j,.59,0,.204,.1,1.53,oak)
  for(const sign of [-1,1]){
    body.beam([sign*.5,.55,.73],[sign*.32,.86,-1.96],.043,tar)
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
      load.part(new IcosahedronGeometry(1,1).scale(.28,.33,.36).translate(sign*.21,.93,z),0xb89b69,'cloth')
    }
    load.beam([sign*.43,1,-.63],[0,1.36,-.63],.018,edge)
    load.beam([sign*.43,1,.63],[0,1.36,.63],.018,edge)
  }
  load.part(new IcosahedronGeometry(1,2).scale(.52,.27,.76).translate(0,1.08,0),colour,'cloth')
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
