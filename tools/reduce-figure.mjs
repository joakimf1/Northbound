// Step 1 of 3 for an unrigged Meshy figure (docs/ASSET_INTAKE.md, "Rigging a
// figure"): fewer triangles, most of them kept for the face.
//   node tools/reduce-figure.mjs figure source.glb out.glb [head] [body]
// The body is reduced first with the head locked, then the head with the body
// locked. An even reduction tears faces along their texture seams. `hands` in
// the recipe is a number of triangles for the two hands together, for a figure
// whose hands are seen at work; an even reduction leaves them as mittens.
import { readFileSync, statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { compactPrimitive, prune, textureCompress } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [figure, input, output, head = 8000, body = 11000] = process.argv.slice(2)
const spec = JSON.parse(readFileSync(new URL('figures.json', import.meta.url)))[figure]
if (!spec || !output) throw new Error('usage: figure source.glb out.glb [head] [body]')
await MeshoptSimplifier.ready
MeshoptSimplifier.useExperimentalFeatures = true

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(input)
const p = doc.getRoot().listMeshes()[0].listPrimitives()[0]
const position = new Float32Array(p.getAttribute('POSITION').getArray())
const uv = p.getAttribute('TEXCOORD_0').getArray()
const normal = p.getAttribute('NORMAL').getArray()
const n = position.length / 3
const extra = new Float32Array(n * 5)
let low = Infinity
let high = -Infinity
for (let i = 0; i < n; i++) {
  extra.set([uv[i * 2], uv[i * 2 + 1], normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]], i * 5)
  low = Math.min(low, position[i * 3 + 1])
  high = Math.max(high, position[i * 3 + 1])
}
const chin = low + (high - low) * spec.chin
const metres = spec.height / (high - low)
const wrist = spec.joints.LeftHand, toTip = spec.joints.LeftHandEnd.map((v, k) => v - wrist[k])
const inHand = (i) => {
  const from = [Math.abs(position[i * 3]) * metres - wrist[0], (position[i * 3 + 1] - low) * metres - wrist[1], position[i * 3 + 2] * metres - wrist[2]]
  const along = from.reduce((sum, v, k) => sum + v * toTip[k], 0) / Math.hypot(...toTip) ** 2
  return along > -0.2 && Math.hypot(...from.map((v, k) => v - along * toTip[k])) < 0.12
}
const [BODY, HEAD, HANDS] = [0, 1, 2]
const region = Uint8Array.from({ length: n }, (_, i) => (position[i * 3 + 1] > chin ? HEAD : spec.hands && inHand(i) ? HANDS : BODY))
const count = (index, which) => {
  let c = 0
  for (let i = 0; i < index.length; i += 3) if (region[index[i]] === which) c++
  return c
}
// Within `limit` (part of the figure's size) loose scraps may go too. Never
// prune without a limit: that takes the whole figure.
function reduce(index, which, most, limit = 1) {
  const triangles = index.length / 3 - count(index, which) + Number(most)
  if (triangles * 3 >= index.length) return index
  const lock = region.map((r) => Number(r !== which))
  return MeshoptSimplifier.simplifyWithAttributes(
    index, position, 3, extra, 5, [1.5, 1.5, 0.3, 0.3, 0.3], lock, triangles * 3, limit, limit < 1 ? ['Prune'] : [],
  )[0]
}
const before = p.getIndices().getCount() / 3
let index = new Uint32Array(p.getIndices().getArray())
index = reduce(index, BODY, body, 0.012)
if (count(index, BODY) > body * 1.1) index = reduce(index, BODY, body)
index = reduce(index, HEAD, head)
if (spec.hands) index = reduce(index, HANDS, spec.hands)
p.getIndices().setArray(index)
// Without this every unused vertex stays in the file.
compactPrimitive(p)
p.setAttribute('TANGENT', null)
const pictures = (slots, size) =>
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots, resize: [size, size], quality: 86 })
// Older Meshy exports carry an emissive picture that is only a copy.
for (const m of doc.getRoot().listMaterials()) m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0])
// `smooth` (degrees) is for a figure whose triangles are shaded one by one: it
// rounds every edge blunter than that, across the texture's seams too.
if (spec.smooth) {
  const at = p.getAttribute('POSITION').getArray()
  const faces = p.getIndices().getArray()
  const key = (i) => [0, 1, 2].map((k) => Math.round(at[i * 3 + k] * 1e5)).join()
  const round = new Map()
  const facing = []
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at.slice(faces[f + k] * 3, faces[f + k] * 3 + 3))
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k])
    // Its length is twice the area, so large faces count for more.
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    facing.push(normal)
    for (let k = 0; k < 3; k++) {
      const corner = key(faces[f + k])
      if (!round.has(corner)) round.set(corner, [])
      round.get(corner).push(normal)
    }
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const least = Math.cos((spec.smooth * Math.PI) / 180)
  const sums = new Float32Array(at.length)
  for (let f = 0; f < faces.length; f++) {
    const own = facing[Math.floor(f / 3)]
    for (const other of round.get(key(faces[f])))
      if (dot(own, other) >= least * Math.sqrt(dot(own, own) * dot(other, other)))
        for (let k = 0; k < 3; k++) sums[faces[f] * 3 + k] += other[k]
  }
  for (let i = 0; i < sums.length; i += 3) {
    const size = Math.hypot(sums[i], sums[i + 1], sums[i + 2]) || 1
    for (let k = 0; k < 3; k++) sums[i + k] /= size
  }
  p.getAttribute('NORMAL').setArray(sums)
}
// `rounded` (times) is for a figure that comes with too few triangles: each is
// cut in four, and the new corners are lifted onto the curve that the normals
// at the ends of their edge describe.
for (let round = 0; round < (spec.rounded ?? 0); round++) {
  const names = ['POSITION', 'NORMAL', 'TEXCOORD_0']
  const [at, shade, map] = names.map((name) => Array.from(p.getAttribute(name).getArray()))
  const faces = Array.from(p.getIndices().getArray())
  const key = (i) => [0, 1, 2].map((k) => Math.round(at[i * 3 + k] * 1e5)).join()
  // One normal for every place, so that the texture's seams stay closed.
  const facing = new Map()
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at.slice(faces[f + k] * 3, faces[f + k] * 3 + 3))
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k])
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (let k = 0; k < 3; k++) {
      const sum = facing.get(key(faces[f + k])) ?? [0, 0, 0]
      facing.set(key(faces[f + k]), sum.map((w, i) => w + normal[i]))
    }
  }
  for (const [k, sum] of facing) facing.set(k, sum.map((v) => v / (Math.hypot(...sum) || 1)))
  const halves = new Map()
  const half = (i, j) => {
    const name = i < j ? `${i},${j}` : `${j},${i}`
    if (halves.has(name)) return halves.get(name)
    const [a, b] = [at.slice(i * 3, i * 3 + 3), at.slice(j * 3, j * 3 + 3)], [m, o] = [facing.get(key(i)), facing.get(key(j))]
    const edge = b.map((v, k) => v - a[k]), far = Math.hypot(...edge) || 1
    const [rise, fall] = [m, o].map((w) => w.reduce((sum, v, k) => sum + v * edge[k], 0))
    const lift = [0, 1, 2].map((k) => (fall * o[k] - rise * m[k]) / 8), by = Math.min(1, (0.14 * far) / (Math.hypot(...lift) || 1))
    const next = at.length / 3
    for (let k = 0; k < 3; k++) at.push((a[k] + b[k]) / 2 + lift[k] * by)
    const light = [0, 1, 2].map((k) => shade[i * 3 + k] + shade[j * 3 + k])
    shade.push(...light.map((v) => v / (Math.hypot(...light) || 1)))
    map.push((map[i * 2] + map[j * 2]) / 2, (map[i * 2 + 1] + map[j * 2 + 1]) / 2)
    halves.set(name, next)
    return next
  }
  const finer = []
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = faces.slice(f, f + 3), [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)]
    finer.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
  }
  index = new Uint32Array(finer)
  p.getIndices().setArray(index)
  names.forEach((name, i) => p.getAttribute(name).setArray(new Float32Array([at, shade, map][i])))
}
// `complexion` finds the skin by its share of red and green, and how far a
// pixel may stray from that, then tints it and lifts its shadows.
if (spec.complexion) {
  const { red, green, stray, tint, lift = 0 } = spec.complexion
  const picture = p.getMaterial().getBaseColorTexture()
  const { data, info } = await sharp(picture.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const linear = Float32Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  const coded = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055)
  const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
  for (let i = 0; i < data.length; i += 3) {
    const c = [linear[data[i]], linear[data[i + 1]], linear[data[i + 2]]]
    const sum = c[0] + c[1] + c[2] + 1e-5
    const light = 0.25 * c[0] + 0.65 * c[1] + 0.1 * c[2]
    const on = (1 - ramp(stray, stray * 1.8, Math.hypot(c[0] / sum - red, c[1] / sum - green))) * ramp(0.05, 0.1, light)
    const by = Math.max(1, 0.3 / light) ** lift
    if (on > 0) c.forEach((v, k) => { data[i + k] = coded(v * (1 + on * (tint[k] * by - 1))) })
  }
  picture.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png')
}
await doc.transform(
  prune(),
  pictures(/baseColor/, 2048), pictures(/normal/, 1024), pictures(/metallicRoughness/, 512),
)
await io.write(output, doc)
console.log(`${figure}: ${before} → ${index.length / 3} triangles, ${(statSync(output).size / 1e6).toFixed(2)} MB`)
