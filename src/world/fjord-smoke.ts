import * as T from 'three'
import { houses,iron,sites,vik } from './hrafnfjord.ts'
import { houseRise } from './outpost-houses.ts'
import { regionHeight } from './region.ts'
import { camp,lines,along } from '../economy/caravans.ts'
import { windTime, windStrength } from './weather.ts'
import { day } from './daylight.ts'
import { camp as huntingCamp } from './hunt-camp.ts'

export function fires(){
  const hearths=houses.map(h=>{
    const coast=h.style==='fish'
    const x=h.x+1.5*Math.cos(h.yaw)+Math.sin(h.yaw)
    const z=h.z+Math.cos(h.yaw)-1.5*Math.sin(h.yaw)
    return {x,z,y:(coast?vik:iron).y+h.h+houseRise(h)+.9}
  })
  for(const p of sites){
    if(p.kind==='kiln'||p.kind==='camp')
      hearths.push({x:p.x,z:p.z-(p.kind==='camp'?2.1:0),
        y:regionHeight(p.x,p.z)+(p.kind==='camp'?.32:2.59)})
  }
  for(const l of lines){
    const p=camp(l),centre=along(l,l.attack)
    const a=Math.atan2(centre.x-p.x,centre.z-p.z)
    hearths.push({x:p.x+3*Math.sin(a),y:regionHeight(p.x,p.z)+.52,z:p.z+3*Math.cos(a)})
  }
  return [...hearths,{x:604,y:94.6,z:1171},{x:601,y:94.6,z:1173}]
}

// Local billboard puffs in one draw. Only rebuild the instance list when
// the traveller moves. The wind clock is shared with vegetation.
export function fjordSmoke(){
  // The hunting camp's rack stands over a low, damp fire: thin smoke.
  const rack=huntingCamp.smoke
  const sources=[...fires().map(p=>({...p,size:1})),{...rack,y:regionHeight(rack.x,rack.z)+.35,size:.34}]
  const geometry=new T.PlaneGeometry()
  const time={value:0}
  const mat=new T.ShaderMaterial({
    uniforms:{breeze:windStrength,wind:windTime,clock:time,daylight:day},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float wind,clock,breeze;
      varying float opacity;
      varying vec2 v;
      void main(){
        float seed=instanceMatrix[3].x*.23+instanceMatrix[3].z*.09;
        float age=fract(clock*.18+float(gl_InstanceID)*.1+seed);
        vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        float eddy = sin(wind+seed-5.*age);
        float downwind = age*age*(1.15+1.14*breeze);
        vec3 drift=(.4+.6*length(instanceMatrix[0].xyz))*vec3(.89*downwind+.37*age*eddy,age*(4.65-.44*breeze),
                        .46*downwind+.45*age*cos(seed+wind-6.*age));
        p.xyz+=mat3(viewMatrix)*drift;
        float size=length(instanceMatrix[0].xyz);
        p.xy+=position.xy*(.55+age*2.7)*(.3+.7*size);
        opacity=.22*(.45+.55*size)*smoothstep(0.,.12,age)*(1.-age)*(1.-smoothstep(53.,86.,-p.z));
        v=uv*2.-1.;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float opacity;
      varying vec2 v;
      uniform float daylight;
      void main(){
        vec2 q=v+.085*sin(v.yx*7.)+.032*cos(v*16.+v.yx*12.);
        float a=opacity*(1.-smoothstep(.02,1.,dot(q,q)));
        gl_FragColor=vec4(mix(vec3(.073,.071,.08),vec3(.56,.53,.49),daylight),a);
        #include <colorspace_fragment>
      }`,
  })
  const mesh=new T.InstancedMesh(geometry,mat,sources.length*10)
  mesh.name='Fjord hearth smoke'
  mesh.frustumCulled=false
  mesh.layers.set(1)
  mesh.count=0
  const transform=new T.Matrix4()
  let lastX=Infinity,lastZ=Infinity
  return {mesh,update(x:number,z:number,dt:number){
    time.value+=dt
    if(Math.hypot(x-lastX,z-lastZ)<5)return
    lastX=x
    lastZ=z
    mesh.count=0
    for(const p of sources){
      if(Math.hypot(p.x-x,p.z-z)>94)continue
      transform.makeScale(p.size,p.size,p.size).setPosition(p.x,p.y,p.z)
      for(let i=0;i<10;i++)mesh.setMatrixAt(mesh.count++,transform)
    }
    mesh.instanceMatrix.needsUpdate=true
    mesh.visible=mesh.count>0
  }}
}
