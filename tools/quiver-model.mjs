// Gives the quiver of tools/bow_model.py a round body of grained leather with
// a rolled mouth, sewn bands and a seam, in place of the ten-sided stand-in.
//
//   node tools/quiver-model.mjs public/assets/items/bow.glb
//
// Writes over the file; it can be run again. The arrows in it are drawn by
// src/character/quiver.ts.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import sharp from 'sharp'
import { BufferGeometry, Float32BufferAttribute } from 'three'

const file = process.argv[2]
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(file), root = doc.getRoot(), buffer = root.listBuffers()[0]
const body = root.listNodes().find((node) => node.getName() === 'quiver_body').getMesh()

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
function noise(x, y, z) {
  const [i, j, k] = [x, y, z].map(Math.floor), [a, b, c] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t))
  let sum = 0
  for (let n = 0; n < 8; n++) { const p = n & 1, q = (n >> 1) & 1, r = n >> 2; sum += hash(i + p, j + q, k + r) * (p ? a : 1 - a) * (q ? b : 1 - b) * (r ? c : 1 - c) }
  return sum
}
const cloud = (x, y, z, n = 4) => { let sum = 0, size = 0.5, all = 0; for (let i = 0; i < n; i++) { sum += size * noise(x, y, z); all += size; size /= 2; x = x * 2.03 + 5; y = y * 2.03 + 9; z = z * 2.03 + 3 } return sum / all }

// The leather, once round and from the foot to the mouth.
const s = 512, high = new Float32Array(s * s), colour = Buffer.alloc(s * s * 3), normal = Buffer.alloc(s * s * 3)
for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
  const a = (x / s) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), h = 1 - y / s
  // As fine along it as round it (0.56 m high, 6 cm from the middle), or it
  // looks like the grain of wood.
  const u = h * 9.4
  const grain = cloud(c * 15, u * 15, d * 15, 3), broad = cloud(c * 1.6, u * 1.6, d * 1.6 + 4), crease = Math.max(0, 1 - Math.abs(cloud(c * 5, u * 5, d * 5 + 9) - 0.5) * 22)
  high[y * s + x] = grain * 0.8 - crease * 0.3
  const wear = Math.min(1, Math.max(0, (broad - 0.42) * 2.4)), k = 0.86 + 0.2 * grain - 0.12 * crease
  const from = [84, 50, 30], to = [120, 77, 46]
  for (let j = 0; j < 3; j++) colour[(y * s + x) * 3 + j] = Math.min(255, (from[j] + (to[j] - from[j]) * wear) * k)
}
const at = (x, y) => high[Math.min(s - 1, Math.max(0, y)) * s + ((x + s) % s)]
for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
  const n = [(at(x - 1, y) - at(x + 1, y)) * 2.2, (at(x, y + 1) - at(x, y - 1)) * 2.2, 1], l = Math.hypot(...n)
  for (let j = 0; j < 3; j++) normal[(y * s + x) * 3 + j] = Math.round((n[j] / l) * 127 + 128)
}
const picture = async (data, name, quality) => doc.createTexture(name).setMimeType('image/webp').setImage(await sharp(data, { raw: { width: s, height: s, channels: 3 } }).webp({ quality }).toBuffer())
for (const old of root.listMaterials()) if (/^quiver_/.test(old.getName())) old.setName('old')
const leather = doc.createMaterial('quiver_leather').setRoughnessFactor(0.78).setMetallicFactor(0).setDoubleSided(true)
  .setBaseColorTexture(await picture(colour, 'quiver_leather', 78)).setNormalTexture(await picture(normal, 'quiver_leather_normal', 82))
const dark = doc.createMaterial('quiver_band').setBaseColorFactor([0.42, 0.36, 0.33, 1]).setRoughnessFactor(0.7).setMetallicFactor(0).setDoubleSided(true)
  .setBaseColorTexture(leather.getBaseColorTexture()).setNormalTexture(leather.getNormalTexture())
