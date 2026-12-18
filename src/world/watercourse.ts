import * as T from 'three'
import { creek, random, smooth } from './cove.ts'
import { river, spring } from './ecology.ts'
import { regionHeight } from './region.ts'
import { day } from './daylight.ts'
import { windStrength } from './weather.ts'

export const sprayBudget = { value: 128 }
const cascade = [224, 294]

function spray(time: T.IUniform<number>, z: number, strength: number) {
  const rng = random(z), geometry = new T.BufferGeometry()
  const seeds = [], positions = []
  for (let i = 0; i < 224; i++) {
    positions.push((rng() - .5) * 2.28, .04, -.31 * rng())
    seeds.push(rng(), rng(), rng(), i % 5 === 0 ? 1 : 0)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 1, -1), 5)
  const viewport = { value: 1 }
  const mist = new T.Points(geometry, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time, day, viewport, windStrength, strength: { value: strength } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time,viewport,strength,windStrength;
      varying float alpha,haze;
      void main(){
        haze = seed.w;
        float speed = (1.5+seed.y*3.25)*strength;
        float life = mix(2.*speed/9.81,1.9+seed.z,haze);
        float age = fract(time/life+seed.x);
        float t = age*life;
        vec3 p = position;
        p.z -= t*(.3+seed.z)*strength;
        p.x += (seed.z-.5)*1.6*t + windStrength*.21*t*haze;
        p.y += mix(speed*t-4.905*t*t,t*(.31+seed.y*.54)*strength,haze);
        vec4 mv = modelViewMatrix*vec4(p,1.);
        float size = mix(.012+.042*seed.z,.54+age*1.74,haze);
        gl_PointSize = clamp(size*viewport*projectionMatrix[1][1]/max(.1,-2.*mv.z),1.,210.);
        alpha = mix(.84,.145,haze)*sin(age*3.14159)*(1.-smoothstep(19.,55.,-mv.z));
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float day;
      varying float alpha,haze;
      void main(){
        vec2 d = gl_PointCoord*2.-1.;
        float a = 1.-smoothstep(.0,1.,dot(d,d));
        gl_FragColor = vec4(vec3(.8,.92,.98)*(.07+.93*day),alpha*a*mix(1.,a,haze));
        #include <colorspace_fragment>
      }`,
  }))
  const size = new T.Vector2()
  mist.onBeforeRender = renderer => {
    viewport.value = renderer.getDrawingBufferSize(size).y
    geometry.setDrawRange(0, sprayBudget.value)
  }
  mist.position.set(creek(z), river(z), z)
  mist.layers.set(1)
  return mist
}

export function stream(time: T.IUniform<number>) {
  const geometry = new T.BufferGeometry()
  const points = [], flow = [], indices = []
  const across = 6
  for (let i = 0; i <= spring * 2; i++) {
    const z = i / 2
    const drop = river(z + .5) - river(z - .5)
    const impact = Math.max(...cascade.map(b => 1 - smooth(Math.abs(z-b+.32)/2.5)))
    // The lip spills out over the rock face, then narrows at the plunge pool.
    const overhang = .42 * smooth((z-224)/.8) * (1-smooth((z-225.6)/1.4))
    const height = river(z) + overhang
    for (let j = 0; j <= across; j++) {
      const offset = (j / across - .5) * 3.8
      const x = creek(z) + offset
      const a = points.length / 3, b = a - across - 1
      points.push(x, height, z)
      flow.push(offset, height - regionHeight(x,z), drop, impact)
      if (i && j) indices.push(b-1,a-1,b, b,a-1,a)
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('flow', new T.Float32BufferAttribute(flow,4))
  geometry.setIndex(indices)
  const channel = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms: { time, day, ...T.UniformsUtils.clone(T.UniformsLib.fog) },
    fog: true, side: T.DoubleSide,
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec4 flow;
      varying vec4 current;
      varying vec3 p;
      void main(){
        current = flow;
        p = position;
        vec4 mvPosition = modelViewMatrix*vec4(position,1.);
        gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec4 current;
      varying vec3 p;
      uniform float day,time;
      float hash(vec2 a){ return fract(sin(dot(a,vec2(53.1,27.9)))*17423.2); }
      float grain(vec2 a){
        vec2 b=floor(a), f=smoothstep(0.,1.,fract(a));
        return mix(mix(hash(b),hash(b+vec2(1,0)),f.x),mix(hash(b+vec2(0,1)),hash(b+1.),f.x),f.y);
      }
      void main(){
        float fall = smoothstep(.14,1.5,current.z);
        float x = current.x;
        float t = p.z+time*1.38;
        float chop = grain(vec2(x*5.,t*4.));
        float streak = grain(vec2(x*14.+chop,(p.y+p.z)*1.3+time*7.));
        float swell = sin(14.*t+3.*chop+x*3.)*.5+.5;
        float shallow = 1.-smoothstep(.0,.47,current.y+.04*swell);
        vec3 bed = mix(vec3(.068,.124,.104),vec3(.31,.27,.17),grain(p.xz*16.));
        vec3 col = mix(vec3(.012,.069,.087),vec3(.082,.20,.24),chop);
        col = mix(col,bed,shallow*.76);
        col += vec3(.21,.31,.37)*smoothstep(.81,1.35,swell*chop+.32*streak);
        float foam = smoothstep(.45,.91,.6*chop+.4*streak+.31*current.w);
        col = mix(col,vec3(.67,.84,.88),foam*max(current.w,.22*shallow));
        col = mix(col,vec3(.13,.30,.38)+vec3(.74,.68,.61)*streak,fall*.96);
        gl_FragColor = vec4(col*(.065+.935*day),1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }))
  cascade.forEach((z, i) => channel.add(spray(time,z,i ? .57 : 1)))
  return channel
}
