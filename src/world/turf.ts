import * as T from 'three'
import { creek, hutDistance, n, pathDistance, radius, random, smooth, trail } from './cove.ts'
import { habitat, spring } from './ecology.ts'
import { reserved } from './hrafnfjord.ts'
import { sample } from './region.ts'
import { fallsLedge, routeDistance } from './routes.ts'
import { cleared } from './sites.ts'
import { vegetationWind } from './vegetation-wind.ts'

// Grass wherever the traveller goes: tufts of three painted cards on a
// jittered grid, built in 8 m patches around the viewer. Each tuft follows
// the slope it stands on and takes the colour of the ground below it.

export const patch = 8
const side = 17,
  perPatch = side * side
/** Pictures side by side in the texture. */
const kinds = { blades: 0, seeding: 1, herbs: 2, flowers: 3 } as const

export interface Tuft {
  size: number
  kind: number
  tone: T.Color
}

const lawn = new T.Color(0x5b6c49),
  straw = new T.Color(0xa09e68),
  tones = {
    shore: new T.Color(0x9a9458),
    alpine: new T.Color(0x8b8c5c),
    marsh: new T.Color(0x5e7246),
    grove: new T.Color(0x74814b),
    pine: new T.Color(0x60704b),
  }

/** The tuft that grows at a spot, if any. `r` is a random number for it. */
export function tuftAt(x: number, z: number, y: number, up: number, r: number): Tuft | undefined {
  if (y < 0.5 || y > 112 || up < 0.74) return
  if (z > 0 && z < spring + 10 && Math.abs(x - creek(z)) < 1.95 + 0.5 * r) return
  const home = Math.max(Math.abs(x), Math.abs(z)) <= radius
  // The pier's deck and the rock ledge over the falls are bare.
  if (Math.abs(x) < 1.7 && z < 4.6) return
  const { x: lx, z: lz, w, d, yaw } = fallsLedge
  if (Math.abs(x - lx) < 4 && Math.abs(z - lz) < 4) {
    const u = (x - lx) * Math.cos(yaw) - (z - lz) * Math.sin(yaw),
      v = (x - lx) * Math.sin(yaw) + (z - lz) * Math.cos(yaw)
    if (Math.abs(u) < w / 2 + 0.3 && Math.abs(v) < d / 2 + 0.3) return
  }
  // A ragged margin along paths, bare floors under roofs.
  const margin = 0.72 + 0.62 * r
  if (home) {
    if (cleared(x, z, 0.2) || pathDistance(x, z) < margin || hutDistance(x, z) < 0.12) return
  } else if (
    reserved(x, z) ||
    routeDistance(x, z) < margin + 0.2 ||
    (z > 0 && Math.abs(x - trail(z)) < margin + 0.35)
  )
    return
  const kind = habitat(x, z, y),
    lush = n(x * 0.075 + 31, z * 0.075),
    dry = n(x * 0.12, z * 0.14)
  // Thinner under spruces, on the shore and up on the fell.
  const thin = { shore: 0.45, alpine: 0.5, pine: 0.16, marsh: 0, grove: 0.04 }[kind]
  if (((r * 7.31) % 1) < thin * (home ? 0.5 : 1) - 0.3 * lush) return
  const village = home && x > -26 && x < 11 && z > 1 && z < 73
  const tone = new T.Color()
  if (home) tone.copy(lawn).lerp(straw, smooth(0.32 + dry + 0.25 * (r - 0.5)))
  else tone.copy(tones[kind]).lerp(straw, 0.4 * smooth(0.3 + dry))
  tone.multiplyScalar(0.86 + 0.3 * ((r * 3.7) % 1))
  const pick = (r * 13.7) % 1
  return {
    size:
      (0.6 + 0.45 * smooth(0.5 + lush) + 0.42 * ((r * 5.3) % 1)) *
      (village ? 0.74 : 1) *
      { shore: 0.85, alpine: 0.62, pine: 0.78, marsh: 1.35, grove: 1 }[kind],
    kind:
      pick < (lush > 0.12 ? 0.08 : 0.02)
        ? kinds.flowers
        : pick < 0.3
          ? kinds.herbs
          : pick < (village ? 0.36 : 0.55 + 0.5 * lush)
            ? kinds.seeding
            : kinds.blades,
    tone,
  }
}

