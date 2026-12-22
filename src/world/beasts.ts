// Draws the animals: one sculpted skin on a skeleton (beast-form.ts,
// beast-kinds.ts), posed by beast-pose.ts, with shells of fur close up.
import * as T from 'three'
import { type Skin } from './beast-form.ts'
import { beastKind, bones, parentOf, type BeastName, type Kind } from './beast-kinds.ts'
import { detail } from '../core/quality.ts'
import { gaits, pose, still, strideLength, type Pose, type Stance } from './beast-pose.ts'

// -------------------------------------------------------------- the workshop
// Skins are made in the background, a few milliseconds at a time.
type Level = 'near' | 'far'
const skins = new Map<string, T.BufferGeometry>()
const orders: { key: string; work: Generator<void, Skin> }[] = []
const ordered = new Set<string>()
let working = false
const waiting: (() => void)[] = []

export function skinGeometry(s: Skin) {
  const g = new T.BufferGeometry()
  const narrow = (a: Float32Array, unit: boolean) => {
    const out = unit ? new Int8Array(a.length) : new Uint8Array(a.length)
    for (let i = 0; i < a.length; i++) out[i] = Math.round(a[i]! * (unit ? 127 : 255))
    return out
  }
  g.setAttribute('position', new T.BufferAttribute(s.position, 3))
  g.setAttribute('normal', new T.BufferAttribute(narrow(s.normal, true), 3, true))
  g.setAttribute('comb', new T.BufferAttribute(narrow(s.comb, true), 3, true))
  g.setAttribute('color', new T.BufferAttribute(s.color, 3))
  g.setAttribute('coat', new T.BufferAttribute(s.coat, 3))
  g.setAttribute('skinIndex', new T.BufferAttribute(s.joints, 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(s.weights, 4))
  g.setIndex(new T.BufferAttribute(s.position.length / 3 < 65536 ? new Uint16Array(s.index) : s.index, 1))
  return g
}
function order(name: BeastName, level: Level) {
  const key = name + ':' + level
  const ready = skins.get(key)
  if (ready) return ready
  if (!ordered.has(key)) {
    ordered.add(key)
    // Far skins first: they are quick and stand in for the near ones.
    const job = { key, work: beastKind(name).making(level === 'far') }
    if (level === 'far') orders.unshift(job)
    else orders.push(job)
    if (!working) {
      working = true
      setTimeout(work, 0)
    }
  }
  return undefined
}
function work() {
  const until = performance.now() + 5
  while (orders.length && performance.now() < until) {
    const job = orders[0]!
    const { done, value } = job.work.next()
    if (!done) continue
    skins.set(job.key, skinGeometry(value))
    orders.splice(orders.indexOf(job), 1)
  }
  if (orders.length) setTimeout(work, 8)
  else {
    working = false
    for (const go of waiting.splice(0)) go()
  }
}
/** Resolves once every ordered skin is made. */
export const beastsReady = () => (working ? new Promise<void>((go) => waiting.push(go)) : Promise.resolve())

// ------------------------------------------------------------------ the coat
let strandMap: T.DataTexture | undefined
/** Tiling hair: R height of the strand here, G its tone, B soft clumps. */
function strands() {
  if (strandMap) return strandMap
  const size = 256, data = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size), tone = new Float32Array(size * size)
  let seed = 9173
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const n = 46
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      const x = ((a + 0.15 + rnd() * 0.7) / n) * size, y = ((b + 0.15 + rnd() * 0.7) / n) * size
      const h = 0.42 + 0.58 * rnd(), c = rnd(), r = 2.1 + rnd() * 1.5
      for (let i = -4; i <= 4; i++)
        for (let k = -4; k <= 4; k++) {
          const px = Math.floor(x) + i, py = Math.floor(y) + k
          const d = Math.hypot(px + 0.5 - x, py + 0.5 - y) / r
          if (d >= 1) continue
          const o = ((py + size) % size) * size + ((px + size) % size)
          const v = h * (1 - d * d)
          if (v > height[o]!) {
            height[o] = v
            tone[o] = c
          }
        }
    }
  // Clumps: rounded tufts of uneven size, tiling at the edges.
  const clump = new Float32Array(size * size)
  for (const [cells, weight] of [[7, 0.5], [13, 0.3], [23, 0.2]] as const) {
    const grid = Array.from({ length: cells * cells }, rnd)
    const cell = (a: number, b: number) => grid[(b % cells) * cells + (a % cells)]!
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cells, v = (y / size) * cells, a = Math.floor(u), b = Math.floor(v)
        const fu = u - a, fv = v - b, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv)
        const top = cell(a, b) + (cell(a + 1, b) - cell(a, b)) * su, low = cell(a, b + 1) + (cell(a + 1, b + 1) - cell(a, b + 1)) * su
        clump[y * size + x]! += weight * (top + (low - top) * sv)
      }
  }
  for (let o = 0; o < size * size; o++)
    data.set([height[o]! * 255, tone[o]! * 255, Math.max(0, Math.min(1, (clump[o]! - 0.5) * 1.6 + 0.5)) * 255, 255], o * 4)
  strandMap = new T.DataTexture(data, size, size)
  strandMap.wrapS = strandMap.wrapT = T.RepeatWrapping
  strandMap.magFilter = T.LinearFilter
  strandMap.minFilter = T.LinearMipmapLinearFilter
  strandMap.generateMipmaps = true
  strandMap.anisotropy = 4
  strandMap.needsUpdate = true
  return strandMap
}

