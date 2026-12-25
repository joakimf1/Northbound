import type { GameState } from '../save/session.ts'
import { dust, impacts, seepage, torchlight } from './damp-air.ts'
import { locks } from './locks.ts'
import * as T from 'three'
import { random, n } from '../world/cove.ts'
import { surface, project } from '../world/grain.ts'
import { Joinery, palette } from '../world/joinery.ts'
import { villageMaterials } from '../world/village-materials.ts'
import { bays, bed, doors, guard, hoard, riverbed, walls, waterline } from './layout.ts'
import { bindRune } from './surface.ts'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

// The vault rises towards the middle of the rock. Continuous folds over the
// bays keep the ceiling watertight. Random ledges mask the wall boundaries.
export function vault() {
  const { points, triangles } = riverbed()
  const shell = new T.BufferGeometry()
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i]!,
      z = points[i + 2]!
    points[i + 1] = 8.73 + 0.86 * n(x * 0.32, z * 0.32) + 0.38 * n(x * 0.79, z * 0.79)
  }
  shell.setIndex(new T.BufferAttribute(triangles, 1))
  shell.setAttribute('position', new T.BufferAttribute(points, 3))
  shell.computeVertexNormals()
  return project(shell)
}

export function masonry(j: Joinery) {
  const tips: T.Vector3[] = []
  const rng = random(533)
  for (const { x, z, nx, nz } of walls) {
    j.board(x, 6, z, nx ? 0.56 : 6.48, 7, nz ? 0.56 : 6.48, 0x2c302f, 'stone')
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 4; i++) {
        const along = (i - 1.5) * 1.52 + (rng() - 0.5) * 0.57
        const inward = 0.13 + (row === 4 ? 0.54 : row === 3 ? 0.2 : 0)
        const w = 2.48 + rng() * 0.88,
          d = 0.75 + rng() * 0.6
        j.rock(
          x - nx * inward + nz * along,
          3.55 + row * 1.26 + rng() * 0.29,
          z - nz * inward - nx * along,
          nx ? d : w,
          1.94 + rng() * 0.68,
          nz ? d : w,
          row === 0 ? 0x384745 : rng() > 0.5 ? 0x484747 : 0x525357,
          rng() * 0.36 - 0.18,
          undefined,
          row === 1 || row === 2 ? 4 : 2,
        )
      }
    }
    for (let i = 0; i < 14; i++) {
      const along = (rng() - 0.5) * 6,
        inset = 0.47 + rng() * 0.68,
        size = 0.06 + rng() * 0.27
      const px = x - nx * inset + nz * along,
        pz = z - nz * inset - nx * along
      j.rock(px, bed(px, pz), pz, size * 1.3, size * 0.82, size, 0x5c5446)
    }
  }
  for (const bay of bays) {
    for (let i = 0; i < 8; i++) {
      const x = bay.x + (rng() - 0.5) * 5.6,
        z = bay.z + (rng() - 0.5) * 5.6,
        h = 0.5 + rng() * 1.63
      tips.push(v(x, 8.8 - h, z))
      j.turned(
        'stone',
        x,
        8.8 - h,
        z,
        [
          [0.01, 0],
          [0.08, 0.31 * h],
          [0.17, 0.7 * h],
          [0.42, h + 0.7],
        ],
        j.tone(0x605947),
        11,
      )
    }
  }
  for (const {
    foot: { x, z },
  } of doors) {
    for (const sign of [-1, 1]) {
      j.log(v(x + sign * 0.5, 3.93, z), v(x + sign * 0.5, 9.4, z - 0.7), 0.085, j.tone(palette.dark))
      j.log(
        v(x + sign * 1.49, 5.75, z + 0.11),
        v(x + sign * 1.49, 6.2, z + 0.32),
        0.065,
        j.tone(palette.dark),
        { joints: 1, crook: 0, sides: 14 },
      )
      j.stack(x + sign * 1.49, z - 0.16, 0.69, 0.81, 3.86, 6.32)
    }
    for (let i = 0; i < 16; i++) j.board(x, 4.18 + i * 0.32, z - 0.041 * i, 1.12, 0.079, 0.13, palette.warm)
    j.rock(x, 6.51, z - 0.36, 4.35, 0.72, 1.09, 0x4e5456)
  }
  // Names of the drowned on the west bank.
  j.board(79, 5.03, guard.z, 0.45, 2.39, 1.32, 0x484d51, 'stone')
  for (let i = 0; i < 3; i++) {
    j.board(80.1 + i * 0.62, 4.36, guard.z + 1.86, 0.49, 1.12, 0.3, 0x43433d, 'stone')
    bindRune(j, 80.1 + i * 0.62, 4.53, guard.z + 1.698, 0.28, 0xd4a669)
  }
  // A shattered clinker-built hull, missing the last boards on one side.
  const { x, z } = hoard
  for (const side of [-1, 1])
    for (let row = 0; row < 4; row++) {
      for (let k = -5; k < (row > 1 && side < 0 ? 2 : 5); k++) {
        const plank = (u: number) =>
          v(
            x + side * (0.44 + 0.14 * row) * (1 - (u * u) / 26),
            4.01 + 0.148 * row + 0.013 * u * u,
            z + u * 0.56,
          )
        const a = plank(k),
          b = plank(k + 1)
        j.piece('wood', a, b, v(1, 0, 0), v(0, 1, 0), [0.06, 0.098], j.tone(0x594129), { rough: 0.013 })
      }
    }
  for (let k = -3; k <= 3; k++) j.board(x, 4.18, z + 0.53 * k, 1.16, 0.09, 0.14, palette.grey)
  j.shield(v(x, 4.31, z), v(0, 1, 0), v(0, 0, 1), 0.43, 0x58322a, 0x976c32, 0.5)
  return tips
}