/** Matrices, tones and kinds of one patch; missing tufts have no size. */
export function turfPatch(i: number, j: number) {
  const matrix = new Float32Array(perPatch * 16),
    tone = new Float32Array(perPatch * 3),
    kind = new Float32Array(perPatch)
  const x0 = i * patch,
    z0 = j * patch,
    row = patch + 1
  const heights = Float32Array.from({ length: row * row }, (_, k) =>
    sample(x0 + (k % row), z0 + Math.floor(k / row)),
  )
  const rng = random(i * 9173 + j * 283 + 77)
  for (let k = 0; k < perPatch; k++) {
    const u = (((k % side) + rng()) / side) * patch,
      v = ((Math.floor(k / side) + rng()) / side) * patch
    const turn = rng() * Math.PI * 2,
      r = rng()
    // The same two triangles per metre as the ground itself.
    const a = Math.min(patch - 1, Math.floor(u)),
      b = Math.min(patch - 1, Math.floor(v)),
      f = u - a,
      g = v - b
    const h = heights[b * row + a]!,
      hx = heights[b * row + a + 1]!,
      hz = heights[(b + 1) * row + a]!,
      hxz = heights[(b + 1) * row + a + 1]!
    const lower = f + g <= 1
    const sx = lower ? hx - h : hxz - hz,
      sz = lower ? hz - h : hxz - hx
    const y = lower ? h + f * sx + g * sz : hxz - (1 - f) * sx - (1 - g) * sz
    const tuft = tuftAt(x0 + u, z0 + v, y, 1 / Math.hypot(1, sx, sz), r)
    if (!tuft) continue
    const { size } = tuft,
      c = Math.cos(turn) * size,
      s = Math.sin(turn) * size
    // Sheared along the slope, so every card's foot lies on the ground.
    matrix.set(
      [c, c * sx - s * sz, -s, 0, 0, size, 0, 0, s, s * sx + c * sz, c, 0, x0 + u, y - 0.025, z0 + v, 1],
      k * 16,
    )
    tuft.tone.toArray(tone, k * 3)
    kind[k] = tuft.kind
  }
  return { matrix, tone, kind }
}