export interface Coat {
  /** Colours near-white wool; 1,1,1 leaves the coat alone. */
  tint: { value: T.Color }
  /** 0 summer coat … 1 white winter coat. */
  winter: { value: number }
}

function coatMaterial(kind: Kind, coat: Coat, shell: boolean, layers = { value: 1 }) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  // Hair is finer on small animals.
  const scale = 1 / Math.max(0.055, Math.min(0.2, kind.fore[0][1] * 0.22))
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { strands: { value: strands() }, tint: coat.tint, winter: coat.winter, grain: { value: scale }, layers })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 comb;
        attribute vec3 coat;
        ${shell ? 'attribute float shell;\n uniform float layers;\n varying float vShell;' : ''}
        varying vec3 vRest, vRestNormal, vCoat, vComb;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vRest = position; vRestNormal = normal; vCoat = coat;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${shell ? `// The tips are drawn first and hide much of what is under them.
        vShell = 1.-shell/layers;
        transformed += (normal*vShell*.72 + comb*(vShell*vShell*.6+.2*vShell))*coat.x*.85;` : ''}`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        vec3 lying = comb;
        #ifdef USE_SKINNING
          lying = vec4(skinMatrix*vec4(lying,0.)).xyz;
        #endif
        vComb = normalMatrix*lying;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D strands;
        uniform vec3 tint;
        uniform float winter, grain;
        ${shell ? 'varying float vShell;' : ''}
        varying vec3 vRest, vRestNormal, vCoat, vComb;
        // Project along the axis the skin faces most.
        vec4 hairs(float k){
          vec3 a = abs(vRestNormal);
          vec2 uv = a.x>a.y && a.x>a.z ? vRest.zy : a.y>a.z ? vRest.xz : vRest.xy;
          return texture2D(strands,uv*k);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float pale = smoothstep(.45,.7,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)));
        diffuseColor.rgb *= mix(vec3(1.),tint,pale);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.78,.79,.8),winter*step(vCoat.y,.05)*smoothstep(.001,.0035,vCoat.x));
        vec4 hair = hairs(grain), tuft = hairs(grain*.31);
        float furred = smoothstep(.0008,.006,vCoat.x);
        ${shell ? `
          float tall = hair.r*(.72+.5*tuft.b);
          if (vCoat.x<.0035 || tall < vShell) discard;
          diffuseColor.rgb *= (.5+.68*vShell)*(.8+.4*hair.g)*(.88+.24*tuft.b);
        ` : `
          diffuseColor.rgb *= mix(1.,(.74+.36*hair.r)*(.86+.28*tuft.b)*(.92+.16*hair.g),furred);
        `}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(.96,.2,vCoat.y);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        // Tufts part the coat; strands catch the light one by one.
        normal = normalize(normal + normalize(vComb+1e-5)*((tuft.b-.5)*.5+(hair.r-.4)*.35)*furred);`)
      .replace('#include <opaque_fragment>', `
        float sky = vCoat.z;
        outgoingLight *= mix(sky,1.,.25);
        // Light through the tips along the outline.
        float edge = pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        outgoingLight += edge*furred*sky*.3*diffuseColor.rgb*(reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.02)));
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'northbound-coat' + (shell ? '-shell' : '')
  return m
}

/** The fur's layers as instances of the far skin; `instanceCount` is set for
 * each animal as it is drawn. */
const most = 18
const furs = new Map<BeastName, T.InstancedBufferGeometry>()
function fur(name: BeastName, far: T.BufferGeometry) {
  let g = furs.get(name)
  if (g) return g
  g = new T.InstancedBufferGeometry()
  g.instanceCount = most
  g.setIndex(far.index)
  for (const key of Object.keys(far.attributes)) g.setAttribute(key, far.attributes[key]!)
  g.setAttribute('shell', new T.InstancedBufferAttribute(Float32Array.from({ length: most }, (_, i) => i + 0.4), 1))
  furs.set(name, g)
  return g
}

// ----------------------------------------------------------------- one beast
export interface Beast {
  root: T.Group
  kind: Kind
  coat: Coat
  /** Puts it at rest or in motion. `distance` from the viewer picks detail. */
  update(stance: Stance, distance: number): void
  /** Advances the gait by the ground covered; returns the cycle. */
  stride(metres: number, speed: number): number
  readonly pose: Pose
}

const shellRange = 13, nearRange = 17

export function beast(name: BeastName, seed = 0): Beast {
  const kind = beastKind(name)
  const root = new T.Group()
  const coat: Coat = { tint: { value: new T.Color(1, 1, 1) }, winter: { value: 0 } }
  const rig = bones.map((b) => {
    const bone = new T.Bone()
    bone.name = b
    bone.rotation.order = 'YXZ'
    return bone
  })
  const rest = bones.map((b, i) => {
    const p = kind.joints[b], q = parentOf[i]! < 0 ? [0, 0, 0] : kind.joints[bones[parentOf[i]!]!]
    const at = new T.Vector3(p[0] - q[0]!, p[1] - q[1]!, p[2] - q[2]!)
    rig[i]!.position.copy(at)
    if (parentOf[i]! >= 0) rig[parentOf[i]!]!.add(rig[i]!)
    return at
  })
  root.add(rig[0]!)
  const inverses = bones.map((b) => new T.Matrix4().makeTranslation(-kind.joints[b][0], -kind.joints[b][1], -kind.joints[b][2]))
  const skeleton = new T.Skeleton(rig, inverses)
  const size = Math.max(kind.joints.head[1], -kind.joints.tail3[2]) * 1.15
  const bounds = new T.Sphere(new T.Vector3(0, kind.joints.spine[1] * 0.9, 0), size)
  const mesh = (g: T.BufferGeometry, m: T.Material, shadow: boolean) => {
    const o = new T.SkinnedMesh(g, m)
    o.bind(skeleton, new T.Matrix4())
    o.boundingSphere = bounds
    o.castShadow = shadow
    o.receiveShadow = true
    o.layers.set(1)
    root.add(o)
    return o
  }
  let far: T.SkinnedMesh | undefined, near: T.SkinnedMesh | undefined, shells: T.SkinnedMesh | undefined
  let skin: T.Material | undefined
  const layers = { value: 1 }
  const state = pose(kind, still({ seed }))
  let cycle = (seed * 0.37) % 1
  return {
    root, kind, coat,
    get pose() { return state },
    stride(metres, speed) {
      cycle = (cycle + metres / strideLength(kind, speed)) % 1
      return cycle
    },
    update(stance, distance) {
      const base = order(name, 'far')
      if (!base) return
      if (!far) {
        skin = coatMaterial(kind, coat, false)
        far = mesh(base, skin, true)
      }
      const fine = detail.fur > 0 && distance < nearRange * detail.value
      const close = fine ? order(name, 'near') : undefined
      if (close && !near) near = mesh(close, skin!, true)
      if (near) near.visible = fine
      far.visible = !near?.visible
      // Fewer layers of fur, thicker each, the farther away it stands.
      layers.value = Math.round(Math.min(most, detail.fur * T.MathUtils.clamp(1.25 - distance / 9.5, 0.3, 1)))
      const furred = distance < shellRange && layers.value > 1
      if (furred && !shells) {
        const g = fur(name, base)
        shells = mesh(g, coatMaterial(kind, coat, true, layers), false)
        shells.renderOrder = -0.5
        shells.onBeforeRender = () => { g.instanceCount = layers.value }
      }
      if (shells) shells.visible = furred

      pose(kind, stance, state)
      for (let i = 0; i < rig.length; i++) {
        rig[i]!.rotation.set(state.turn[i * 3]!, state.turn[i * 3 + 1]!, state.turn[i * 3 + 2]!)
      }
      rig[0]!.position.set(state.root[0], state.root[1], 0)
      const back = bones.indexOf('pelvis')
      rig[back]!.position.copy(rest[back]!)
      rig[back]!.position.y += state.carry[0]
      rig[back]!.position.z += state.carry[1]
    },
  }
}
export { gaits, still, type Stance }
