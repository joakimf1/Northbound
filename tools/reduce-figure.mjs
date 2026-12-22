// Step 1 of 3 for an unrigged Meshy figure (docs/ASSET_INTAKE.md, "Rigging a
// figure"): fewer triangles, most of them kept for the face.
//   node tools/reduce-figure.mjs figure source.glb out.glb [head] [body]
// The body is reduced first with the head locked, then the head with the body
// locked. An even reduction tears faces along their texture seams.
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
const inHead = (i) => position[i * 3 + 1] > chin
const count = (index, which) => {
  let c = 0
  for (let i = 0; i < index.length; i += 3) if (inHead(index[i]) === which) c++
  return c
}
// Within `limit` (part of the figure's size) loose scraps may go too. Never
// prune without a limit: that takes the whole figure.
function reduce(index, lockHead, triangles, limit = 1) {
  const lock = Uint8Array.from({ length: n }, (_, i) => Number(inHead(i) === lockHead))
  return MeshoptSimplifier.simplifyWithAttributes(
    index, position, 3, extra, 5, [1.5, 1.5, 0.3, 0.3, 0.3], lock, triangles * 3, limit, limit < 1 ? ['Prune'] : [],
  )[0]
}
const before = p.getIndices().getCount() / 3
let index = new Uint32Array(p.getIndices().getArray())
index = reduce(index, true, count(index, true) + Number(body), 0.012)
if (count(index, false) > body * 1.1) index = reduce(index, true, count(index, true) + Number(body))
index = reduce(index, false, count(index, false) + Math.min(count(index, true), Number(head)))
p.getIndices().setArray(index)
// Without this every unused vertex stays in the file.
compactPrimitive(p)
p.setAttribute('TANGENT', null)
const pictures = (slots, size) =>
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots, resize: [size, size], quality: 86 })
// Older Meshy exports carry an emissive picture that is only a copy.
for (const m of doc.getRoot().listMaterials()) m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0])
await doc.transform(
  prune(),
  pictures(/baseColor/, 2048), pictures(/normal/, 1024), pictures(/metallicRoughness/, 512),
)
await io.write(output, doc)
console.log(`${figure}: ${before} → ${index.length / 3} triangles (head ${count(index, true)}), ${(statSync(output).size / 1e6).toFixed(2)} MB`)