function pool() {
  // The uneven stone bed cuts the waterline. Two scales of drifting normals
  // pick out the cold ceiling light and warm reflections from the shaft.
  const clock = { value: 0 },
    waves = impacts()
  const material = new T.ShaderMaterial({
    uniforms: { clock, waves: { value: waves }, grain: { value: surface('rock').normalMap } },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 at;
      void main(){ at=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.); }`,
    fragmentShader: `uniform vec3 waves[${waves.length}]; uniform sampler2D grain; uniform float clock; varying vec3 at;
    void main(){
      vec2 uv=at.xz;
      vec2 slope=texture2D(grain,uv*.26+vec2(.013,.018)*clock).xy
        +texture2D(grain,uv.yx*.49-vec2(.031,.011)*clock).xy-1.;
      float crest=0.;
      for(int i=0;i<${waves.length};i++){
        float age=waves[i].z;
        if(age<0.||age>1.38) continue;
        vec2 d=uv-waves[i].xy;
        float r=length(d);
        float front=r-.53*age;
        float width=clamp(fwidth(r),.016,.05);
        if(abs(front)>.24) continue;
        float envelope=1.-smoothstep(.12,1.38,age);
        float ring=exp(-pow(abs(front)/width,2.))+.55*exp(-pow(abs(front+.105)/width,2.));
        crest+=ring*envelope;
        slope+=d/max(.01,r)*ring*envelope*.77;
      }
      vec3 normal=normalize(vec3(slope.x*.36,1.,slope.y*.36));
      vec3 ray=reflect(normalize(at-cameraPosition),normal);
      float rim=pow(1.-clamp(ray.y,0.,1.),3.);
      vec3 c=mix(vec3(.009,.061,.074),vec3(.12,.33,.35),rim);
      float spark=pow(max(0.,dot(ray,normalize(vec3(.08,.3,1.)))),48.);
      c+=vec3(.33,.77,.88)*spark;
      c+=vec3(.19,.39,.43)*crest;
      gl_FragColor=vec4(c,.68+.26*rim);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const water = new T.Mesh(new T.PlaneGeometry(36, 30).rotateX(-Math.PI / 2), material)
  water.position.set(96, waterline, 45)
  return { water, clock, waves }
}

// Register point lights with the existing lamplight pool before play. Heavy
// geometry is created once, only on the first trip underground.
export function cavern() {
  const root = new T.Group()
  root.name = 'ravnhavn:hollows/underground'
  root.visible = false
  const { water, clock, waves } = pool()
  const effects: ((t: number) => void)[] = []
  root.add(water)
  const addLight = (x: number, y: number, z: number, c: number, i: number, r: number) => {
    const lamp = new T.PointLight(c, i, r, 1.6)
    lamp.position.set(x, y, z)
    root.add(lamp)
    return lamp
  }
  for (const {
    foot: { x, z },
  } of doors) {
    const lamp = addLight(x, 5.96, z + 0.93, 0xff9748, 17, 8)
    effects.push(torchlight(root, lamp, x, z))
  }
  addLight(95, 5.5, 41, 0x4ecae8, 36, 17)
  addLight(97.46, 6.48, 49.1, 0xffb871, 14, 9)
  addLight(84, 6.05, 56, 0xffc37a, 16, 9)
  addLight(102, 6, 34, 0x87cbe9, 18, 10)
  addLight(104, 5.8, 52, 0x68bcda, 31, 14)
  addLight(81, 5.4, 44, 0x90acff, 15, 10)
  addLight(110, 5.6, 56, 0xffc272, 11, 8)
  let drawLocks: ReturnType<typeof locks> | undefined
  let ready = false
  function prepare() {
    const geo = new T.BufferGeometry(),
      { points, triangles } = riverbed()
    geo.setAttribute('position', new T.BufferAttribute(points, 3))
    geo.setIndex(new T.BufferAttribute(triangles, 1))
    geo.computeVertexNormals()
    const rock = new T.MeshStandardMaterial({
      ...surface('rock'),
      color: 0x555b60,
      roughness: 0.79,
      side: T.DoubleSide,
      emissive: 0x090f12,
    })
    root.add(new T.Mesh(project(geo), rock), new T.Mesh(vault(), rock))
    const j = new Joinery(172)
    const tips = masonry(j)
    effects.push(seepage(root, tips, waves), dust(root))
    const materials = villageMaterials()
    const stone = new T.MeshStandardMaterial({
      ...surface('rock'),
      vertexColors: true,
      emissive: 0x06090d,
      roughness: 0.89,
    })
    for (const [finish, g] of j.build()) root.add(new T.Mesh(g, finish === 'stone' ? stone : materials[finish]))
    drawLocks = locks(root)
    ready = true
  }
  return {
    root,
    show(visible: boolean, time: number, game: GameState, dt: number) {
      if (visible && !ready) prepare()
      if (visible) {
        clock.value += dt
        for (const update of effects) update(clock.value)
        drawLocks?.(game, dt, time)
      }
      root.visible = visible
    },
  }
}
