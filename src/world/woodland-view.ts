import * as T from 'three'
import { batch, oval } from './game-models.ts'
import { flock } from './birds.ts'
import { camp } from './hunt-camp.ts'

const oak = 0x6e4729, rope = 0xd0aa71, char = 0x302629

function station(kind: keyof typeof camp) {
  const b = batch()
  if (kind==='snare') {
    b.limb([0,-.25,0],[.125,.74,0],.056,.037,oak)
    b.limb([.094,.62,0],[.48,.39,0],.012,.012,rope)
    b.add(new T.TorusGeometry(.174,.012,6,20),rope,.48,.218,0)
    b.add(new T.BoxGeometry(.23,.12,.023).rotateZ(.17),0xba5734,.12,.66,0)
  } else {
    for (const side of [-1,1]) {
      const x = side*.78
      b.limb([x,-.46,0],[x,1.84,0],.078,.052,oak)
      for (let i=0;i<4;i++) b.add(new T.CylinderGeometry(.072,.072,.021,8),rope,x,1.57+i*.031,0)
    }
    b.limb([-.96,1.64,0],[.96,1.64,0],.055,.05,oak)
    if (kind==='tan') {
      b.limb([-.89,.47,0],[.89,.47,0],.05,.05,oak)
      b.add(oval(.57,.51,.024),0xae7241,0,1.08,0)
      for (const s of [-1,1]) for (const t of [-1,1]) {
        b.add(oval(.24,.13,.022).rotateZ(s*t*.71),0xa5693c,s*.397,1.08+t*.332,0)
        b.limb([s*.46,1.08+t*.41,0],[s*.77,1.08+t*.56,0],.013,.012,rope)
      }
    } else {
      for (let i=-2;i<=2;i++) {
        b.limb([i*.26,1.64,0],[i*.26,1.39,0],.013,.013,rope)
        b.add(oval(.088,.242,.065).rotateZ(.14*i),0x753b26,i*.26,1.207,0)
        b.limb([-.47,.21,i*.12],[.47,.19,i*.12],.07,.065,char)
      }
      for (let i=0;i<12;i++){
        const a=i*Math.PI/6
        b.add(oval(.17,.184,.161),0x696052,.6*Math.sin(a),.094,.45*Math.cos(a))
        b.add(oval(.09,.046,.065),0xe87122,.33*Math.sin(a),.268,.176*Math.cos(a))
      }
    }
  }
  return b.finish()
}

export function woodlandDetails(scene:T.Scene,ground:(x:number,z:number)=>number) {
  const stands = (['smoke','tan','snare'] as const).map(kind=>{
    const {x,z}=camp[kind]
    const mesh=station(kind)
    mesh.position.set(x,ground(x,z),z)
    mesh.rotation.y=.78
    mesh.castShadow=true
    mesh.layers.set(1)
    scene.add(mesh)
    return mesh
  })
  // Black grouse feed at the verge, flush in a staggered pair and settle
  // farther uphill. Flight is decorative and follows the paused woodland clock.
  const covey=flock('grouse',2), body=new T.Object3D()
  scene.add(covey.root)
  const birds=[0,1].map(i=>({i,x:-2.6-i*1.12,z:99+i*.63,launch:Infinity}))
  return (p:{x:number;z:number},outside:boolean,time:number)=>{
    for(const mesh of stands)
      mesh.visible=outside && Math.hypot(p.x-mesh.position.x,p.z-mesh.position.z)<52
    covey.begin()
    for(const b of birds) {
      const distance=Math.hypot(p.x-b.x,p.z-b.z)
      if(distance>30 || time<b.launch-1) b.launch=Infinity
      if(distance<6 && !Number.isFinite(b.launch)) b.launch=time+b.i*.35
      if(!outside || distance>=36) continue
      const t=Math.max(0,Math.min(1,(time-b.launch)/2.8))
      const air=Math.sin(Math.PI*t), open=Math.min(1,air*5)
      const x=b.x-11*t, z=b.z+4*t
      // Up steeply on whirring wings, then a glide with the wings held.
      const whirr=open*(1-T.MathUtils.smoothstep(t,.6,.8))
      const calm=time*.37+b.i*2.3, peck=open?0:T.MathUtils.smoothstep(Math.sin(calm),.2,.75)
      body.position.set(x,ground(x,z)+.13+air*4.1,z)
      body.rotation.set(open?-.5*Math.cos(Math.PI*t):.12*peck,open?Math.atan2(-11,4):b.i*2.1-1+.4*Math.sin(calm*.31),open*.12*Math.sin(time*2.3),'YXZ')
      body.scale.setScalar(1.15)
      body.updateMatrix()
      covey.add(body.matrix,{open,beat:time*8.5+b.i*.4,flap:.95*whirr,look:open?0:.5*Math.sin(calm*1.7)*(1-peck),nod:open?.1:peck*(1.25+.2*Math.sin(time*7))})
    }
    covey.end()
  }
}
