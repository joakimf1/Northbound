import * as T from 'three'
import { creek, hutDistance } from './cove.ts'
import { onPierDeck } from './course.ts'
import { onHallFloor } from './hall-layout.ts'
import { regionHeight } from './region.ts'
import { river, spring } from './ecology.ts'
import { sheltered } from './roofs.ts'
import { cover } from './seasons.ts'
import { wetness } from './weather.ts'
import { day } from './daylight.ts'

export const capacity = 64
type Step = { x: number; y: number; z: number; yaw: number }

export function printSurface({x,y,z}: Omit<Step,'yaw'>, snow: number, wet: number) {
  if (snow < .45 && wet < .21) return
  if (onPierDeck(x,z) || onHallFloor(x,z) || hutDistance(x,z) < 0 || sheltered(x,y,z)) return
  const h = regionHeight(x,z)
  if (h < .24 || Math.abs(y-h) > .16) return
  if (z > 0 && z < spring && Math.abs(x-creek(z)) < 1.95 && h < river(z)+.05) return
  return snow >= .45 ? 'snow' : 'mud'
}

// A single ring of surface-following quads. Age and boot tread run on the
// GPU. No textures, allocations per frame or lifetime beyond this scene.
export function footprints(time: T.IUniform<number>) {
  const geometry = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(capacity*12),3)
  const stamp = new T.BufferAttribute(new Float32Array(capacity*16),4)
  const indices = []
  for (let a = 0; a < capacity*4; a+=4) indices.push(a,a+1,a+2,a,a+2,a+3)
  geometry.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('stamp',stamp.setUsage(T.DynamicDrawUsage))
  geometry.setIndex(indices)
  geometry.setDrawRange(0,0)
  const mesh = new T.Mesh(geometry,new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    uniforms: { time, day, cover, wetness },
    vertexShader: `
      attribute vec4 stamp;
      uniform vec3 cover;
      uniform float time,wetness;
      varying vec2 boot;
      varying float snow,alpha;
      void main(){
        boot = stamp.xy;
        snow = stamp.w;
        float remains = mix(smoothstep(.04,.23,wetness)*(1.-cover.z),cover.z,snow);
        alpha = remains*(1.-smoothstep(7.,mix(17.,31.,snow),time-stamp.z));
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 boot;
      varying float snow,alpha;
      uniform float day;
      void main(){
        float toe = length((boot-vec2(.07,.32))*vec2(1.19,1.53));
        float heel = length((boot-vec2(-.05,-.62))*vec2(1.42,3.12));
        float d = min(toe,heel) + .043*sin(boot.x*23.)*sin(boot.y*17.);
        float displaced = smoothstep(.75,.96,d)*(1.-snow);
        float scuff = sin(boot.x*34.+boot.y*11.)*sin(boot.y*27.-boot.x*7.);
        float seam = 1.-smoothstep(.025,.079,abs(d-.77+.035*scuff));
        float tread = .68+.11*scuff+.15*seam+.13*smoothstep(-.63,.02,boot.y);
        float lip = smoothstep(.61,.86,d)*(1.-smoothstep(.86,1.06,d));
        float lightEdge = clamp(.43+.43*boot.y-.27*boot.x,0.,1.);
        float rim = smoothstep(.82,1.,d);
        vec3 col = mix(vec3(.031,.015,.007),vec3(.17,.24,.32),snow);
        col += displaced*vec3(.123,.072,.031);
        col += rim*vec3(.38,.4,.39)*snow;
        col += lip * lightEdge * mix(vec3(.085,.061,.03),vec3(.45,.52,.64),snow);
        gl_FragColor = vec4(col*(.09+.91*day),alpha*tread*(1.-smoothstep(.82,1.12,d)));
        #include <colorspace_fragment>
      }`,
  }))
  mesh.layers.set(1)
  mesh.frustumCulled = false
  mesh.visible = false
  let count = 0, last = -Infinity
  const corners = [[-1,-1],[1,-1],[1,1],[-1,1]] as const
  return {
    mesh,
    step(p: Step, phase: number) {
      const side = phase < .5 ? -1 : 1
      const yaw = p.yaw - side*.091
      const sin = Math.sin(yaw), cos = Math.cos(yaw)
      const x = p.x + side*.105*cos, z = p.z - side*.105*sin
      const kind = printSurface({x,z,y:p.y},cover.value.z,wetness.value)
      if (!kind) return
      const base = (count++ % capacity)*4
      corners.forEach(([u,v],i) => {
        const a = x + .067*u*cos - .152*v*sin
        const b = z - .067*u*sin - .152*v*cos
        pos.setXYZ(base+i,a,regionHeight(a,b)+.009,b)
        stamp.setXYZW(base+i,u*side,v,time.value,Number(kind === 'snow'))
      })
      pos.needsUpdate = stamp.needsUpdate = true
      geometry.setDrawRange(0,Math.min(count,capacity)*6)
      last = time.value
      mesh.visible = true
    },
    update(outdoors: boolean) {
      if (!outdoors || time.value-last > 31 || (cover.value.z < .01 && wetness.value < .04)) {
        count = 0
        mesh.visible = false
      }
    },
  }
}
