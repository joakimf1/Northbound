import { windStrength } from './weather.ts'
import { swellShader } from './waves.ts'
import { day, lamps as lampLevel } from './daylight.ts'
import * as T from 'three'
import { hut, random, type Land } from './cove.ts'

// A shallow grid follows the same seabed samples as collision. Only the
// narrow band around the waterline is drawn, leaving the deep fjord alone.
function surf(land: Land, time: T.IUniform<number>) {
  const grid = new T.PlaneGeometry(170, 74, 340, 148)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, -34)
  const p = grid.attributes.position!,
    bed: number[] = []
  for (let i = 0; i < p.count; i++) bed.push(land.height(p.getX(i), p.getZ(i)))
  const triangles = grid.index!,
    visible: number[] = []
  for (let i = 0; i < triangles.count; i += 3) {
    const a = triangles.getX(i),
      b = triangles.getX(i + 1),
      c = triangles.getX(i + 2)
    if (
      Math.min(bed[a]!, bed[b]!, bed[c]!) < 0.14 &&
      Math.max(bed[a]!, bed[b]!, bed[c]!) > -1.4
    )
      visible.push(a, b, c)
  }
  grid.setIndex(visible)
  grid.setAttribute('bed', new T.Float32BufferAttribute(bed, 1))
  return new T.Mesh(
    grid,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { swellTime: time, day, windStrength },
      vertexShader:
        swellShader +
        `
   attribute float bed;
   varying float height;
   varying vec2 shore;
   void main(){
    shore=position.xz;
    height=bed;
    vec3 v=position;
    v.y=.022+swell(shore);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
   }`,
      fragmentShader: `
   uniform float swellTime,day,windStrength;
   varying float height;
   varying vec2 shore;
   void main(){
    float wave=sin(7.*height-2.35*swellTime+.71*sin(shore.x*1.3+swellTime*.46)+shore.x*.34+.14*sin(shore.x*7.+swellTime));
    float crest=smoothstep(.49,.98,wave)*smoothstep(-1.4,-.2,height)*(1.-smoothstep(-.04,.14,height));
    float foam=sin(shore.x*13.+swellTime)*sin(shore.y*23.-swellTime)+.5*sin(shore.x*37.+shore.y*14.);
    gl_FragColor=vec4(.55,.81,.87,crest*(.12+.88*day)*(.12+.49*smoothstep(-.05,.68,foam))*clamp(windStrength*.65,.65,1.));
    #include <colorspace_fragment>
   }`,
    }),
  )
}

