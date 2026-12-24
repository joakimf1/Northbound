// The running and standing water of Westreach: the Foss River from Swan Water
// to the bay, the fall over the scarp, and the warm springs in the moss.
import * as T from 'three'
import { n, random, smooth } from '../world/cove.ts'
import { day } from '../world/daylight.ts'
import { waterMap } from '../world/water-maps.ts'
import { streamWater } from '../world/watercourse.ts'
import { windStrength } from '../world/weather.ts'
import type { Ground } from './ground.ts'
import { falls, lake, mouth, outlet, pool, river, riverHalf, riverLevel, springs } from './land.ts'

interface Point {
  x: number
  y: number
  z: number
  /** See streamWater: from the middle, depth, drop per metre, impact. */
  flow: readonly [number, number, number, number]
  broken: number
}
/** A surface of rows and columns of points. */
function surfaceOf(rows: readonly (readonly Point[])[], material: T.Material) {
  const wide = rows[0]!.length, position: number[] = [], flow: number[] = [], broken: number[] = [], index: number[] = []
  rows.forEach((row, j) => row.forEach((p, i) => {
    position.push(p.x, p.y, p.z)
    flow.push(...p.flow)
    broken.push(p.broken)
    const a = j * wide + i, b = a - wide
    if (i && j) index.push(b - 1, a - 1, b, b, a - 1, a)
  }))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('flow', new T.Float32BufferAttribute(flow, 4))
  geometry.setAttribute('broken', new T.Float32BufferAttribute(broken, 1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

/** Boulders that stand in the current: the wood of the map knows them too. */
export const boulders = (() => {
  const rng = random(4431), out: { x: number; z: number; size: number }[] = []
  for (let z = outlet + 12; z < mouth - 6; z += 3 + rng() * 6) {
    if (Math.abs(z - falls.z) < 9 || Math.hypot(river(z) - pool.x, z - pool.z) < pool.r + 3) continue
    out.push({ x: river(z) + (rng() - 0.5) * 1.5 * riverHalf(z), z, size: 0.25 + 0.5 * rng() ** 1.6 })
  }
  return out
})()
function wake(x: number, z: number) {
  let most = 0
  for (const b of boulders) {
    const below = z - b.z
    if (below < -1.2 || below > 5) continue
    const off = Math.abs(x - b.x)
    const cushion = 1 - smooth((Math.hypot(off, below) - b.size * 0.7) / (b.size + 0.4))
    const trail = below > 0 ? (1 - smooth((Math.abs(off - b.size * (0.6 + below * 0.2)) - 0.1) / 0.4)) * (1 - below / 5) : 0
    most = Math.max(most, cushion, trail * 0.8)
  }
  return most
}

function reach(ground: Ground, from: number, to: number, material: T.Material, step = 0.75) {
  const rows: Point[][] = [], across = 14
  for (let k = 0, count = Math.ceil((to - from) / step); k <= count; k++) {
    const z = from + ((to - from) * k) / count, level = riverLevel(z), drop = Math.max(0, riverLevel(z - 0.5) - riverLevel(z + 0.5))
    const inPool = Math.max(0, 1 - Math.abs(z - pool.z) / pool.r), half = Math.max(riverHalf(z) + 1.6, z > falls.z ? Math.sqrt(inPool) * (pool.r + 1) : 0)
    // White where the fall comes down.
    const landing = z > falls.z ? 1 - smooth((z - falls.z - 4.5) / 7) : 0
    rows.push(Array.from({ length: across + 1 }, (_, i) => {
      const off = (i / across - 0.5) * 2 * half, x = river(z) + off, bed = ground.at(x, z), edge = i === 0 || i === across
      const near = 1 - smooth((Math.abs(off) - 3) / 4)
      return { x, y: edge ? Math.min(level, Math.max(level - 0.8, bed - 0.05)) : level, z, flow: [off, level - bed, drop, landing * near], broken: wake(x, z) }
    }))
  }
  return surfaceOf(rows, material)
}

/** Water that stands still in a hollow. */
function still(ground: Ground, x0: number, z0: number, half: readonly [number, number], level: number, step: number, material: T.Material, within = Infinity) {
  const cols = Math.ceil((half[0] * 2) / step), rows = Math.ceil((half[1] * 2) / step)
  return surfaceOf(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => {
    const x = x0 - half[0] + (i * half[0] * 2) / cols, z = z0 - half[1] + (j * half[1] * 2) / rows, bed = ground.at(x, z)
    // Past its rim the sheet dips under the ground, which may fall away there.
    return { x, y: bed - 0.4 > level || Math.hypot(x - x0, z - z0) > within ? bed - 0.4 : level, z, flow: [2.2 + 0.4 * n(x * 0.1, z * 0.1), level - bed, 0, 0] as const, broken: 0 }
  })), material)
}

/** Sheets that leave the brink level and fall free, one behind another. */
function curtain(time: T.IUniform<number>) {
  const height = falls.top - falls.foot + 0.4, seconds = Math.sqrt((2 * height) / 9.81)
  const position: number[] = [], sheet: number[] = [], normals: number[] = [], index: number[] = []
  const w = 22, h = 34, layers = 4
  for (let layer = 0; layer < layers; layer++) {
    const throwOut = [3.4, 4.6, 5.6, 6.4][layer]!, broad = [3.5, 3.2, 2.7, 1.9][layer]!, base = position.length / 3
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        const t = (j / h) ** 1.15, u = (i / w) * 2 - 1
        const half = broad * (0.78 + 0.5 * t), z = falls.z - 1.6 + (throwOut + 1.6) * t
        const fold = 0.26 * Math.sin(u * 7 + layer * 2.2 + 3 * t) + 0.16 * Math.sin(u * 17 + layer)
        position.push(falls.x + u * half + 0.12 * Math.sin(9 * t + layer * 2 + u * 4), falls.top + 0.05 - height * t * t, z + fold * (0.2 + t))
        const drop = new T.Vector3(u * 0.5 + fold, 2 * height * t * 0.12 + 0.3, 1).normalize()
        normals.push(drop.x, drop.y, drop.z)
        sheet.push(u, t, layer)
        if (i && j) {
          const a = base + j * (w + 1) + i, b = a - w - 1
          index.push(b - 1, a - 1, b, b, a - 1, a)
        }
      }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('sheet', new T.Float32BufferAttribute(sheet, 3))
  geometry.setIndex(index)
  const material = new T.MeshLambertMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { waterMap: { value: waterMap() }, flowTime: time })
    shader.vertexShader = 'attribute vec3 sheet; varying vec3 drop;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n drop = sheet;')
    shader.fragmentShader = 'varying vec3 drop; uniform sampler2D waterMap; uniform float flowTime;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', `
          // The pattern belongs to the falling water, not to the rock behind.
          float born = flowTime-drop.y*${seconds.toFixed(3)}+drop.z*3.7;
          float side = drop.x*1.25+drop.z*.31;
          vec4 broad = texture2D(waterMap,vec2(side*.33,born*.13));
          vec4 cord = texture2D(waterMap,vec2(side*.95+.10*broad.a,born*.19));
          vec4 fine = texture2D(waterMap,vec2(side*2.9+.08*cord.a,born*.61));
          // Glassy at the lip, torn into white threads, a veil at the foot.
          float torn = smoothstep(.01,.16,drop.y);
          float body = .40*broad.a+.38*cord.a+.22*fine.a;
          float white = smoothstep(.24,.80,body+.34*fine.b*torn);
          float ragged = .34+.42*broad.a+.24*cord.a+.10*fine.b;
          float rim = 1.-smoothstep(ragged-.16,min(1.,ragged+.06),abs(drop.x));
          float holes = smoothstep(mix(.08,.34,torn)+.06*drop.z,mix(.34,.62,torn)+.05*drop.z,body+.2*fine.b);
          diffuseColor.rgb = mix(vec3(.10,.19,.20),vec3(.80,.85,.87),mix(.3,1.,torn)*white);
          diffuseColor.a = rim*holes*(.92-.14*drop.z)*(1.-.5*smoothstep(.84,1.,drop.y));`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          normal = normalize(vNormal*faceDirection+(viewMatrix*vec4((cord.r-.5)*1.5+(fine.r-.5)*.8,(fine.g-.5)*.5,0.,0.)).xyz);`)
  }
  material.customProgramCacheKey = () => 'westreach-foss'
  const mesh = new T.Mesh(geometry, material)
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  return mesh
}

/** Soft puffs that rise, spread and thin out: spray under the fall, and
 * steam over the springs. One draw for all of them. */
export interface Vapour {
  x: number
  y: number
  z: number
  /** Metres it starts within, its size, how fast it rises and how long it lasts. */
  spread: number
  size: number
  rise: number
  life: number
  dense: number
  count: number
  /** Grey wood smoke instead of white water. */
  smoke?: boolean
}
export function vapours(time: T.IUniform<number>, sources: readonly Vapour[], reach = 150) {
  const rng = random(887), position: number[] = [], shape: number[] = [], life: number[] = []
  for (const s of sources)
    for (let i = 0; i < s.count; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * s.spread
      position.push(s.x + Math.cos(a) * r, s.y, s.z + Math.sin(a) * r)
      shape.push(s.size * (0.7 + 0.6 * rng()), s.rise * (0.7 + 0.6 * rng()), s.dense, rng())
      life.push(s.life * (0.75 + 0.5 * rng()), s.smoke ? 1 : 0)
    }
  const geometry = new T.InstancedBufferGeometry()
  const card = new T.PlaneGeometry(1, 1)
  geometry.index = card.index
  geometry.setAttribute('position', card.getAttribute('position'))
  geometry.setAttribute('uv', card.getAttribute('uv'))
  geometry.setAttribute('from', new T.InstancedBufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('shape', new T.InstancedBufferAttribute(new Float32Array(shape), 4))
  geometry.setAttribute('span', new T.InstancedBufferAttribute(new Float32Array(life), 2))
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time, day, windStrength, puffs: { value: waterMap() }, reach: { value: reach } },
    vertexShader: `
      attribute vec3 from; attribute vec4 shape; attribute vec2 span;
      uniform float time, windStrength, reach;
      varying vec2 at; varying float alpha, seed, wood, up;
      void main(){
        seed = shape.w; wood = span.y;
        float age = fract(time/span.x+shape.w), t = age*span.x;
        vec3 p = from;
        p.y += shape.y*t*(1.-.32*age);
        // A great cloud is carried off faster than a wisp.
        float carried = max(1.,shape.x*.13);
        float eddy = mix(.5,.5*age,wood);
        p.x += ((.34+.46*windStrength)*t*(.5+.6*age) + eddy*sin(seed*40.+t*.7))*carried;
        p.z += ((.16+.24*windStrength)*t*(.5+.6*age) + eddy*cos(seed*31.+t*.6))*carried;
        vec4 mv = viewMatrix*vec4(p,1.);
        float turn = seed*6.3+t*.12, c = cos(turn), s = sin(turn);
        at = uv;
        mv.xy += mat2(c,s,-s,c)*position.xy*shape.x*(.55+1.5*age);
        // Nothing shows a hard edge where it meets the water or the roof.
        up = dot(vec3(viewMatrix[1]), mv.xyz-viewMatrix[3].xyz)-from.y;
        alpha = shape.z*smoothstep(0.,.18,age)*(1.-smoothstep(.45,1.,age))
          *(1.-smoothstep(reach*.6,reach,-mv.z))*smoothstep(.6,5.,-mv.z);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform sampler2D puffs; uniform float day, time;
      varying vec2 at; varying float alpha, seed, wood, up;
      void main(){
        vec2 d = at*2.-1.;
        float round = 1.-smoothstep(.05,1.,dot(d,d));
        float wisps = texture2D(puffs, at*.31+vec2(seed,seed*3.+time*.01)).a;
        float a = alpha*round*smoothstep(.3,1.05,wisps*.95+round*.35)*smoothstep(-.35,1.1,up+1.2*wood);
        vec3 tone = mix(mix(vec3(.60,.67,.74),vec3(.80,.84,.88),wisps),vec3(.40,.39,.38)*(.7+.5*wisps),wood);
        gl_FragColor = vec4(tone*(.05+.95*day), a);
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.layers.set(1)
  return mesh
}

export function waters(time: T.IUniform<number>, ground: Ground) {
  const root = new T.Group()
  root.name = 'westreach:waters'
  // Open to the low sun, unlike the stream at home: its glints are held back.
  const glint = 2.5
  const running = streamWater(time, { toward: 1, wide: 3.6, glint })
  const quiet = streamWater(time, { toward: 1, wide: 0.3, pace: 0.35, body: '.020,.056,.066', murk: 0.8, glint })
  const warm = streamWater(time, { toward: 1, wide: 0.3, pace: 0.25, body: '.085,.25,.27', murk: 1.6, glint })
  root.add(
    reach(ground, outlet - 6, falls.z - 0.1, running),
    reach(ground, falls.z + 1.5, mouth + 1.5, running),
    still(ground, lake.x, lake.z, [106, 62], lake.level, 4, quiet),
    ...springs.map((s) => still(ground, s.x, s.z, [s.r + 1.2, s.r + 1.2], s.level, 0.4, warm, s.r + 0.6)),
    curtain(time),
    vapours(time, [
      { x: falls.x, y: falls.foot + 0.6, z: falls.z + 5.5, spread: 3.6, size: 4.6, rise: 1.7, life: 5.2, dense: 0.24, count: 46 },
      { x: pool.x, y: falls.foot + 0.3, z: pool.z + 2, spread: 7, size: 6.5, rise: 0.5, life: 8, dense: 0.11, count: 26 },
      ...springs.map((s) => ({ x: s.x, y: s.level + 0.2, z: s.z, spread: s.r * 0.8, size: 2.1, rise: 0.75, life: 5.5, dense: 0.2, count: Math.round(14 * s.r) })),
    ], 260),
  )
  return {
    root,
    /** Metres to the nearest water that can be heard, for the sound of it. */
    loud(x: number, z: number) {
      const fall = Math.max(0, 1 - Math.hypot(x - falls.x, z - falls.z - 5) / 95)
      const run = z > outlet && z < mouth ? 1 - smooth((Math.abs(x - river(z)) - 3) / 16) : 0
      return Math.max(Math.min(1, fall * 1.4), run * 0.75)
    },
  }
}