/** Four pictures of grass, near-grey so that the ground's tone decides. */
function cards() {
  const w = 512,
    h = 384
  const canvas = document.createElement('canvas')
  canvas.width = w * 4
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const rng = random(2207)
  const greens = ['#c3cc9e', '#dbe2b4', '#a7b588', '#eef0c6', '#b9c596', '#d3d0a0']
  function blade(x: number, tall: number, lean: number, wide: number, colour: string) {
    const X = x + lean,
      Y = h - tall,
      mx = x + lean * 0.28,
      my = h - tall * 0.62
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(x - wide, h)
    ctx.quadraticCurveTo(mx - wide * 0.8, my, X, Y)
    ctx.quadraticCurveTo(mx + wide * 0.8, my, x + wide, h)
    ctx.fill()
    return [X, Y] as const
  }
  for (let k = 0; k < 4; k++) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(k * w + 3, 0, w - 6, h)
    ctx.clip()
    ctx.translate(k * w, 0)
    const count = [84, 72, 58, 66][k]!
    for (let i = 0; i < count; i++) {
      const x = w * (0.05 + 0.9 * ((i + rng()) / count))
      // Lower toward the sides, so neighbouring tufts close into a sward.
      const middle = 1 - 0.75 * Math.abs(x / w - 0.5) - 1.6 * Math.max(0, Math.abs(x / w - 0.5) - 0.38)
      const tall = h * (0.28 + 0.44 * rng()) * middle * (k === 2 ? 0.72 : 1)
      blade(x, tall, (rng() - 0.5) * 130 + (x - w / 2) * 0.12, 2.8 + rng() * 3, greens[i % 6]!)
    }
    if (k === kinds.seeding)
      for (let i = 0; i < 15; i++) {
        const x = w * (0.18 + 0.64 * rng()),
          lean = (rng() - 0.5) * 120
        const [X, Y] = blade(x, h * (0.66 + 0.28 * rng()), lean, 2.1, '#b9b283')
        ctx.fillStyle = i % 3 ? '#c4b67f' : '#a98f63'
        for (let s = 0; s < 13; s++) {
          ctx.beginPath()
          const t = s / 13
          ctx.ellipse(
            X - lean * 0.17 * t + (s % 2 ? 4 : -4) * (0.4 + t),
            Y + 2 + s * 5,
            2.6, 5.6, (s % 2 ? -0.5 : 0.5) + lean * 0.003, 0, Math.PI * 2,
          )
          ctx.fill()
        }
      }
    if (k === kinds.herbs)
      for (let i = 0; i < 26; i++) {
        const x = w * (0.14 + 0.72 * rng()),
          tall = h * (0.12 + 0.34 * rng())
        const [X, Y] = blade(x, tall, (rng() - 0.5) * 60, 2.4, '#a9b98a')
        const petals = i % 3 === 0 ? 5 : 3,
          size = 11 + rng() * 13
        for (let s = 0; s < petals; s++) {
          const a = (s / petals) * Math.PI * 2 + rng()
          ctx.fillStyle = ['#b4c79b', '#d2ddb0', '#96ac7e'][s % 3]!
          ctx.beginPath()
          ctx.ellipse(X + Math.cos(a) * size, Y + Math.sin(a) * size * 0.55, size, size * 0.62, a, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    if (k === kinds.flowers)
      for (let i = 0; i < 9; i++) {
        const x = w * (0.1 + 0.8 * ((i + rng()) / 9))
        const [X, Y] = blade(x, h * (0.42 + 0.36 * rng()), (rng() - 0.5) * 80, 2, '#b9c596')
        const colour = ['#ffd94a', '#ffcf3a', '#b892ff', '#ff94bd'][i % 4]!
        for (let s = 0; s < 6; s++) {
          const a = (s / 6) * Math.PI * 2 + i
          ctx.fillStyle = colour
          ctx.beginPath()
          ctx.ellipse(X + Math.cos(a) * 9, Y + 8 + Math.sin(a) * 6, 8.5, 5, a, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = '#e09a2a'
        ctx.beginPath()
        ctx.ellipse(X, Y + 8, 4.5, 3.4, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function tuftShape() {
  const position: number[] = [],
    uv: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    index: number[] = []
  const wide = 0.54,
    tall = 0.46,
    lean = 0.1
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3,
      dx = Math.cos(a),
      dz = Math.sin(a)
    const base = position.length / 3
    for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      position.push(
        u * dx * wide - dz * (v - 0.35) * lean,
        v * tall,
        u * dz * wide + dx * (v - 0.35) * lean,
      )
      uv.push((u + 1) / 2, v)
      normal.push(-dz * 0.22 + u * dx * 0.12, 1, dx * 0.22 + u * dz * 0.12)
      // Little light reaches the foot of a tuft.
      const light = v ? 1.2 : 0.62
      color.push(light, light, light * 0.96)
    }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  return g
}

/** Bends like tall grass; vegetation-wind.ts also parts it around feet. */
export const grassFlex = 0.07

export function turf() {
  const viewer = { value: new T.Vector2() },
    extent = { value: 32 }
  const material = new T.MeshLambertMaterial({
    map: cards(),
    alphaTest: 0.36,
    side: T.DoubleSide,
    vertexColors: true,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { grassViewer: viewer, grassExtent: extent })
    shader.vertexShader =
      'attribute float kind; uniform vec2 grassViewer; uniform float grassExtent; varying float grassCoverage;\n' +
      shader.vertexShader
        .replace(
          '#include <uv_vertex>',
          '#include <uv_vertex>\n vMapUv.x = (vMapUv.x+kind)*.25;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           // Snow presses the grass down; flowers disappear under it.
           transformed.y *= 1.-cover.z*(kind>2.5 ? .93 : .58);
           grassCoverage = 1.-smoothstep(grassExtent-9.,grassExtent,length(instanceMatrix[3].xz-grassViewer));
           transformed.y *= .35+.65*grassCoverage;`,
        )
    shader.fragmentShader =
      'varying float grassCoverage;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec4 card = texture2D(map,vMapUv);
           card.rgb = min(card.rgb/max(card.a,.08),vec3(1.));
           // Thin blades would fade away in the smaller mip levels.
           vec2 texel = vMapUv*vec2(2048.,384.);
           float level = .5*log2(max(1.,max(dot(dFdx(texel),dFdx(texel)),dot(dFdy(texel),dFdy(texel)))));
           diffuseColor.a = card.a*(1.+.42*level);
           // Petals keep their own colour.
           float petal = smoothstep(.36,.5,max(abs(card.g-card.b),card.r-card.g));
           diffuseColor.rgb *= mix(card.rgb,card.rgb/max(vColor,vec3(.05)),petal*.9);`,
        )
        .replace(
          '#include <alphatest_fragment>',
          `#include <alphatest_fragment>
           if (grassCoverage < .999 &&
             fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) > grassCoverage) discard;`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal *= faceDirection;',
        )
  }
  vegetationWind(material, grassFlex, 'uv.y')
  const reach = 44 + patch * 0.71,
    slots = Math.ceil((Math.PI * (reach + patch * 0.71) ** 2) / patch ** 2)
  const mesh = new T.InstancedMesh(tuftShape(), material, slots * perPatch)
  mesh.name = 'turf'
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.count = 0
  mesh.instanceMatrix.array.fill(0)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(slots * perPatch * 3), 3)
  const kind = new T.InstancedBufferAttribute(new Float32Array(slots * perPatch), 1)
  mesh.geometry.setAttribute('kind', kind)
  // Too fine for the rippled water reflection.
  mesh.layers.set(1)

  const live = new Map<string, number>()
  let free: number[] = [],
    waiting: { key: string; i: number; j: number; d: number }[] = [],
    lastX = Infinity,
    lastZ = Infinity,
    lastExtent = 0
  for (let s = slots - 1; s >= 0; s--) free.push(s)
  function put(slot: number, data?: ReturnType<typeof turfPatch>) {
    for (const [attribute, values] of [
      [mesh.instanceMatrix, data?.matrix],
      [mesh.instanceColor!, data?.tone],
      [kind, data?.kind],
    ] as const) {
      const size = perPatch * attribute.itemSize
      if (values) attribute.array.set(values, slot * size)
      else attribute.array.fill(0, slot * size, (slot + 1) * size)
      attribute.addUpdateRange(slot * size, size)
      attribute.needsUpdate = true
    }
  }
  return {
    mesh,
    update(x: number, z: number, range: number) {
      viewer.value.set(x, z)
      extent.value = range
      if (Math.hypot(x - lastX, z - lastZ) > 1.5 || range !== lastExtent) {
        lastX = x
        lastZ = z
        lastExtent = range
        const near = range + patch * 0.71
        const wanted = new Map<string, (typeof waiting)[number]>()
        const span = Math.ceil(near / patch)
        for (let j = Math.floor(z / patch) - span; j <= Math.floor(z / patch) + span; j++)
          for (let i = Math.floor(x / patch) - span; i <= Math.floor(x / patch) + span; i++) {
            const d = Math.hypot(x - (i + 0.5) * patch, z - (j + 0.5) * patch)
            if (d < near) wanted.set(i + ',' + j, { key: i + ',' + j, i, j, d })
          }
        for (const [key, slot] of live)
          if (!wanted.has(key)) {
            live.delete(key)
            put(slot)
            free.push(slot)
          }
        // Lowest slots first, so the drawn count stays small.
        free.sort((a, b) => b - a)
        waiting = [...wanted.values()].filter((p) => !live.has(p.key)).sort((a, b) => b.d - a.d)
      }
      const start = performance.now()
      while (waiting.length && free.length && performance.now() - start < 2.5) {
        const { key, i, j } = waiting.pop()!
        const slot = free.pop()!
        live.set(key, slot)
        put(slot, turfPatch(i, j))
      }
      let last = 0
      for (const slot of live.values()) last = Math.max(last, slot + 1)
      mesh.count = last * perPatch
    },
  }
}
