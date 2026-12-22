import * as T from 'three'
import { flock } from './birds.ts'
import { crafted } from './craft.ts'
import { surface } from './grain.ts'
import { camp, campYaw } from './hunt-camp.ts'
import { hareSnare, rackCoals, smokeRack, tanningFrame } from './hunting-camp.ts'
import { Joinery } from './joinery.ts'
import { villageMaterials } from './village-materials.ts'
import { exposed } from './weather.ts'

const plans = { smoke: smokeRack, tan: tanningFrame, snare: hareSnare }

function station(kind: keyof typeof camp, ground: (x: number, z: number) => number, skins: T.Material) {
  const { x, z } = camp[kind], base = ground(x, z), c = Math.cos(campYaw[kind]), s = Math.sin(campYaw[kind])
  // The slope as the station sees it, turned to face the trail.
  const local = (u: number, w: number) => ground(x + u * c + w * s, z - u * s + w * c) - base
  const mesh = crafted(1370 + kind.length, (j) => plans[kind](j, local), {
    name: 'ravnhavn:camp/' + kind, reach: 16,
    materials: kind === 'tan' ? { ...villageMaterials(), cloth: skins } as ReturnType<typeof villageMaterials> : villageMaterials(),
  })
  mesh.position.set(x, base, z)
  mesh.rotation.y = campYaw[kind]
  return mesh
}

export function woodlandDetails(scene:T.Scene,ground:(x:number,z:number)=>number) {
  const skins = new T.MeshStandardMaterial({ ...surface('hide'), vertexColors: true, side: T.DoubleSide, roughness: 1.1 })
  exposed(skins, { absorption: .5, wetRoughness: .4, poolLight: 0 })
  const stands = (['smoke','tan','snare'] as const).map(kind=>{
    const mesh=station(kind,ground,skins)
    mesh.traverse(part=>part.layers.set(1))
    scene.add(mesh)
    return mesh
  })
  const bed = new Joinery(1381)
  rackCoals(bed)
  const embers = new T.MeshBasicMaterial({ vertexColors: true })
  const coals = new T.Mesh(bed.build().get('plain')!, embers)
  coals.layers.set(1)
  stands[0]!.add(coals)
  // Black grouse feed at the verge, flush in a staggered pair and settle
  // farther uphill. Flight is decorative and follows the paused woodland clock.
  const covey=flock('grouse',2), body=new T.Object3D()
  scene.add(covey.root)
  const birds=[0,1].map(i=>({i,x:-2.6-i*1.12,z:99+i*.63,launch:Infinity}))
  return (p:{x:number;z:number},outside:boolean,time:number)=>{
    for(const mesh of stands)
      mesh.visible=outside && Math.hypot(p.x-mesh.position.x,p.z-mesh.position.z)<52
    const draught=1+.16*Math.sin(time*2.1)+.09*Math.sin(time*5.3+1)
    embers.color.setRGB(2*draught,1.45*draught,1.1*draught)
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