const thread = doc.createMaterial('quiver_thread').setBaseColorFactor([0.62, 0.5, 0.32, 1]).setRoughnessFactor(0.9).setMetallicFactor(0)

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Half the width at height y (0 at the foot, 0.56 at the mouth). */
const wide = (y) => 0.044 + 0.017 * step(0, 0.5, y) - 0.012 * step(0.02, 0, y)
const place = (y, a, out = 0) => { const r = wide(y) + out + 0.0016 * (noise(Math.cos(a) * 2, y * 14, Math.sin(a) * 2) - 0.5) * 2; return [r * Math.cos(a), y, r * 0.82 * Math.sin(a)] }
const parts = new Map([[leather, []], [dark, []], [thread, []]])
/** Rings of [height, out from the leather], each all the way round. */
function turned(rings, of, round = 44) {
  const position = [], uv = [], index = []
  for (const [y, out] of rings) for (let k = 0; k <= round; k++) { position.push(...place(Math.max(0, y), ((k % round) / round) * Math.PI * 2, out)); uv.push(k / round, 1 - y / 0.56) }
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < round; k++) { const a = i * (round + 1) + k, b = a + round + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2)).setIndex(index).computeVertexNormals()
  const n = g.getAttribute('normal')
  for (let i = 0; i < rings.length; i++) { const a = i * (round + 1), b = a + round, v = [0, 1, 2].map((c) => n.getComponent(a, c) + n.getComponent(b, c)), l = Math.hypot(...v) || 1; for (const e of [a, b]) n.setXYZ(e, v[0] / l, v[1] / l, v[2] / l) }
  parts.get(of).push(g)
}
const from = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
// Foot, outside, over the mouth and a hand's breadth down inside.
turned([[0.001, -0.0439], [0.0005, -0.02], [0.001, -0.006], [0.004, -0.001], ...from(0.012, 0.548, 26).map((y) => [y, 0]), [0.555, 0.0024], [0.5595, 0.0012], [0.561, -0.002], [0.558, -0.0045], [0.5, -0.0055], [0.4, -0.006], [0.38, -0.05]], leather)
for (const [y, h] of [[0.052, 0.034], [0.3, 0.026], [0.505, 0.036]]) turned([[y - h / 2, 0], [y - h / 2 + 0.0012, 0.0032], ...from(-0.8, 0.8, 3).map((t) => [y + (t * h) / 2, 0.0036]), [y + h / 2 - 0.0012, 0.0032], [y + h / 2, 0]], dark)
/** A stitch along (dy) or round (da) the quiver. */
function stitch(y, a, dy, da) {
  const position = [], index = [], sides = 4
  for (let i = 0; i <= 3; i++) {
    const t = i / 3 - 0.5, [x, h, z] = place(y + dy * t, a + da * t, 0.0036 * (y < 0.07 || Math.abs(y - 0.3) < 0.014 || y > 0.486 ? 1 : 0) + 0.0011 * Math.cos(t * Math.PI))
    const outward = [Math.cos(a), 0, Math.sin(a)], side = dy ? [-Math.sin(a), 0, Math.cos(a)] : [0, 1, 0]
    for (let k = 0; k < sides; k++) { const b = (k / sides) * Math.PI * 2, r = 0.00085 * Math.cos(t * Math.PI * 0.8); position.push(x + r * (outward[0] * Math.cos(b) + side[0] * Math.sin(b)), h + r * (outward[1] * Math.cos(b) + side[1] * Math.sin(b)), z + r * (outward[2] * Math.cos(b) + side[2] * Math.sin(b))) }
  }
  for (let i = 0; i < 3; i++) for (let k = 0; k < sides; k++) { const p = i * sides + k, q = i * sides + ((k + 1) % sides); index.push(p, p + sides, q, q, p + sides, q + sides) }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3)).setAttribute('uv', new Float32BufferAttribute(new Array((position.length / 3) * 2).fill(0), 2)).setIndex(index).computeVertexNormals()
  parts.get(thread).push(g)
}
for (let y = 0.08; y < 0.48; y += 0.013) if (Math.abs(y - 0.3) > 0.018) stitch(y, Math.PI * 0.32, 0.0085, 0)
for (const y of [0.04, 0.064, 0.4925, 0.5175]) for (let k = 0; k < 30; k++) stitch(y, (k / 30) * Math.PI * 2, 0, 0.13)

for (const old of body.listPrimitives()) { body.removePrimitive(old); old.dispose() }
for (const [material, all] of parts) {
  const position = [], normals = [], uv = [], index = []
  for (const g of all) { index.push(...Array.from(g.index.array, (i) => i + position.length / 3)); position.push(...g.getAttribute('position').array); normals.push(...g.getAttribute('normal').array); uv.push(...g.getAttribute('uv').array) }
  const add = (array, type) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  body.addPrimitive(doc.createPrimitive().setMaterial(material).setIndices(add(Uint16Array.from(index), 'SCALAR'))
    .setAttribute('POSITION', add(Float32Array.from(position), 'VEC3')).setAttribute('NORMAL', add(Float32Array.from(normals), 'VEC3')).setAttribute('TEXCOORD_0', add(Float32Array.from(uv), 'VEC2')))
}
await doc.transform(prune())
await io.write(file, doc)
console.log('quiver', body.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0), 'triangles')
