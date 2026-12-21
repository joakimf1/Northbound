// Original articulated woodland animals. Local +X is forward. Coordinates in
// metres relative to the chest, with one batch per independently moving part.
import {trailMarks} from './traces.ts'
import * as T from 'three'
import { batch, oval, woodlandModel } from './game-models.ts'
import { woodlandDetails } from './woodland-view.ts'
import { elkScale, type Quarry } from './hunt.ts'

const dark = 0x231b19, bone = 0xdbc495
// The elk is the red deer's body, darker, scaled by `elkScale`, with broad
// palmate antlers and a bell under the throat. A temporary procedural model,
// like the rest of the woodland animals, until a real asset replaces it.
function animalModel(kind: 'stag' | 'boar' | 'elk') {
  const elk = kind === 'elk'
  const stag = kind !== 'boar'
  const coat = elk ? 0x4b3527 : stag ? 0x995632 : 0x50372c
  const mane = elk ? 0x2e221b : stag ? 0x67422f : 0x392a25
  const flank = elk ? 0x5f4535 : stag ? 0xb87245 : 0x664535
  const body = batch()
  body.add(oval(.62,.29,.222),coat,0,0,0)
  body.add(oval(.335,.33,.244),flank,-.375,.015,0)
  body.add(oval(.35,elk?.38:.34,.25),mane,.31,elk?.05:.027,0)
  body.add(oval(.405,.17,.17),elk?0x3a2a20:stag?0xd49d68:0x473129,-.08,-.126,0)
  if(stag){
    body.add(oval(.094,.16,.146),elk?0x8a7458:0xe6c595,-.625,.084,0)
    body.add(oval(.055,.125,.054).rotateZ(-.3),coat,-.691,.116,0)
  } else {
    // Bristled ridge and a short curved tail.
    for(let i=0;i<24;i++){
      const x=i*.035-.42
      body.add(new T.ConeGeometry(.06,.145,6).rotateZ(.48),mane,x,.327+.088*x-.32*x*x,0)
    }
    body.limb([-.62,.14,0],[-.765,.032,0],.026,.017,mane)
    body.limb([-.765,.032,0],[-.734,-.14,0],.017,.03,dark)
  }
  const trunk = body.finish()
  const head = batch()
  const h = stag ? .52 : .04
  head.add(oval(.189,stag?.396:.238,.175).rotateZ(stag?-.43:-1.18),mane,.126,h*.47,0)
  head.add(oval(.216,.167,.146),coat,.29,h,0)
  head.limb([.344,h-.01,0],[.594,h-.126,0],.128,stag?.07:.086,flank)
  head.add(oval(.049,stag?.052:.091,stag?.074:.094),dark,.59,h-.119,0)
  head.add(oval(.135,.036,.077).rotateZ(-.36),elk?0x3a2b22:stag?0xe3b98c:mane,.448,h-.151,0)
  // The bell: a beard of skin under the elk's throat.
  if(elk) head.add(oval(.045,.13,.035).rotateZ(.2),mane,.33,h-.25,0)
  for(const side of [-1,1]){
    head.add(oval(.03,.026,.016),dark,.373,h+.028,.131*side)
    head.add(oval(.008,.008,.004),0xffefa4,.383,h+.037,.147*side)
    head.add(oval(.014,.01,.012),0x110e0d,.622,h-.105,.046*side)
    head.add(oval(.05,.135,.06).rotateZ(.55).rotateX(side*.5),coat,.143,h+.143,side*.135)
    head.add(oval(.033,.093,.044).rotateZ(.55).rotateX(side*.5),0x4c2b22,.169,h+.158,side*.148)
    if(elk){
      // A short beam, then a broad palm with tines along its outer edge.
      const z = .3*side
      head.limb([.25,h+.12,.07*side],[.2,h+.19,z],.04,.032,0x6f5638)
      head.add(oval(.21,.03,.13).rotateX(side*.42).rotateZ(.12),0x9c8560,.1,h+.25,.44*side)
      for(let i=0;i<5;i++){
        const x=.27-i*.085
        head.limb([x,h+.26,.52*side],[x-.03,h+.4,.6*side],.018,.003,bone)
      }
    } else if(stag){
      const z = .22*side
      head.limb([.26,h+.12,.075*side],[.226,h+.35,z],.035,.027,0x856544)
      head.limb([.226,h+.35,z],[.008,h+.571,z*1.34],.028,.018,0xb29569)
      head.limb([.008,h+.571,z*1.34],[-.021,h+.755,z*1.58],.019,.002,bone)
      head.limb([.248,h+.245,z*.69],[.425,h+.442,z],.021,.002,bone)
      head.limb([.129,h+.447,z*1.15],[.237,h+.694,z*1.29],.021,.002,bone)
      head.limb([.008,h+.563,z*1.34],[-.135,h+.68,z*1.45],.016,.002,bone)
    } else {
      head.limb([.463,-.102,.084*side],[.505,-.024,.137*side],.026,.016,bone)
      head.limb([.505,-.024,.137*side],[.486,.047,.147*side],.017,.003,bone)
    }
  }
  const neck = head.finish()
  neck.position.x=.39
  trunk.add(neck)
  const height = stag ? .96 : .57
  const legs = [-1,1].flatMap(end=>[-1,1].map(side=>{
    const leg = batch()
    const knee = height*.54, bend = end*.059
    leg.add(oval(.13,height*.245,.095).rotateZ(end*.17),coat,0,-height*.19,0)
    leg.limb([0,-.13,0],[bend,-knee,0],.094,.044,coat)
    leg.limb([bend,-knee,0],[-.024,-height+.073,0],.046,.028,mane)
    leg.add(oval(.052,.056,.05),mane,bend,-knee,0)
    leg.add(oval(.075,.049,.046),dark,.003,-height+.042,0)
    const joint=leg.finish()
    joint.position.set(.392*end,0,side*.154)
    trunk.add(joint)
    return {joint,side,end}
  }))
  return {trunk,neck,legs,tail:undefined}
}

