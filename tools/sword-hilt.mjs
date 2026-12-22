// One-off: gives public/assets/items/sword.glb the measures of a sword of the
// tenth century. As modelled its guard was 23 cm wide and 5 cm thick and its
// pommel 10 cm, too big to hang at a hip or to lie in a hand. It also lay a
// quarter turn from every other weapon, so it struck with the flat of the
// blade: the game has the edge at −z.
// Usage: node tools/sword-hilt.mjs   (does nothing the second time)
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import { Matrix4, Vector3 } from 'three'

const file = 'public/assets/items/sword.glb'
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(file)
await doc.transform(dequantize())
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** How wide and how thick it becomes at the height `y` along the sword. */
const measure = (y) => {
  if (y > 0.125) return [0.86, 0.86]
  if (y > 0.045) return [0.5, 0.52]
  if (y < -0.055) return [0.6, 0.62]
  // The grip swells a little toward its middle.
  return [0.8 - 0.08 * smooth(0, 0.06, Math.abs(y + 0.005)), 0.66 - 0.05 * smooth(0, 0.06, Math.abs(y + 0.005))]
}
let widest = 0
const work = []
for (const node of doc.getRoot().listNodes()) {
  if (!node.getMesh()) continue
  const world = new Matrix4().fromArray(node.getWorldMatrix()), back = world.clone().invert()
  for (const part of node.getMesh().listPrimitives()) {
    const at = part.getAttribute('POSITION'), turned = part.getAttribute('NORMAL')
    const places = [], normals = [], p = new Vector3(), n = new Vector3()
    // One measure for a piece of metal, so that a guard keeps its form.
    const all = Array.from({ length: at.getCount() }, (_, i) => new Vector3(...at.getElement(i, [])).applyMatrix4(world))
    const low = Math.min(...all.map((q) => q.y)), high = Math.max(...all.map((q) => q.y))
    const whole = high - low < 0.09 ? measure((low + high) / 2) : undefined
    all.forEach((q, i) => {
      widest = Math.max(widest, Math.abs(q.x))
      const [wide, thick] = whole ?? measure(q.y)
      p.set(q.z * thick, q.y, -q.x * wide).applyMatrix4(back)
      places.push(...p.toArray())
      if (!turned) return
      n.fromArray(turned.getElement(i, [])).transformDirection(world)
      n.set(n.z / thick, n.y, -n.x / wide).normalize().transformDirection(back)
      normals.push(...n.toArray())
    })
    work.push(() => { at.setArray(new Float32Array(places)); turned?.setArray(new Float32Array(normals)) })
  }
}
if (widest < 0.1) console.log('already done')
else {
  for (const change of work) change()
  await io.write(file, doc)
  console.log('guard was', (widest * 200).toFixed(1), 'cm wide')
}
