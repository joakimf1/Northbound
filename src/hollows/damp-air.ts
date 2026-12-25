import * as T from 'three'
import { random } from '../world/cove.ts'
import { bed, doors, waterline, type Point } from './layout.ts'

// Pick actual stalactite tips above deep enough water for a complete ripple.
const patches = [
  [91, 37.8],
  [91.5, 40.5],
  [94, 38],
  [96, 41],
  [99, 39],
  [103, 49],
  [105, 51],
  [104, 54],
] as const
export function springs(tips: Point[]) {
  const wet = tips.filter((p) => bed(p.x, p.z) < waterline - 0.17)
  return patches.slice(0, wet.length).map(([x, z]) => {
    const d = (p: Point) => Math.hypot(p.x - x, p.z - z)
    wet.sort((a, b) => d(a) - d(b))
    return wet.shift()!
  })
}

// A negative age means the bead is still falling. The surface shader uses
// the same age, so the wave starts at contact even across skipped frames.
export const impacts = () => patches.map(() => new T.Vector3(0, 0, -1))
export function drip(tip: Point, index: number, time: number) {
  const fall = Math.sqrt((2 * (tip.y - waterline)) / 9.81)
  const age = ((time + index * 1.73) % (2.35 + 0.21 * (index % 5))) - fall
  return { age, y: age >= 0 ? waterline : tip.y - 4.905 * (age + fall) ** 2 }
}

export function seepage(root: T.Group, tips: Point[], waves: T.Vector3[]) {
  const sources = springs(tips)
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 12, 8),
    new T.MeshStandardMaterial({ color: 0xb2eaff, emissive: 0x5b8997, roughness: 0.18 }),
    sources.length,
  )
  drops.frustumCulled = false
  root.add(drops)
  const matrix = new T.Matrix4()
  return (time: number) => {
    let count = 0
    sources.forEach((p, i) => {
      const { age, y } = drip(p, i, time)
      waves[i]!.set(p.x, p.z, age)
      if (age >= 0) return
      matrix.makeScale(0.014, 0.017 + 0.008 * (p.y - y), 0.014).setPosition(p.x, y, p.z)
      drops.setMatrixAt(count++, matrix)
    })
    drops.count = count
    drops.instanceMatrix.needsUpdate = true
  }
}

// Slowly circulating dust catches light in narrow, slanting columns below
// the ladders and over the pool. The soft cross section faces the viewer.
export function dust(root: T.Group) {
  const rng = random(927)
  const shafts = [...doors.map((d) => d.foot), { x: 92, z: 39 }, { x: 104, z: 51 }]
  const beams = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 section; varying vec3 tint;
    void main(){
      float h=1.-uv.y;
      vec3 centre=instanceMatrix[3].xyz+vec3(.67,-3.65,1.8)*h;
      vec3 eye=cameraPosition-centre;
      vec3 across=normalize(vec3(eye.z,0.,-eye.x)+vec3(.0001,0.,0.));
      vec3 p=centre+across*(uv.x-.5)*(.76+2.1*h);
      tint=instanceColor*smoothstep(.5,2.5,length(eye));
      section=vec2(uv.x-.5,h);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
      fragmentShader: `varying vec2 section; varying vec3 tint;
    void main(){
      float h=section.y;
      float fade=smoothstep(0.,.15,h)*(1.-smoothstep(.19,1.,h));
      gl_FragColor=vec4(tint,.072*fade*exp(-18.*section.x*section.x));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
    shafts.length,
  )
  beams.frustumCulled = false
  beams.material.forceSinglePass = true
  const hue = (i: number) => (i < doors.length ? 0xffd393 : 0xa2dfff)
  shafts.forEach(({ x, z }, i) => {
    beams.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 8.06, z + 0.16))
    beams.setColorAt(i, new T.Color(hue(i)))
  })
  root.add(beams)
  const motes = shafts.flatMap(({ x, z }, i) =>
    Array.from({ length: 68 }, () => {
      const h = rng(),
        a = 6.28 * rng(),
        r = Math.sqrt(rng()) * (0.38 + 1.05 * h)
      return {
        x: x + r * Math.sin(a) + 0.67 * h,
        z: z + r * Math.cos(a) + 0.16 + 1.8 * h,
        y: 8.06 - 3.65 * h,
        a,
        light: hue(i),
        power: (0.16 + 0.72 * rng()) * Math.sin(h * Math.PI),
      }
    }),
  )
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(motes.length * 3), 3)
  const color = new T.BufferAttribute(new Float32Array(motes.length * 3), 3)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexColors: true,
      vertexShader: `varying vec3 light;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        light=color*smoothstep(.6,2.,-p.z);
        gl_PointSize=clamp(21./max(1.,-p.z),1.5,6.);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `varying vec3 light;
      void main(){
        vec2 d=gl_PointCoord-.5;
        gl_FragColor=vec4(light,exp(-17.*dot(d,d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  points.frustumCulled = false
  root.add(points)
  const tint = new T.Color()
  return (t: number) => {
    motes.forEach(({ x, y, z, a, power, light }, i) => {
      const phase = a * 2 + t * (0.31 + 0.035 * (i % 9))
      position.setXYZ(i, x + 0.18 * Math.cos(phase), y + 0.24 * Math.sin(phase + a), z + 0.19 * Math.sin(phase))
      tint.setHex(light).multiplyScalar(power * (0.63 + 0.37 * Math.sin(phase * 2.3)))
      color.setXYZ(i, tint.r, tint.g, tint.b)
    })
    position.needsUpdate = color.needsUpdate = true
  }
}

export function torchlight(root: T.Group, lamp: T.PointLight, x: number, z: number) {
  const fire = [-1, 1].map((sign) => {
    const flame = new T.Mesh(
      new T.LatheGeometry(
        [
          [0.001, 0],
          [0.055, 0.02],
          [0.072, 0.084],
          [0.053, 0.16],
          [0.026, 0.21],
          [0.001, 0.32],
        ].map(([r, h]) => new T.Vector2(r, h)),
        24,
      ),
      new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    )
    // White-hot core, softer amber edges and a translucent tip.
    const vertices = flame.geometry.attributes.position!
    const colors = new T.BufferAttribute(new Float32Array(vertices.count * 4), 4)
    for (let k = 0; k < vertices.count; k++) {
      const h = vertices.getY(k) / 0.32
      const core = Math.exp(-32 * (h - 0.23) ** 2)
      colors.setXYZW(k, 1, 0.3 + 1.54 * core, 0.06 + 3 * core, 1 - h * h)
    }
    flame.geometry.setAttribute('color', colors)
    flame.position.set(x + sign * 1.49, 6.17, z + 0.32)
    root.add(flame)
    return flame
  })
  const base = lamp.intensity
  return (t: number) => {
    let light = 0
    fire.forEach((flame, i) => {
      const a = t + i * 4 + x
      const f = 0.091 * Math.sin(7 * a) + 0.054 * Math.sin(13.1 * a) + 0.038 * Math.sin(22.7 * a)
      flame.scale.y = 1 + f
      flame.rotation.z = 0.11 * Math.sin(6.4 * a) + f
      flame.material.color.setRGB(2.15, 0.58 + f, 0.1 + 0.27 * f)
      light += 1 + f
    })
    lamp.intensity = base * light * 0.5
  }
}