export function huntView(scene: T.Scene, herd: Quarry[], ground: (x:number,z:number)=>number) {
  const details = woodlandDetails(scene,ground)
  const ink = new T.MeshBasicMaterial({color:0x20190e,transparent:true,opacity:.68,depthWrite:false})
  const hoof = oval(.072,.009,.024)
  const stamp = new T.Object3D()
  const bark = new T.MeshStandardMaterial({color:0x503420,roughness:.9})
  const twig = new T.CylinderGeometry(.007,.014,.23,9)
  const models = herd.map(q=>{
    const elk = q.site.kind==='elk'
    const stag = q.site.kind==='stag' || elk
    const hoofed = stag || q.site.kind==='boar'
    const model = hoofed ? animalModel(elk ? 'elk' : stag ? 'stag' : 'boar') : woodlandModel(q.site.kind)
    if (elk) model.trunk.scale.setScalar(elkScale)
    const prints = new T.InstancedMesh(hoof,ink,60)
    prints.layers.set(1)
    let n=0
    const twigs=new T.InstancedMesh(twig,bark,12)
    twigs.count=0
    twigs.layers.set(1)
    prints.add(twigs)
    for(const [i,{x,z}] of trailMarks(q.site).entries()){
      if(i%5===1) for(const side of [-1,1]){
        stamp.position.set(x+side*.13,ground(x+side*.13,z+.08)+.021,z+.08)
        stamp.rotation.set(0,.22*side,Math.PI/2+Math.atan2(ground(x+.12,z)-ground(x-.12,z),.24),'YXZ')
        stamp.scale.setScalar(1)
        stamp.updateMatrix()
        twigs.setMatrixAt(twigs.count++,stamp.matrix)
      }
      stamp.rotation.set(0,0,0)
      for(const side of [-1,1]){
        stamp.position.set(x,ground(x,z+side*.03)+.009,z+side*.03)
        stamp.rotation.z=Math.atan2(ground(x+.1,z)-ground(x-.1,z),.2)
        stamp.scale.set(elk?1.4:hoofed?1:.77,1,elk?1.4:hoofed?1:1.5)
        stamp.updateMatrix()
        prints.setMatrixAt(n++,stamp.matrix)
      }
    }
    prints.count=n
    model.trunk.name=q.site.id
    model.trunk.traverse(o=>o.layers.set(1))
    scene.add(model.trunk,prints)
    return {...model,prints,q,stag}
  })
  return (at:{x:number;z:number},outside:boolean)=>{
    details(at,outside,herd[0]!.time)
    for(const {q,trunk,legs,neck,prints,stag,tail} of models) {
      const distance=Math.hypot(at.x-q.x,at.z-q.z)
      trunk.visible=outside && q.state!=='taken' && !q.away && distance<65
      prints.visible=trunk.visible && distance<32
      if(!trunk.visible)continue
      const hare = q.site.kind==='hare'
      const lunge = q.windup ? Math.sin(q.windup/(q.site.kind==='bear'?.84:.6)*Math.PI) : 0
      const recoil=Math.sin(Math.PI*q.recoil/.32)*(1-q.fall)
      const stride = q.speed>2?.55:q.speed>0?.27:0
      const rise = stride*(hare?.23:.108)*Math.sin(q.phase)**2
      const dx=.4*Math.cos(q.yaw), dz=.4*Math.sin(q.yaw)
      const slope = Math.atan2(ground(q.x+dx,q.z+dz)-ground(q.x-dx,q.z-dz),.8)
      const fallen = T.MathUtils.smoothstep(q.fall,0,1)
      const buckle = q.site.danger ? Math.sin(Math.PI * T.MathUtils.smoothstep(q.fall,0,.64)) : 0
      const roll = q.site.danger ? T.MathUtils.smoothstep(q.fall,.21,.9) : fallen
      trunk.position.set(q.x,q.y+T.MathUtils.lerp(q.site.chest*(hare?.86:1)+rise+lunge*.08,Math.min(.33,q.site.chest*.38),fallen)-.12*buckle,q.z)
      trunk.rotation.set(Math.PI*.5*roll,-q.yaw,slope+lunge*.36+recoil*.21-.2*buckle,'YZX')
      const graze = q.alert || stride ? 0 : (.5+.5*Math.sin(q.time*1.15))
      neck.rotation.z = (stag?-1.36:-.52)*graze + (.04*Math.sin(q.time*2.3) - .25*lunge + .35*recoil)*(1-fallen) - .17*fallen
      neck.rotation.y = .33*recoil + (q.alert ? .26*Math.sin(q.time*1.46) : .08*Math.cos(q.time))*(1-fallen)
      if (tail) tail.rotation.y = Math.sin(q.time*3.5)*(.12+stride*.35)*(1-fallen)
      for(const {joint,side,end} of legs){
        joint.rotation.z=stride*Math.sin(q.phase)*(hare?1:side)*end+.42*end*fallen+.58*end*buckle + (end===1?lunge*.72:0)
        joint.position.y=stride*.19*q.site.chest*Math.max(0,Math.cos(q.phase)*(hare?1:side)*end)
      }
    }
  }
}
