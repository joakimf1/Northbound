// Original articulated woodland animals. Local +X is forward. Coordinates in
// metres relative to the chest, with one batch per independently moving part.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Quarry } from './hunt.ts'

const dark = 0x231b19, bone = 0xdbc495
const material = new T.MeshStandardMaterial({vertexColors: true, roughness: .93})
const oval = (x: number, y: number, z: number) => new T.SphereGeometry(1,16,12).scale(x,y,z)

function batch() {
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const tone = new T.Color(color)
    const p = g.attributes.position!
    const shades = new Float32Array(p.count*3)
    for (let i=0; i<p.count; i++) {
      const k = .96 + .1*Math.sin(i*17.5) + .25*p.getY(i)
      shades.set([tone.r*k,tone.g*k,tone.b*k],i*3)
    }
    g.setAttribute('color', new T.BufferAttribute(shades,3))
    parts.push(g.translate(x,y,z))
  }
  type Point = [number,number,number]
  function limb(a: Point,b: Point,r: number,end: number,color: number) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b)
    const axis = to.clone().sub(from)
    const segment = new T.CylinderGeometry(end,r,axis.length(),9)
    segment.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
    const mid = from.lerp(to,.5)
    add(segment,color,mid.x,mid.y,mid.z)
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts),material)
    for(const g of parts)g.dispose()
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  return {add,limb,finish}
}

function animalModel(stag: boolean) {
  const coat = stag ? 0x995632 : 0x50372c
  const mane = stag ? 0x67422f : 0x392a25
  const flank = stag ? 0xb87245 : 0x664535
  const body = batch()
  body.add(oval(.62,.29,.222),coat,0,0,0)
  body.add(oval(.335,.33,.244),flank,-.375,.015,0)
  body.add(oval(.35,.34,.25),mane,.31,.027,0)
  body.add(oval(.405,.17,.17),stag?0xd49d68:0x473129,-.08,-.126,0)
  if(stag){
    body.add(oval(.094,.16,.146),0xe6c595,-.625,.084,0)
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
  head.add(oval(.135,.036,.077).rotateZ(-.36),stag?0xe3b98c:mane,.448,h-.151,0)
  for(const side of [-1,1]){
    head.add(oval(.03,.026,.016),dark,.373,h+.028,.131*side)
    head.add(oval(.008,.008,.004),0xffefa4,.383,h+.037,.147*side)
    head.add(oval(.014,.01,.012),0x110e0d,.622,h-.105,.046*side)
    head.add(oval(.05,.135,.06).rotateZ(.55).rotateX(side*.5),coat,.143,h+.143,side*.135)
    head.add(oval(.033,.093,.044).rotateZ(.55).rotateX(side*.5),0x4c2b22,.169,h+.158,side*.148)
    if(stag){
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
  return {trunk,neck,legs}
}

export function huntView(scene: T.Scene, herd: Quarry[], ground: (x:number,z:number)=>number) {
  const ink = new T.MeshBasicMaterial({color:0x20190e,transparent:true,opacity:.68,depthWrite:false})
  const hoof = oval(.072,.009,.024)
  const stamp = new T.Object3D()
  const models = herd.map(q=>{
    const stag = q.site.kind==='stag'
    const model = animalModel(stag)
    const prints = new T.InstancedMesh(hoof,ink,60)
    prints.layers.set(1)
    let n=0
    for(let x=-1;x>=q.site.low;x-=.6){
      const z=q.z+(n%4===0?.1:-.1)
      for(const side of [-1,1]){
        stamp.position.set(x,ground(x,z+side*.03)+.009,z+side*.03)
        stamp.rotation.z=Math.atan2(ground(x+.1,z)-ground(x-.1,z),.2)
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
    for(const {q,trunk,legs,neck,prints,stag} of models) {
      const distance=Math.hypot(at.x-q.x,at.z-q.z)
      trunk.visible=outside && q.state!=='taken' && distance<65
      prints.visible=trunk.visible && distance<32
      if(!trunk.visible)continue
      const stride = q.speed>2?.55:q.speed>0?.27:0
      const rise = stride*.108*Math.sin(q.phase)**2
      const slope = Math.atan2(ground(q.x+.4,q.z)-ground(q.x-.4,q.z),.8)
      const fallen = T.MathUtils.smoothstep(q.fall,0,1)
      trunk.position.set(q.x,q.y+T.MathUtils.lerp(q.site.chest+rise,.245,fallen),q.z)
      trunk.rotation.set(Math.PI*.5*fallen,q.direction>0?0:Math.PI,slope*q.direction,'YZX')
      const graze = q.alert || stride ? 0 : (.5+.5*Math.sin(q.time*1.15))
      neck.rotation.z = (stag?-1.36:-.52)*graze + .04*Math.sin(q.time*2.3) - .17*fallen
      neck.rotation.y = q.alert ? .26*Math.sin(q.time*1.46) : .08*Math.cos(q.time)
      for(const {joint,side,end} of legs){
        joint.rotation.z=stride*Math.sin(q.phase)*side*end+.42*end*fallen
        joint.position.y=stride*.19*Math.max(0,Math.cos(q.phase)*side*end)
      }
    }
  }
}
