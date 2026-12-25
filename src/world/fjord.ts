import '../core/fill-light.ts'
import { late } from '../core/draw-order.ts'
import { air, airShader } from './air.ts'
import { moon, rotation, aurora, nightShader } from './night.ts'
import { day } from './daylight.ts'
import { skyCover, windTime } from './weather.ts'
import * as T from 'three'
import { mountains } from './mountains.ts'
import { sea } from './sea.ts'

const sun = new T.Vector3(0.13, 0.254, -1).normalize()

function atmosphere(time: T.IUniform<number>) {
  const dome = new T.Mesh(
    new T.SphereGeometry(2800, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        moon,
        rotation,
        aurora,
        day,
        time: windTime,
        cover: skyCover,
        sun: { value: sun },
        ...air,
      },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = (modelMatrix * vec4(position,1.)).xyz - cameraPosition;
        // Behind everything, however far off that is.
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position,1.)).xyww;
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform float time, cover,day;
      uniform vec3 sun;
      float hash(vec2 p){return fract(sin(dot(p,vec2(33.5,83.7)))*4768.7);}
      float noise2(vec2 p){
        vec2 a=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
      }
      ${nightShader}
      ${airShader}
      void main(){
        vec3 v = normalize(ray);
        float d = max(0., dot(v,sun));
        vec3 sky = mix(vec3(.39,.48,.59),vec3(.021,.059,.145),smoothstep(-.04,.42,v.y));
        vec2 p=v.xz*2./max(.04,v.y+.07)+vec2(time*.014,0.);
        float clouds=noise2(p)*.5+noise2(2.7*p)*.28+noise2(p*6.)*.15+noise2(p*15.)*.07;
        // A sunlit edge on the cloud bank fading into a cool underside.
        float bank = smoothstep(.41,.73,clouds)*smoothstep(.02,.15,v.y);
        float silver = 4.*bank*(1.-bank)*pow(d,5.)*(1.-cover);
        sky=mix(sky,vec3(.099,.142,.22),bank);
        sky+=vec3(.48,.35,.22)*silver*smoothstep(-.07,.14,sun.y);
        float warm=(1.-smoothstep(.01,.38,abs(sun.y)))*exp(-abs(v.y)*4.);
        vec3 horizon=mix(vec3(.87,.22,.11),vec3(.92,.45,.25),.5+.5*sin(rotation));
        sky=mix(sky,horizon,warm*(.15+.66*d));
        float afterglow = exp(-abs(sun.y+.028)*7.)*exp(-abs(v.y-.1)*6.);
        sky += afterglow*(.1+.9*d*d)*mix(vec3(.42,.105,.045),vec3(.23,.068,.14),bank);
        sky += warm*silver*vec3(.58,.19,.055);
        sky=mix(vec3(.008,.019,.047)*(1.-.8*smoothstep(.0,.5,v.y)),sky,day);
        sky += smoothstep(-.15,.03,sun.y)*vec3(1.,.48,.17) * (.51*pow(d,17.) + .85*pow(d,370.))*(1.-.66*clouds);
        sky += smoothstep(-.01,.01,sun.y)*vec3(2.) * smoothstep(.99979,.99982,d);
        sky+=nightSky(v,clouds);
        sky=mix(sky,vec3(.17,.21,.26)*(.58+clouds)*(.045+.955*day),cover);
        // The same air as the ground and the mountains, so they meet the sky
        // without an edge. The sun's own disc still shows through it.
        float veil = airAmount(v*2600.);
        sky = mix(sky, airTint(v), veil*sqrt(veil)*(1.-.75*smoothstep(.99979,.99982,d)*day));
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  // Centre the dome on whichever camera draws it (main view or mirror).
  // Fixed at the origin, its far side fell beyond the 3200 m far plane once
  // the player was more than 400 m out, clipping the sky near the horizon.
  dome.frustumCulled = false
  dome.renderOrder = late.sky
  dome.onBeforeRender = (_renderer, _scene, camera) => {
    dome.position.setFromMatrixPosition(camera.matrixWorld)
    dome.updateMatrixWorld()
  }
  return dome
}

export function createFjord() {
  const scene = new T.Scene(),
    time = { value: 0 }
  // Turns fog on in every material; src/world/air.ts sets its look.
  scene.fog = new T.FogExp2(0x9fb6ca, 0.0022)
  const light = new T.DirectionalLight(0xffd398, 1.71)
  light.castShadow = true
  Object.assign(light.shadow.camera, {
    left: -26,
    right: 26,
    top: 26,
    bottom: -26,
    near: 1,
    far: 120,
  })
  light.shadow.mapSize.set(1536, 1536)
  light.shadow.normalBias = 0.04
  light.shadow.bias = -0.0003
  const { water, mirror } = sea(sun)
  // Cool reflected light on the camera-facing side of the traveller.
  const fill = new T.DirectionalLight(0x94bdff, 0.64)
  fill.position.set(-2, 1, 3)
  // Keep the decorative mountain skyline beyond the walkable terrain.
  const backdrop = mountains()
  backdrop.scale.setScalar(3)
  scene.add(fill)
  scene.add(
    atmosphere(time),
    light,
    light.target,
    new T.HemisphereLight(0xbcd8ff, 0x968374, 1.12),
    backdrop,
    water,
  )
  return { scene, water, mirror, time, light, sun, backdrop }
}
