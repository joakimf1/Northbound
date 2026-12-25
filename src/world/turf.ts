import * as T from 'three'
import { leafShadow } from '../core/shadow-filter.ts'
import { creek, hutDistance, n, pathDistance, radius, random, smooth, trail } from './cove.ts'
import { fellCover, habitat, spring } from './ecology.ts'
import { reserved } from './hrafnfjord.ts'
import { builtOver, wornGround } from './outpost-ground.ts'
import { sample } from './region.ts'
import { fallsLedge, routeDistance } from './routes.ts'
import { cleared } from './sites.ts'
import { barer } from './soil.ts'
import { edgewiseShader, vegetationWind } from './vegetation-wind.ts'

// Grass wherever the traveller goes: tufts of small painted cards on a
// jittered grid, built in 8 m patches around the viewer. Each tuft follows
// the slope it stands on and takes the colour of the ground below it.

export const patch = 8
const side = 17,
  perPatch = side * side
/** Every other tuft and two cards in five fade out over these metres, while
 * the rest fill the gaps; patches past them hold only what is left. */
const thinning = [7, 11.5] as const
const sparse = Math.ceil(perPatch / 2)
/** Pictures side by side in the texture. */
const kinds = { blades: 0, seeding: 1, herbs: 2, flowers: 3, heath: 4 } as const,
  pictures = 5

export interface Tuft {
  size: number
  kind: number
  tone: T.Color
}

const lawn = new T.Color(0x5b6c49),
  straw = new T.Color(0xa09e68),
  tones = {
    shore: new T.Color(0x9a9458),
    alpine: new T.Color(0x8d8557),
    marsh: new T.Color(0x5e7246),
    grove: new T.Color(0x74814b),
    pine: new T.Color(0x60704b),
  },
  heather = new T.Color(0x776e4c)

/** The tuft that grows at a spot, if any. `r` is a random number for it. */
export function tuftAt(x: number, z: number, y: number, up: number, r: number): Tuft | undefined {
  if (y < 0.5 || y > 138 || up < 0.74 + barer(y)) return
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
    (reserved(x, z) && (builtOver(x, z) || wornGround(x, z) > 0.25 + 0.4 * r)) ||
    routeDistance(x, z) < margin + 0.2 ||
    (z > 0 && Math.abs(x - trail(z)) < margin + 0.35)
  )
    return
  const kind = habitat(x, z, y),
    lush = n(x * 0.075 + 31, z * 0.075),
    dry = n(x * 0.12, z * 0.14)
  // Thinner under spruces and on the shore; in patches up on the fell.
  const cover = kind === 'alpine' ? fellCover(x, z) : 1
  const thin = { shore: 0.45, alpine: 1.05 - 0.95 * cover, pine: 0.16, marsh: 0, grove: 0.04 }[kind]
  if (((r * 7.31) % 1) < thin * (home ? 0.5 : 1) - 0.3 * lush) return
  // Goats and sheep keep it short round the houses.
  const village = home ? x > -26 && x < 11 && z > 1 && z < 73 : reserved(x, z)
  const tone = new T.Color()
  if (home) tone.copy(lawn).lerp(straw, smooth(0.32 + dry + 0.25 * (r - 0.5)))
  else tone.copy(tones[kind]).lerp(straw, 0.4 * smooth(0.3 + dry))
  tone.multiplyScalar(0.86 + 0.3 * ((r * 3.7) % 1))
  const pick = (r * 13.7) % 1
  // Its low cushions would hang from a steep slope.
  if (kind === 'alpine' && up > 0.88 && pick > 0.04 && pick < 0.04 + 0.7 * cover)
    return { size: 0.62 + 0.3 * smooth(0.5 + lush) + 0.3 * ((r * 5.3) % 1), kind: kinds.heath, tone: tone.lerp(heather, 0.8) }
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

/** The land the grass grows on, and what grows where. */
export interface Lawn {
  height(x: number, z: number): number
  tuft: typeof tuftAt
}
const fjordLawn: Lawn = { height: sample, tuft: tuftAt }

/** Matrices, tones and kinds of one patch; missing tufts have no size. The
 * tufts that thin out at a distance have 4 added to their kind. */