function plume() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!,
    rng = random(201)
  for (let i = 0; i < 48; i++) {
    const x = 64 + (rng() - 0.5) * 59,
      y = 64 + (rng() - 0.5) * 59
    const g = ctx.createRadialGradient(x, y, 0, x, y, 12 + rng() * 22)
    g.addColorStop(0, '#f1ece539')
    g.addColorStop(1, '#faf5ed00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  }
  return new T.CanvasTexture(c)
}

export function ambience(
  land: Land,
  time: T.IUniform<number>,
  lamps: T.PointLight[],
) {
  const root = new T.Group(),
    map = plume()
  const waves = surf(land, time)
  waves.layers.set(1)
  root.add(waves)
  const smoke = Array.from({ length: 16 }, () => {
    const puff = new T.Sprite(
      new T.SpriteMaterial({ map, depthWrite: false, color: 0x787476 }),
    )
    root.add(puff)
    return puff
  })
  const fire = new T.InstancedMesh(
    new T.SphereGeometry(1, 9, 7),
    new T.MeshBasicMaterial({ color: new T.Color(6, 2.5, 0.4) }),
    lamps.length,
  )
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: new T.Color(5, 1.2, 0.12) }),
    lamps.length * 7,
  )
  fire.frustumCulled = sparks.frustumCulled = false
  root.add(fire, sparks)
  const temp = new T.Object3D()
  // Two jointed wing sections per side share one draw with the flock.
  const gulls = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 5),
    new T.MeshLambertMaterial({ color: 0xffffff }),
    5 * 5,
  )
  const feather = new T.Color()
  for (let i = 0; i < gulls.count; i++) {
    feather.set(i % 5 === 0 ? 0xc7c8bd : i % 2 === 0 ? 0x3a4853 : 0x99a4a5)
    gulls.setColorAt(i, feather)
  }
  gulls.frustumCulled = false
  root.add(gulls)
  const body = new T.Object3D()
  function birdPart(
    i: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll: number,
  ) {
    temp.position.set(x, y, z)
    temp.scale.set(w, h, d)
    temp.rotation.set(0, 0, roll)
    temp.updateMatrix()
    gulls.setMatrixAt(i, temp.matrix.premultiply(body.matrix))
  }
  function update(t: number, windScale = 1) {
    // In rough weather the flock rides the wind farther out and flies lower.
    const rough = T.MathUtils.smoothstep(windScale, 1.15, 2.3)
    const retreat = rough * 28 + (1 - day.value) * 20
    for (let i = 0; i < 5; i++) {
      const a = t * 0.117 + i * 0.102
      body.position.set(
        29 * Math.sin(a) + i * 1.2 - 16,
        8.6 - 3 * rough + Math.sin(a * 3 + i) * 1.3 + i * 0.58,
        -29 - retreat + 12 * Math.cos(a) - i * 2,
      )
      body.rotation.set(
        0,
        Math.atan2(29 * Math.cos(a), -12 * Math.sin(a)),
        0.15 * Math.sin(a * 3),
      )
      body.updateMatrix()
      birdPart(i * 5, 0, 0, 0, 0.093, 0.08, 0.29, 0)
      const flap =
        Math.sin(t * 13 + i * 2) * 0.55 * Math.max(0, Math.sin(t * 1.7 + i)) +
        0.18
      for (const s of [-1, 1]) {
        const j = i * 5 + (s < 0 ? 1 : 3)
        const x = 0.38 * Math.cos(flap),
          y = 0.38 * Math.sin(flap),
          tip = flap - 0.46
        birdPart(j, s * x * 0.5, y * 0.5, 0, 0.226, 0.041, 0.127, s * flap)
        birdPart(
          j + 1,
          s * (x + 0.2 * Math.cos(tip)),
          y + 0.2 * Math.sin(tip),
          -0.062,
          0.242,
          0.026,
          0.082,
          s * tip,
        )
      }
    }
    gulls.instanceMatrix.needsUpdate = true
    const wind = windScale * (0.82 + 0.24 * Math.sin(t * 0.71))
    smoke.forEach((p, i) => {
      const age = (t * 0.18 + i / smoke.length) % 1
      p.position.set(
        hut.x + 1.3 + age * age * wind * 4.4,
        hut.y + 5.81 + age * 5.4,
        hut.z - 0.65 + 0.48 * age * Math.sin(t + age * 7),
      )
      p.scale.setScalar(0.65 + age * 3)
      p.material.rotation = age * 2 + t * 0.18 + i
      p.material.opacity =
        (0.12 + 0.43 * day.value) * Math.sin(Math.PI * age) ** 0.65
    })
    fire.visible = sparks.visible = lampLevel.value > 0.15
    lamps.forEach((l, i) => {
      const f = Math.sin(t * 16 + i) + 0.45 * Math.sin(t * 23 + i)
      temp.position.copy(l.position)
      temp.scale.set(0.074, 0.129 + 0.022 * f, 0.074)
      temp.rotation.set(0, 0, 0.14 * f)
      temp.updateMatrix()
      fire.setMatrixAt(i, temp.matrix)
      for (let j = 0; j < 7; j++) {
        const age = (t * (0.62 + j * 0.055) + j * 0.37 + i * 0.23) % 1
        temp.position.copy(l.position)
        temp.position.y += 0.18 + age * (0.47 + 0.082 * j)
        temp.position.x += age * (wind * 0.22 + 0.11 * Math.sin(j + t * 5))
        temp.position.z += age * 0.19 * Math.cos(j * 4 + t)
        temp.scale.set(0.012, 0.029, 0.012).multiplyScalar(1 - age)
        temp.updateMatrix()
        sparks.setMatrixAt(i * 7 + j, temp.matrix)
      }
    })
    fire.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true
  }
  return { root, update }
}
