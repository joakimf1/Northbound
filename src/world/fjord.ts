import { moon, rotation, aurora, nightShader } from './night.ts'
import { day } from './daylight.ts'
import { skyCover, windTime } from './weather.ts'
import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { mountains } from './mountains.ts'

const sun = new T.Vector3(0.13, 0.254, -1).normalize()

function atmosphere(time: T.IUniform<number>) {
  return new T.Mesh(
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
      },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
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
      void main(){
        vec3 v = normalize(ray);
        float d = max(0., dot(v,sun));
        vec3 sky = mix(vec3(.39,.48,.59),vec3(.021,.059,.145),smoothstep(-.04,.42,v.y));
        vec2 p=v.xz*2./max(.04,v.y+.07)+vec2(time*.014,0.);
        float clouds=noise2(p)*.5+noise2(2.7*p)*.28+noise2(p*6.)*.15+noise2(p*15.)*.07;
        sky=mix(sky,vec3(.099,.142,.22),smoothstep(.41,.73,clouds)*smoothstep(.02,.15,v.y));
        float warm=(1.-smoothstep(.01,.38,abs(sun.y)))*exp(-abs(v.y)*4.);
        vec3 horizon=mix(vec3(.87,.22,.11),vec3(.92,.45,.25),.5+.5*sin(rotation));
        sky=mix(sky,horizon,warm*(.15+.66*d));
        sky=mix(vec3(.008,.019,.047)*(1.-.8*smoothstep(.0,.5,v.y)),sky,day);
        sky += smoothstep(-.15,.03,sun.y)*vec3(1.,.48,.17) * (.51*pow(d,17.) + .85*pow(d,370.))*(1.-.66*clouds);
        sky += smoothstep(-.01,.01,sun.y)*vec3(2.) * smoothstep(.99979,.99982,d);
        sky+=nightSky(v,clouds);
        sky=mix(sky,vec3(.17,.21,.26)*(.58+clouds)*(.045+.955*day),cover);
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
}

function sea() {
  // Periodic waves keep the normal map seamless across UV repeats.
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const u = ((i % size) * Math.PI * 2) / size
    const v = (Math.floor(i / size) * Math.PI * 2) / size
    pixels.set(
      [
        128 +
          22 * Math.sin(5 * u + 7 * v + 2 * Math.sin(3 * v + u)) +
          10 * Math.cos(17 * u - 4 * v),
        128 +
          28 * Math.sin(11 * v + 2 * Math.cos(4 * u)) +
          16 * Math.sin(23 * v + 8 * u + 3 * Math.cos(7 * u + 5 * v)),
        248,
        255,
      ],
      i * 4,
    )
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  const water = new Water(new T.PlaneGeometry(4000, 4000), {
    textureWidth: 512,
    textureHeight: 384,
    waterNormals: texture,
    sunDirection: sun.clone(),
    sunColor: 0xffdcaa,
    waterColor: 0x0e3846,
    distortionScale: 0.66,
  })
  water.material.fragmentShader = water.material.fragmentShader.replace(
    'vec3( 0.1 ) + reflectionSample * 0.9',
    'vec3(0.003,0.016,0.023) + reflectionSample * 0.89',
  )
  water.rotation.x = -Math.PI / 2
  water.material.uniforms.size!.value = 4
  // Reuse the mirror between refreshes only while its projection is fixed.
  // Animated water normals still advance every frame.
  const reflect = water.onBeforeRender
  const view = new T.Matrix4(),
    projection = new T.Matrix4()
  let previous = -Infinity
  water.userData.hz = 30
  water.onBeforeRender = function (...args) {
    const camera = args[2],
      now = performance.now()
    if (
      view.equals(camera.matrixWorld) &&
      projection.equals(camera.projectionMatrix) &&
      now - previous < 1000 / water.userData.hz
    )
      return
    view.copy(camera.matrixWorld)
    projection.copy(camera.projectionMatrix)
    previous = now
    reflect.apply(this, args)
  }
  return water
}

export function createFjord() {
  const scene = new T.Scene(),
    time = { value: 0 }
  scene.fog = new T.FogExp2(0x7a97ae, 0.012)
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
  const water = sea()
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
    new T.HemisphereLight(0xb2d3ff, 0x917978, 1.12),
    backdrop,
    water,
  )
  return { scene, water, time, light, sun, backdrop }
}
