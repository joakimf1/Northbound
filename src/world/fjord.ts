import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

const noise = new ImprovedNoise()
const sun = new T.Vector3(0.16, 0.158, -1).normalize()

function atmosphere(time: T.IUniform<number>) {
  return new T.Mesh(
    new T.SphereGeometry(2800, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { time, sun: { value: sun } },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform float time;
      uniform vec3 sun;
      float hash(vec2 p){return fract(sin(dot(p,vec2(33.5,83.7)))*4768.7);}
      float noise2(vec2 p){
        vec2 a=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
      }
      void main(){
        vec3 v = normalize(ray);
        float d = max(0., dot(v,sun));
        vec3 sky = mix(vec3(.39,.48,.59),vec3(.021,.059,.145),smoothstep(-.04,.42,v.y));
        vec2 p=v.xz*2./max(.04,v.y+.07)+vec2(time*.014,0.);
        float clouds=noise2(p)*.5+noise2(2.7*p)*.28+noise2(p*6.)*.15+noise2(p*15.)*.07;
        sky=mix(sky,vec3(.099,.142,.22),smoothstep(.41,.73,clouds)*smoothstep(.02,.15,v.y));
        sky += vec3(1.,.48,.17) * (.51*pow(d,17.) + .85*pow(d,370.))*(1.-.66*clouds);
        sky += vec3(2.) * smoothstep(.99979,.99982,d);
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
    sunDirection: sun,
    sunColor: 0xffdcaa,
    waterColor: 0x0e3846,
    distortionScale: 0.66,
  })
  water.rotation.x = -Math.PI / 2
  water.material.uniforms.size!.value = 4
  return water
}

// Layered horizon beyond the traversable cove. Snow follows exposed ridges.
function skyline(layer: number) {
  const geo = new T.PlaneGeometry(1, 1, 580, 26)
  const vertices = geo.attributes.position!,
    colors = []
  for (let i = 0; i < vertices.count; i++) {
    const a = vertices.getX(i) * Math.PI * 2,
      t = vertices.getY(i) + 0.5
    const u = Math.sin(a),
      v = -Math.cos(a)
    const sample = (k: number) =>
      noise.noise(u * k, t * (1.1 + k * 0.095) + layer * 4, v * k)
    const rock = 0.064 * sample(15) + 0.029 * sample(38) + 0.016 * sample(93)
    const d = (175 + layer * 130) * (1 + 0.35 * t + 0.17 * sample(6))
    const pass = Math.exp(-24 * (u - 0.16) ** 2) * Math.max(0, -v)
    const h =
      t * (0.137 + 0.073 * layer + 0.118 * sample(4) + rock - 0.138 * pass) -
      0.013
    vertices.setXYZ(i, d * u, h * d, d * v)
    const c = new T.Color(layer === 0 ? 0x183447 : 0x354869)
    c.lerp(
      new T.Color(0xcad4e5),
      layer > 0 && h + rock * 0.48 + sample(82) * 0.072 > 0.219 ? 0.74 : 0,
    )
    c.lerp(
      new T.Color(0xb7c7d5),
      0.165 * layer + 0.42 * Math.exp(-Math.max(h, 0) * 21),
    )
    colors.push(
      ...c
        .multiplyScalar(
          0.55 + rock * 1.6 + sample(100) * 0.15 + sample(235) * 0.13,
        )
        .toArray(),
    )
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      fog: false,
    }),
  )
}
export function createFjord() {
  const scene = new T.Scene(),
    time = { value: 0 }
  scene.fog = new T.FogExp2(0x7492a6, 0.014)
  const light = new T.DirectionalLight(0xffd398, 1.24)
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
  scene.add(fill)
  scene.add(
    atmosphere(time),
    light,
    light.target,
    new T.HemisphereLight(0xb2d3ff, 0x917978, 1.28),
    skyline(0),
    skyline(1),
    skyline(2),
    water,
  )
  return { scene, water, time, light }
}
