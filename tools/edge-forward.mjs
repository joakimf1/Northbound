// One-off: turns a weapon a quarter about its length, so that its edge lies
// along z like every other weapon's (the game cuts with −z).
// Usage: node tools/edge-forward.mjs public/assets/items/spear.glb
// It does nothing to a weapon that already lies right.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'

const file = process.argv[2]
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(file)
await doc.transform(dequantize())
const parts = doc.getRoot().listNodes().flatMap((node) => {
  if (!node.getMesh()) return []
  if (node.getRotation().some((v, i) => Math.abs(v - (i === 3 ? 1 : 0)) > 1e-4)) throw new Error(node.getName() + ' is turned')
  return node.getMesh().listPrimitives()
})
let top = 0
const every = (use) => { for (const part of parts) { const at = part.getAttribute('POSITION'); for (let i = 0; i < at.getCount(); i++) use(at.getElement(i, [])) } }
every(([, y]) => { top = Math.max(top, y) })
let wide = 0, deep = 0
every(([x, y, z]) => { if (y > top * 0.6) { wide = Math.max(wide, Math.abs(x)); deep = Math.max(deep, Math.abs(z)) } })
if (wide <= deep) console.log('lies right already')
else {
  for (const attribute of new Set(parts.flatMap((part) => ['POSITION', 'NORMAL', 'TANGENT'].map((name) => part.getAttribute(name)).filter(Boolean)))) {
    for (let i = 0; i < attribute.getCount(); i++) {
      const [x, y, z, ...rest] = attribute.getElement(i, [])
      attribute.setElement(i, [z, y, -x, ...rest])
    }
  }
  await io.write(file, doc)
  console.log('turned', file)
}
