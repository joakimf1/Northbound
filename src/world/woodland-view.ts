import * as T from 'three'
import { batch, oval } from './game-models.ts'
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

// Black grouse flush from the verge in a staggered pair and settle farther
// uphill. Flight is decorative and follows the paused woodland clock.
function grouse() {
  const b=batch()
  const feathers=0x252932
  b.add(oval(.247,.129,.132),feathers,0,0,0)
  b.add(oval(.083,.099,.074),feathers,.173,.122,0)
  b.add(oval(.056,.022,.035),0xb9aa89,.25,.127,0)
  for (const side of [-1,1]){
    b.add(oval(.039,.017,.023),0xb3371f,.201,.166,.057*side)
    b.add(oval(.144,.04,.047).rotateZ(-.45),char,-.253,.071,.078*side)
    b.limb([0,0,side*.05],[-.043,-.2,side*.05],.016,.012,oak)
  }
  const bird=b.finish()
  const wings=[-1,1].map(side=>{
    const w=batch()
    for(let i=0;i<5;i++){
      w.add(oval(.054,.023,.195-i*.012).rotateY(side*-.36),i===3?0xd0c9ad:feathers,
        .029-i*.047,0,side*.197)
    }
    const wing=w.finish()
    wing.position.set(.063,.059,.09*side)
    bird.add(wing)
    return {side,wing}
  })
  return {bird,wings}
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
  const birds=[0,1].map(i=>{
    const {bird,wings}=grouse()
    bird.traverse(o=>o.layers.set(1))
    scene.add(bird)
    return {bird,wings,x:-2.6-i*1.12,z:99+i*.63,launch:Infinity}
  })
  return (p:{x:number;z:number},outside:boolean,time:number)=>{
    for(const mesh of stands)
      mesh.visible=outside && Math.hypot(p.x-mesh.position.x,p.z-mesh.position.z)<52
    for(const b of birds) {
      const distance=Math.hypot(p.x-b.x,p.z-b.z)
      if(distance>30 || time<b.launch-1) b.launch=Infinity
      if(distance<6 && !Number.isFinite(b.launch)) b.launch=time
      b.bird.visible=outside && distance<36
      if(!b.bird.visible)continue
      const t=Math.max(0,Math.min(1,(time-b.launch)/2.8))
      const air=Math.sin(Math.PI*t)
      const x=b.x-11*t, z=b.z+4*t
      b.bird.position.set(x,ground(x,z)+.2+air*4.1,z)
      b.bird.rotation.set(0,Math.atan2(-4,-11),air*.4,'YXZ')
      const f=Math.min(1,air*5)
      for(const {wing,side} of b.wings){
        wing.rotation.x=side*((1-f)*1.43+f*Math.sin(time*29)*1.14)
        wing.rotation.y=-side*(1-f)*1.03
      }
    }
  }
}
