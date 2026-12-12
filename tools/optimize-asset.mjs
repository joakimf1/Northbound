// Shrinks a Meshy (or other) GLB for the browser: textures resized and stored
// as WebP, unused data pruned, and optionally the mesh simplified and the
// whole model rescaled. Usage:
//   node tools/optimize-asset.mjs in.glb out.glb [--size 1024] [--quality 85]
//     [--triangles 60000] [--height 6.5] [--ground]
// --height scales the scene so its bounding box is that many metres tall;
// --ground stands it on y = 0, centred on X and Z.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import {
  dedup,
  getBounds,
  prune,
  simplify,
  textureCompress,
  weld,
} from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [input, output, ...rest] = process.argv.slice(2)
if (!input || !output) {
  console.error('usage: node tools/optimize-asset.mjs in.glb out.glb [options]')
  process.exit(1)
}
const option = (name, fallback) => {
  const i = rest.indexOf('--' + name)
  return i >= 0 ? Number(rest[i + 1]) : fallback
}
const size = option('size', 1024)
const quality = option('quality', 85)
const triangles = option('triangles', 0)
const height = option('height', 0)

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(input)
const count = () => {
  let n = 0
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const indices = p.getIndices()
      n += (indices ? indices.getCount() : p.getAttribute('POSITION').getCount()) / 3
    }
  return Math.round(n)
}
const before = count()
const transforms = [dedup()]
if (triangles && before > triangles) {
  await MeshoptSimplifier.ready
  transforms.push(
    weld(),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: triangles / before,
      error: 0.01,
    }),
  )
}
transforms.push(
  textureCompress({
    encoder: sharp,
    targetFormat: 'webp',
    resize: [size, size],
    quality,
  }),
  prune(),
)
await doc.transform(...transforms)
if (height) {
  const scene = doc.getRoot().listScenes()[0]
  const b = getBounds(scene)
  const scale = height / (b.max[1] - b.min[1])
  for (const node of scene.listChildren()) {
    const s = node.getScale()
    const t = node.getTranslation()
    node.setScale(s.map((v) => v * scale))
    node.setTranslation(t.map((v) => v * scale))
  }
  console.log('scaled by', scale.toFixed(3))
}
if (rest.includes('--ground')) {
  // Stand the model on y = 0, centred on X and Z.
  const scene = doc.getRoot().listScenes()[0]
  const b = getBounds(scene)
  const shift = [
    -(b.min[0] + b.max[0]) / 2,
    -b.min[1],
    -(b.min[2] + b.max[2]) / 2,
  ]
  for (const node of scene.listChildren()) {
    const t = node.getTranslation()
    node.setTranslation(t.map((v, i) => v + shift[i]))
  }
}
await io.write(output, doc)
const b = getBounds(doc.getRoot().listScenes()[0])
console.log(
  output,
  'triangles',
  before,
  '→',
  count(),
  'size',
  b.max.map((v, i) => (v - b.min[i]).toFixed(2)).join(' x '),
  'min y',
  b.min[1].toFixed(2),
)
