// Draws the birds: each part of bird-forms.ts as one instanced batch, with
// overlapping feathers in the shader and a colour of its own for every bird.
import * as T from 'three'
import { birds, joints } from './bird-forms.ts'
import { skinGeometry } from './beasts.ts'
import type { Skin, V } from './beast-form.ts'

function plumage(tinted = true) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${tinted ? 'attribute vec3 tint;' : 'const vec3 tint = vec3(1.);'} attribute vec3 comb, coat;
        varying vec3 vTint, vRest, vComb, vCoat;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = tint; vRest = position; vComb = comb; vCoat = coat;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTint, vRest, vComb, vCoat;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float pale = smoothstep(.3,.55,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)));
        diffuseColor.rgb *= mix(vec3(1.),vTint,pale);
        // Small body feathers, each overlapping the next like scales.
        vec3 lie = normalize(vComb+1e-5);
        // Counted round the body, or across a wing.
        float along = abs(lie.x)>.6 ? vRest.z*80. : atan(vRest.x,vRest.y+.02)*5.4;
        vec2 f = vec2(along,dot(vRest,lie)*62.);
        float row = floor(f.y); f.x += .5*mod(row,2.);
        float bow = fract(f.y)+.9*pow(fract(f.x)-.5,2.)*2.;
        float plume = vCoat.x*(1.-smoothstep(.25,.7,max(fwidth(f.x),fwidth(f.y))));
        float one = fract(sin(dot(vec2(floor(f.x),row),vec2(12.99,78.2)))*43758.5);
        diffuseColor.rgb *= 1.+plume*(.16*one-.05-.26*smoothstep(.72,1.05,bow));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.92,.24,vCoat.y);')
      .replace('#include <opaque_fragment>', `
        outgoingLight *= mix(vCoat.z,1.,.3);
        // Dark feathers shine blue and green along the edge.
        float rim = pow(1.-abs(dot(normalize(vViewPosition),normal)),2.5);
        float ink = 1.-smoothstep(.02,.12,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
        outgoingLight += rim*ink*vCoat.z*reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.004))*vec3(.018,.03,.05);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'northbound-plumage' + tinted
  return m
}

export class Batch {
  readonly mesh: T.InstancedMesh
  private readonly tints: T.InstancedBufferAttribute
  private used = 0

  constructor(skin: Skin, material: T.Material, count: number, shadows = true) {
    const geometry = skinGeometry(skin)
    geometry.deleteAttribute('skinIndex')
    geometry.deleteAttribute('skinWeight')
    this.tints = new T.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3)
    geometry.setAttribute('tint', this.tints)
    this.mesh = new T.InstancedMesh(geometry, material, count)
    this.mesh.castShadow = shadows
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.layers.set(1)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.count = 0
  }
  begin() {
    this.used = 0
  }
  add(matrix: T.Matrix4, tint?: T.Color) {
    const i = this.used++
    this.mesh.setMatrixAt(i, matrix)
    if (tint) this.tints.setXYZ(i, tint.r, tint.g, tint.b)
  }
  end() {
    this.mesh.count = this.used
    this.mesh.visible = this.used > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.tints.needsUpdate = true
  }
}

const q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1), at = new T.Vector3(), local = new T.Matrix4()
/** A part's matrix: `parent` moved to a joint and turned (pitch, yaw, roll). */
export function jointed(parent: T.Matrix4, joint: V, rx: number, ry = 0, rz = 0, out = new T.Matrix4()) {
  local.compose(at.set(...joint), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one)
  return out.multiplyMatrices(parent, local)
}

export interface Wings {
  /** 0 folded … 1 open. */
  open: number
  /** Beat clock in cycles and how hard it beats (0 glides). */
  beat: number
  flap: number
  look: number
  nod: number
}

/** A flock of ravens or gulls: `add` each bird between `begin` and `end`. */
export function flock(kind: 'raven' | 'gull', count: number, shadows = true) {
  const parts = birds[kind]()
  const material = plumage()
  const b = Object.fromEntries(Object.entries(parts).map(([k, s]) => [k, new Batch(s, material, count, shadows)])) as Record<keyof typeof parts, Batch>
  const all = Object.values(b)
  const root = new T.Group()
  for (const x of all) root.add(x.mesh)
  const m = new T.Matrix4(), arm = new T.Matrix4()
  const right = (v: V): V => [-v[0], v[1], v[2]]
  return {
    root,
    begin: () => all.forEach((x) => x.begin()),
    end: () => all.forEach((x) => x.end()),
    add(body: T.Matrix4, w: Wings) {
      b.body.add(body)
      b.head.add(jointed(body, joints.neck, w.nod, w.look, 0, m))
      if (w.open < 0.3) {
        b.folded.add(body)
        return
      }
      const phase = w.beat * Math.PI * 2
      // The hand trails the arm: it folds in on the way up.
      const lift = 0.12 + Math.sin(phase) * 0.78 * w.flap, trail = -0.1 + Math.sin(phase - 1.1) * 0.62 * w.flap
      const shut = 1 - w.open, tuck = Math.max(0, Math.cos(phase)) * 0.35 * w.flap
      for (const side of [1, -1]) {
        const [a, h] = side > 0 ? [b.armL, b.handL] : [b.armR, b.handR]
        jointed(body, side > 0 ? joints.shoulder : right(joints.shoulder), shut * 0.2 - 0.06, side * (shut * 1.0 - 0.1 - tuck * 0.35), side * lift, arm)
        a.add(arm)
        h.add(jointed(arm, side > 0 ? joints.wrist : right(joints.wrist), 0, side * (shut * 0.4 + tuck), side * trail, m))
      }
    },
  }
}

/** Hens and their cockerel. */
export function poultry(hens: number) {
  const material = plumage()
  const hen = birds.hen(), cock = birds.cock()
  const set = (parts: Record<string, Skin>, n: number) => ({ body: new Batch(parts.body!, material, n), head: new Batch(parts.head!, material, n), leg: new Batch(parts.leg!, material, n * 2) })
  const kinds = { hen: set(hen, hens), cock: set(cock, 1) }
  const all = Object.values(kinds).flatMap((k) => Object.values(k))
  const root = new T.Group()
  for (const x of all) root.add(x.mesh)
  const m = new T.Matrix4()
  return {
    root,
    begin: () => all.forEach((x) => x.begin()),
    end: () => all.forEach((x) => x.end()),
    add(kind: 'hen' | 'cock', body: T.Matrix4, tint: T.Color | undefined, neck: number, look: number, legs: readonly [number, number]) {
      const k = kinds[kind]
      k.body.add(body, tint)
      k.head.add(jointed(body, joints.henNeck, neck, look, 0, m), tint)
      joints.henHips.forEach((hip, i) => k.leg.add(jointed(body, hip, legs[i]!, 0, 0, m), tint))
    },
  }
}

/** One standing bird whose head can be turned. */
export function perched(kind: 'raven' | 'gull') {
  const parts = birds[kind](), material = plumage(false)
  const part = (s: Skin) => {
    const mesh = new T.Mesh(skinGeometry(s), material)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  const bird = new T.Group(), neck = part(parts.head)
  neck.position.set(...joints.neck)
  bird.add(part(parts.body), part(parts.folded), neck)
  return { bird, neck }
}
