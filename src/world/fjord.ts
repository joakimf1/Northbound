import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

const noise = new ImprovedNoise()
const sun = new T.Vector3(0.34, 0.215, -1).normalize()

function atmosphere() {
  return new T.Mesh(
    new T.SphereGeometry(2800, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: sun } },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform vec3 sun;
      void main(){
        vec3 v = normalize(ray);
        float d = max(0., dot(v,sun));
        vec3 sky = mix(vec3(.96,.71,.48),vec3(.075,.24,.38),smoothstep(-.08,.52,v.y));
        sky += vec3(1.,.62,.28) * (.45*pow(d,18.) + .65*pow(d,370.));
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
    textureWidth: 768,
    textureHeight: 512,
    waterNormals: texture,
    sunDirection: sun,
    sunColor: 0xffdcaa,
    waterColor: 0x164751,
    distortionScale: 1.15,
  })
  water.rotation.x = -Math.PI / 2
  water.material.uniforms.size!.value = 4
  return water
}

// M0 scenery only. Each ridge is a sloping surface with a separate silhouette.
function ridge(distance: number, bias: number, layer: number) {
  const geometry = new T.PlaneGeometry(1, 1, 320, 48)
  const p = geometry.attributes.position!
  const colors = []
  const color = new T.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2.9
    const t = p.getY(i) + 0.5
    const n = noise.noise(x * 3, t * 0.7, layer + 0.4)
    const rock =
      noise.noise(x * 32, t * 5, layer) +
      0.45 * noise.noise(x * 89, t * 13, layer)
    const slope = Math.max(0, Math.min(1, (x * bias - 0.21) * 2.2))
    const h =
      bias === 0 ? 0.16 + 0.085 * Math.cos(x * 11 + 1.4) : 0.43 * slope - 0.015
    const height = t * (h + n * 0.17 + rock * 0.034) - 0.008
    p.setXYZ(
      i,
      distance * x,
      distance * height,
      -distance * (0.66 + 0.52 * t + 0.18 * n),
    )
    color
      .set(
        height + rock * 0.055 > 0.245 && layer <= 2
          ? 0xeee5d6
          : height < 0.075
            ? 0x243e36
            : 0x525255,
      )
      .multiplyScalar(0.84 + rock * 0.24)
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
}

export function createFjord() {
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xe4d4bf, 0.00145)
  const light = new T.DirectionalLight(0xffdfab, 2.8)
  light.position.set(1, 0.6, 0.3)
  const water = sea()
  scene.add(
    atmosphere(),
    light,
    new T.HemisphereLight(0xfff6ee, 0x7798a0, 1.6),
    ridge(980, 0, 1),
    ridge(540, -1, 2),
    ridge(330, 1, 3),
    ridge(155, -1, 4),
    water,
  )
  return { scene, water }
}
