// Builds the war gear: helmets, shields and the guards of arms and shins.
//
//   node tools/war-gear/build.mjs [--only name,name] [--to file.glb]
//
// writes public/assets/items/war-gear.glb, with one node for every item,
// named after its id. Everything is made here in code; only wood and leather
// come from CC0 scans by Poly Haven, which are fetched to a temporary folder.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker } from 'node:worker_threads'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, meshopt, prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { items, looks } from './items.mjs'

const option = (name) => { const i = process.argv.indexOf('--' + name); return i < 0 ? undefined : process.argv[i + 1] }
const to = option('to') ?? 'public/assets/items/war-gear.glb', only = option('only')?.split(',')
const names = Object.keys(items).filter((name) => !only || only.includes(name))

/** Work shared out to threads (work.mjs), the answers in the order asked. */
async function share(jobs) {
  const answers = []
  let next = 0
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, async () => {
    const worker = new Worker(new URL('./work.mjs', import.meta.url))
    const failed = new Promise((_, reject) => worker.once('error', reject))
    while (next < jobs.length) {
      const i = next++, answer = new Promise((resolve) => worker.once('message', resolve))
      worker.postMessage(jobs[i])
      answers[i] = await Promise.race([answer, failed])
    }
    await worker.terminate()
  }))
  return answers
}

const shapes = await share(names.map((shape) => ({ shape })))
const used = [...new Set(shapes.flatMap(({ parts }) => [...parts.keys()]))]
for (const name of used) if (!looks[name]) throw new Error('No material ' + name)
const drawn = [...new Set(used.map((name) => looks[name].of).filter(Boolean))]
const pictures = new Map((await share(drawn.map((picture) => ({ picture })))).map((picture, i) => [drawn[i], picture]))

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('war-gear')
doc.createExtension(EXTTextureWebP).setRequired(true)
const textures = new Map([...pictures].map(([name, picture]) => [name, Object.fromEntries(['colour', 'normal', 'orm'].map((kind) =>
  [kind, picture[kind] && doc.createTexture(`${name}_${kind}`).setImage(picture[kind]).setMimeType('image/webp')]))]))
const materials = new Map(used.map((name) => {
  const look = looks[name], m = doc.createMaterial(look.called ?? name).setDoubleSided(true)
  if (look.colour) m.setBaseColorFactor([...look.colour, 1])
  if (look.extras) m.setExtras(look.extras)
  if (look.cut) m.setAlphaMode('MASK').setAlphaCutoff(0.5)
  if (!look.of) return [name, m.setMetallicFactor(0).setRoughnessFactor(look.rough)]
  const { colour, normal, orm } = textures.get(look.of), { metal, rough, deep } = pictures.get(look.of)
  m.setBaseColorTexture(colour).setNormalTexture(normal).setNormalScale(deep)
  return [name, orm ? m.setMetallicRoughnessTexture(orm).setMetallicFactor(1).setRoughnessFactor(1) : m.setMetallicFactor(metal).setRoughnessFactor(rough)]
}))

for (const { name, extras, pair, triangles, parts } of shapes) {
  const mesh = doc.createMesh(name), node = doc.createNode(name)
  if (extras) node.setExtras(extras)
  for (const [stuff, part] of parts) {
    const array = (type, kind, data) => doc.createAccessor().setType(type).setArray(new kind(data)).setBuffer(buffer)
    // Rounded so that they pack well: a quarter of a thousandth of a picture and 85 shades.
    mesh.addPrimitive(doc.createPrimitive().setMaterial(materials.get(stuff))
      .setIndices(array('SCALAR', part.p.length > 65535 ? Uint32Array : Uint16Array, part.t))
      .setAttribute('POSITION', array('VEC3', Float32Array, part.p.flat())).setAttribute('NORMAL', array('VEC3', Float32Array, part.n.flat()))
      .setAttribute('TEXCOORD_0', array('VEC2', Float32Array, part.uv.flat().map((v) => Math.round(v * 4096) / 4096)))
      .setAttribute('COLOR_0', array('VEC3', Uint8Array, part.colour.flat().map((v) => Math.round(v * 85) * 3)).setNormalized(true)))
  }
  // The shapes hang below the node, which the game puts where the item belongs.
  // Of a pair the left one is made; the right one is its mirror image beside it.
  scene.addChild(node)
  if (!pair) node.addChild(doc.createNode(name + '_shape').setMesh(mesh))
  else for (const [side, k] of [['left', 1], ['right', -1]]) node.addChild(doc.createNode(`${name}_${side}`).setTranslation([k * pair, 0, 0])
    .addChild(doc.createNode(`${name}_${side}_shape`).setMesh(mesh).setScale([k, 1, 1])))
  console.log(name.padEnd(20), String(triangles).padStart(6), 'triangles:', [...parts].map(([stuff, part]) => stuff + ' ' + part.t.length / 3).join(', '))
}
await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
const file = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).writeBinary(doc)
writeFileSync(to, file)
console.log(doc.getRoot().listTextures().map((t) => `${t.getName()} ${t.getSize().join('x')} ${(t.getImage().length / 1024).toFixed(0)}`).join(', '), 'KB')
console.log(to, (file.length / 1024).toFixed(0) + ' KB')