export function turfPatch(i: number, j: number, lawn = fjordLawn) {
  const matrix = new Float32Array(perPatch * 16),
    tone = new Float32Array(perPatch * 3),
    kind = new Float32Array(perPatch)
  const x0 = i * patch,
    z0 = j * patch,
    row = patch + 1
  const heights = Float32Array.from({ length: row * row }, (_, k) =>
    lawn.height(x0 + (k % row), z0 + Math.floor(k / row)),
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
    const tuft = lawn.tuft(x0 + u, z0 + v, y, 1 / Math.hypot(1, sx, sz), r)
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
    // The odd ones make room at a distance (see `thinning`).
    kind[k] = tuft.kind + (k % 2) * pictures
  }
  return { matrix, tone, kind }
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
  encoded = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

/**
 * Weighs each pixel's colour by its coverage, in linear light. The smaller
 * copies of a picture mix neighbours, and only then does colour over coverage
 * give the blades back without a pale rim.
 */
export function weigh(pixels: Uint8ClampedArray) {
  for (let i = 0; i < pixels.length; i += 4) {
    const cover = pixels[i + 3]! / 255
    if (cover === 1) continue
    for (let c = i; c < i + 3; c++) pixels[c] = 255 * encoded(linear(pixels[c]! / 255) * cover)
  }
  return pixels
}

/** Pictures of grass and heath, near-grey so that the ground's tone decides. */
function cards() {
  const w = 512,
    h = 384
  const canvas = document.createElement('canvas')
  canvas.width = w * pictures
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const rng = random(2207)
  const greens = ['#c3cc9e', '#dbe2b4', '#a7b588', '#eef0c6', '#b9c596', '#d3d0a0']
  function blade(x: number, tall: number, lean: number, wide: number, colour: string) {
    // No two come out of the ground at one height: the foot is no line.
    const foot = h - 34 * rng() ** 1.5
    const X = x + lean,
      Y = h - tall,
      mx = x + lean * 0.28,
      my = h - tall * 0.62
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(x - wide * 0.7, foot)
    ctx.quadraticCurveTo(mx - wide * 0.8, my, X, Y)
    ctx.quadraticCurveTo(mx + wide * 0.8, my, x + wide * 0.7, foot)
    ctx.fill()
    return [X, Y] as const
  }
  for (let k = 0; k < pictures; k++) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(k * w + 3, 0, w - 6, h)
    ctx.clip()
    ctx.translate(k * w, 0)
    const count = [84, 72, 58, 66, 0][k]!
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
    // Ling: a cushion of wiry twigs with small leaves, and bells on the tips
    // of some. Its cards show it whole, so its sides and its foot are ragged.
    if (k === kinds.heath)
      for (let i = 0; i < 120; i++) {
        const out = 2 * ((i * 0.618) % 1) - 1,
          high = Math.sqrt(1 - out * out * 0.94),
          x = w * (0.5 + 0.4 * out + 0.03 * (rng() - 0.5)),
          foot = h - h * (0.02 + 0.13 * out * out + 0.1 * rng() ** 2),
          tall = h * (0.12 + 0.4 * rng() ** 0.7) * high,
          lean = 62 * out + (rng() - 0.5) * 70,
          top = foot - tall
        ctx.strokeStyle = '#94866f'
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.moveTo(x, foot)
        ctx.quadraticCurveTo(x + lean * 0.2, foot - tall * 0.62, x + lean, top)
        ctx.stroke()
        for (let s = 0; s < 14; s++) {
          const t = 0.1 + (0.9 * s) / 13,
            bell = i % 3 === 0 && t > 0.56,
            side = s % 2 ? 1 : -1
          ctx.fillStyle = bell ? ['#b83fa0', '#ad389a', '#cb63b2'][s % 3]! : ['#a8a383', '#949672', '#bba98a', '#9f9b78'][(s + i) % 4]!
          ctx.beginPath()
          ctx.ellipse(
            2 * t * (1 - t) * lean * 0.2 + t * t * lean + x + side * 4.2,
            (1 - t) ** 2 * foot + 2 * t * (1 - t) * (foot - tall * 0.62) + t * t * top,
            bell ? 3.9 : 2.9, bell ? 4.5 : 6.2, side * 0.7, 0, Math.PI * 2,
          )
          ctx.fill()
        }
      }
    ctx.restore()
  }
  const map = new T.DataTexture(weigh(ctx.getImageData(0, 0, w * pictures, h).data), w * pictures, h)
  map.flipY = true
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

/** The cards of a tuft: which way each faces, how far out and aside it stands,
 * and the part of the picture on it, some of them mirrored. Few and wide, or
 * crossed in the middle, they drew lines and stars for whoever looks down. */
const stand = [
  { turn: 0.35, out: -0.02, aside: 0.06, from: 0.2, to: 0.8 },
  { turn: 2.5, out: 0.11, aside: -0.13, from: 0, to: 0.56 },
  { turn: 4.5, out: 0.08, aside: 0.15, from: 1, to: 0.44 },
  { turn: 1.35, out: 0.2, aside: 0.12, from: 0.62, to: 0.06 },
  { turn: 5.6, out: 0.17, aside: -0.12, from: 0.4, to: 0.95 },
] as const

/** Those cards in one shape; past the first three they are `extra` and may go.
 * Heath is a `cushion`: each card shows its whole picture (the first number)
 * and stands nearer the middle (by the other two), so that no gap shows. */
function tuftShape(count: 3 | 5) {
  const position: number[] = [],
    uv: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    extra: number[] = [],
    cushion: number[] = [],
    index: number[] = []
  const wide = 0.33,
    tall = 0.46,
    lean = 0.19
  stand.slice(0, count).forEach(({ turn, out, aside, from, to }, k) => {
    const dx = Math.cos(turn),
      dz = Math.sin(turn)
    const base = position.length / 3
    for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      // Blades lean out from the middle of their tuft.
      const along = u * wide + aside, off = out + v * lean
      position.push(along * dx - off * dz, v * tall, along * dz + off * dx)
      uv.push(u < 0 ? from : to, v)
      normal.push(-dz * 0.22 + u * dx * 0.12, 1, dx * 0.22 + u * dz * 0.12)
      // Little light reaches the foot of a tuft.
      const light = v ? 1.2 : 0.62
      color.push(light, light, light * 0.96)
      extra.push(k > 2 ? 1 : 0)
      cushion.push(u < 0 === from < to ? 0 : 1, 0.36 * off * dz, -0.36 * off * dx)
    }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setAttribute('extra', new T.Float32BufferAttribute(extra, 1))
  g.setAttribute('cushion', new T.Float32BufferAttribute(cushion, 3))
  g.setIndex(index)
  return g
}

/** Bends like tall grass; vegetation-wind.ts also parts it around feet. */
export const grassFlex = 0.07

const viewer = { value: new T.Vector2() },
  extent = { value: 32 }
/** Where grass is drawn: round whom, and to how many metres. */
export { viewer as grassViewer, extent as grassExtent }
let grass: T.MeshLambertMaterial | undefined

/** The one grass material, for meadows and turf roofs alike. */
function sward() {
  if (grass) return grass
  const material = new T.MeshLambertMaterial({
    map: cards(),
    alphaTest: 0.36,
    side: T.DoubleSide,
    vertexColors: true,
  })
  leafShadow(material)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { grassViewer: viewer, grassExtent: extent })
    shader.vertexShader =
      'attribute float kind, extra; attribute vec3 cushion; uniform vec2 grassViewer; uniform float grassExtent; varying float grassCoverage;\n' +
      shader.vertexShader
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
           // The upper part of most pictures is empty: leave it out.
           float picture = mod(kind,${pictures}.);
           float crop = picture<.5 ? .75 : picture<1.5 ? 1. : picture<2.5 ? .58 : picture<3.5 ? .84 : .6;
           vMapUv = vec2(((picture>3.5 ? cushion.x : vMapUv.x)+picture)/${pictures}.,vMapUv.y*crop);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           transformed.y *= crop;
           if (picture>3.5) transformed.xz += cushion.yz;
           // Snow buries most of the grass; here and there the tips of a tuft
           // stick out.
           float buried = fract(dot(instanceMatrix[3].xz,vec2(7.13,3.77)));
           transformed *= 1.-cover.z*(abs(picture-3.)<.5 || buried>.26 ? 1. : .16);
           transformed.y -= .15*cover.z;
           float off = length(instanceMatrix[3].xz-grassViewer);
           float thin = smoothstep(${thinning[0].toFixed(1)},${thinning[1].toFixed(1)},off);
           // The second set of kinds are the tufts that go.
           transformed.y *= kind>${pictures - 1}.5 ? 1.-thin : (1.-thin*extra)*(1.+.08*thin);
           transformed.xz *= 1.+.3*thin;
           grassCoverage = 1.-smoothstep(grassExtent-9.,grassExtent,off);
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
           vec2 texel = vMapUv*vec2(${512 * pictures}.,384.);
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
             fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) > grassCoverage) discard;
           ${edgewiseShader}`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal *= faceDirection;',
        )
  }
  vegetationWind(material, grassFlex, 'uv.y*crop')
  return (grass = material)
}

/** Grass on roofs: `spots` with the way up and the colour of the turf there. */
export function roofTurf(spots: readonly { at: T.Vector3; up: T.Vector3; tone: T.Color }[], size = 0.62) {
  const shape = tuftShape(3), rng = random(911)
  const mesh = new T.InstancedMesh(shape, sward(), spots.length)
  const kind = new Float32Array(spots.length)
  const pose = new T.Matrix4(), turn = new T.Quaternion(), spin = new T.Quaternion(),
    scale = new T.Vector3(), y = new T.Vector3(0, 1, 0), tilt = new T.Vector3()
  spots.forEach(({ at, up, tone }, i) => {
    // Grass grows toward the sky more than square to the slope.
    turn.setFromUnitVectors(y, tilt.copy(up).lerp(y, 0.55).normalize())
    turn.multiply(spin.setFromAxisAngle(y, rng() * Math.PI * 2))
    const s = size * (0.7 + 0.6 * rng())
    mesh.setMatrixAt(i, pose.compose(at, turn, scale.set(s, s * (0.75 + 0.5 * rng()), s)))
    mesh.setColorAt(i, tone.clone().multiplyScalar(1.15 + 0.35 * rng()))
    const pick = rng()
    kind[i] = pick < 0.09 ? kinds.flowers : pick < 0.4 ? kinds.seeding : pick < 0.55 ? kinds.herbs : kinds.blades
  })
  shape.setAttribute('kind', new T.InstancedBufferAttribute(kind, 1))
  mesh.name = 'roof grass'
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  mesh.layers.set(1)
  return mesh
}

export function turf(lawn = fjordLawn) {
  const material = sward()
  const group = new T.Group()
  group.name = 'turf'
  const corner = patch * 0.71

  // Every patch is a mesh of its own, so that the renderer leaves out those
  // behind the viewer and draws the nearest first: tall grass hides most of
  // the grass past it. Meshes are kept and used again.
  function field(shape: T.BufferGeometry, per: number) {
    const free: T.InstancedMesh[] = []
    function make() {
      const geometry = new T.BufferGeometry().setIndex(shape.index)
      for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute)
      geometry.setAttribute('kind', new T.InstancedBufferAttribute(new Float32Array(per), 1))
      const mesh = new T.InstancedMesh(geometry, material, per)
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(per * 3), 3)
      mesh.boundingSphere = new T.Sphere()
      mesh.renderOrder = 1
      mesh.receiveShadow = true
      // Too fine for the rippled water reflection.
      mesh.layers.set(1)
      group.add(mesh)
      return mesh
    }
    return {
      take(blades: Blades, x: number, z: number): T.InstancedMesh {
        const mesh = free.pop() ?? make()
        this.fill(mesh, blades, x, z)
        return mesh
      },
      /** The nearest tufts first: up close each one hides several. */
      fill(mesh: T.InstancedMesh, { matrix, tone, kind }: Blades, x: number, z: number) {
        const attributes = [mesh.instanceMatrix, mesh.instanceColor!, mesh.geometry.getAttribute('kind') as T.InstancedBufferAttribute] as const
        // Bare spots have no size; leave them out.
        const box = new T.Box3(), at = new T.Vector3()
        const grown = [...kind.keys()].filter((k) => matrix[k * 16 + 5])
        const off = Float32Array.from(kind, (_, k) => (matrix[k * 16 + 12]! - x) ** 2 + (matrix[k * 16 + 14]! - z) ** 2)
        grown.sort((a, b) => off[a]! - off[b]!)
        let count = 0
        for (const k of grown) {
          ;[matrix, tone, kind].forEach((values, a) => {
            const { array, itemSize } = attributes[a]!
            array.set(values.subarray(k * itemSize, (k + 1) * itemSize), count * itemSize)
          })
          box.expandByPoint(at.fromArray(matrix, k * 16 + 12))
          count++
        }
        for (const attribute of attributes) {
          attribute.clearUpdateRanges()
          attribute.addUpdateRange(0, count * attribute.itemSize)
          attribute.needsUpdate = true
        }
        // A tuft is up to a metre tall and leans out over its patch.
        box.expandByScalar(1).getBoundingSphere(mesh.boundingSphere!)
        mesh.count = count
        mesh.visible = count > 0
      },
      drop(mesh: T.InstancedMesh) {
        mesh.visible = false
        free.push(mesh)
      },
    }
  }
  type Blades = ReturnType<typeof turfPatch>
  /** The half of a patch that is seen from afar. */
  function sparser({ matrix, tone, kind }: Blades): Blades {
    const out = { matrix: new Float32Array(sparse * 16), tone: new Float32Array(sparse * 3), kind: new Float32Array(sparse) }
    for (let i = 0; i < sparse; i++) {
      const k = i * 2
      out.matrix.set(matrix.subarray(k * 16, k * 16 + 16), i * 16)
      out.tone.set(tone.subarray(k * 3, k * 3 + 3), i * 3)
      out.kind[i] = kind[k]!
    }
    return out
  }
  // A patch is dense until its nearest corner is past the thinning.
  const dense = thinning[1] + corner + 1.6
  const fields = [field(tuftShape(5), perPatch), field(tuftShape(3), sparse)] as const

  const live = new Map<string, { data: Blades; level: 0 | 1; mesh: T.InstancedMesh; x: number; z: number }>()
  /** The lens, a few metres behind the traveller. */
  const lens = { x: 0, z: 0 }
  let waiting: { key: string; i: number; j: number; d: number }[] = [],
    lastX = Infinity,
    lastZ = Infinity,
    lastExtent = 0
  const show = (i: number, j: number, data: Blades, level: 0 | 1) => ({
    data,
    level,
    mesh: fields[level].take(level ? sparser(data) : data, lens.x, lens.z),
    x: (i + 0.5) * patch,
    z: (j + 0.5) * patch,
  })
  return {
    group,
    /** Sorts the grass around the lens anew once that has moved. */
    look(x: number, z: number) {
      if (Math.hypot(x - lens.x, z - lens.z) < 1) return
      Object.assign(lens, { x, z })
      for (const { data, level, mesh, x: X, z: Z } of live.values())
        if (!level && Math.hypot(X - x, Z - z) < patch * 1.6) fields[0].fill(mesh, data, x, z)
    },
    update(x: number, z: number, range: number) {
      viewer.value.set(x, z)
      extent.value = range
      if (Math.hypot(x - lastX, z - lastZ) > 1.5 || range !== lastExtent) {
        lastX = x
        lastZ = z
        lastExtent = range
        const near = range + corner
        const wanted = new Map<string, (typeof waiting)[number]>()
        const span = Math.ceil(near / patch)
        for (let j = Math.floor(z / patch) - span; j <= Math.floor(z / patch) + span; j++)
          for (let i = Math.floor(x / patch) - span; i <= Math.floor(x / patch) + span; i++) {
            const d = Math.hypot(x - (i + 0.5) * patch, z - (j + 0.5) * patch)
            if (d < near) wanted.set(i + ',' + j, { key: i + ',' + j, i, j, d })
          }
        const moving: (() => void)[] = []
        for (const [key, { data, level, mesh }] of live) {
          const spot = wanted.get(key), next = spot && spot.d > dense ? 1 : 0
          if (spot && next === level) continue
          fields[level].drop(mesh)
          live.delete(key)
          if (spot) moving.push(() => live.set(key, show(spot.i, spot.j, data, next)))
        }
        for (const move of moving) move()
        waiting = [...wanted.values()].filter((p) => !live.has(p.key)).sort((a, b) => b.d - a.d)
      }
      const start = performance.now()
      while (waiting.length && performance.now() - start < 2.5) {
        const { key, i, j } = waiting.pop()!
        const d = Math.hypot(lastX - (i + 0.5) * patch, lastZ - (j + 0.5) * patch)
        live.set(key, show(i, j, turfPatch(i, j, lawn), d > dense ? 1 : 0))
      }
    },
  }
}
