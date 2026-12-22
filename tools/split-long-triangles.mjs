// Splits the triangles of a skinned figure that reach across a joint. A
// reduced mesh can have one from the shoulder to the wrist: when the elbow
// bends, it cuts straight through the arm. Its new corners get the skin
// weights between those of the ends, so the cloth bends with the limb.
//
//   node tools/split-long-triangles.mjs figure.glb [more.glb ...]
//
// Writes over the files. Reads and keeps meshopt packing and quantization.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { Matrix4, Vector3 } from 'three'

/** Metres, and the share of the skin weights that must differ along an edge. */
const longest = 0.07, differs = 0.25

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

for (const file of process.argv.slice(2)) {
  const doc = await io.read(file)
  let before = 0, after = 0
  for (const node of doc.getRoot().listNodes()) {
    const skin = node.getSkin(), mesh = node.getMesh()
    if (!skin || !mesh) continue
    // Any joint takes the mesh's own units to metres in the rest pose.
    const joint = skin.listJoints()[0]
    const toWorld = new Matrix4().fromArray(joint.getWorldMatrix())
      .multiply(new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(0, new Array(16))))
    for (const primitive of mesh.listPrimitives()) {
      const read = (name) => {
        const from = primitive.getAttribute(name)
        return Array.from({ length: from.getCount() }, (_, i) => from.getElement(i, []))
      }
      const names = primitive.listSemantics()
      const data = Object.fromEntries(names.map((name) => [name, read(name)]))
      const { POSITION, JOINTS_0, WEIGHTS_0 } = data
      const place = (i) => new Vector3(...POSITION[i].slice(0, 3)).applyMatrix4(toWorld)
      const weights = (i) => {
        const all = new Map()
        JOINTS_0[i].forEach((j, k) => WEIGHTS_0[i][k] && all.set(j, (all.get(j) ?? 0) + WEIGHTS_0[i][k]))
        return all
      }
      const middles = new Map()
      /** The corner in the middle of an edge that has to be split. */
      function middle(a, b) {
        const key = a < b ? a + ',' + b : b + ',' + a
        if (middles.has(key)) return middles.get(key)
        const wa = weights(a), wb = weights(b)
        const joints = [...new Set([...wa.keys(), ...wb.keys()])]
        const apart = joints.reduce((sum, j) => sum + Math.abs((wa.get(j) ?? 0) - (wb.get(j) ?? 0)), 0) / 2
        let made
        if (apart > differs && place(a).distanceTo(place(b)) > longest) {
          made = POSITION.length
          for (const name of names) {
            if (name === 'JOINTS_0' || name === 'WEIGHTS_0') continue
            const v = data[name][a].map((x, k) => (x + data[name][b][k]) / 2)
            if (name === 'NORMAL') {
              const l = Math.hypot(v[0], v[1], v[2]) || 1
              for (let k = 0; k < 3; k++) v[k] /= l
            }
            data[name].push(v)
          }
          const mixed = joints.map((j) => [j, ((wa.get(j) ?? 0) + (wb.get(j) ?? 0)) / 2]).sort((x, y) => y[1] - x[1]).slice(0, 4)
          while (mixed.length < 4) mixed.push([0, 0])
          const sum = mixed.reduce((s, [, w]) => s + w, 0)
          JOINTS_0.push(mixed.map(([j]) => j))
          WEIGHTS_0.push(mixed.map(([, w]) => w / sum))
        }
        middles.set(key, made)
        return made
      }
      const index = primitive.getIndices()
      let triangles = []
      for (let i = 0; i < index.getCount(); i += 3) triangles.push([0, 1, 2].map((k) => index.getScalar(i + k)))
      before += triangles.length
      for (let pass = 0; pass < 5; pass++) {
        const next = []
        for (const [a, b, c] of triangles) {
          const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)]
          const n = [ab, bc, ca].filter((v) => v !== undefined).length
          if (!n) next.push([a, b, c])
          else if (n === 3) next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca])
          else {
            // Turned round so that the first edge is split, and the last is not.
            const [p, q, r, pq, qr] = ca === undefined && ab !== undefined ? [a, b, c, ab, bc]
              : ab === undefined && bc !== undefined ? [b, c, a, bc, ca] : [c, a, b, ca, ab]
            next.push([pq, q, qr ?? r])
            next.push([p, pq, r])
            if (qr !== undefined) next.push([pq, qr, r])
          }
        }
        if (next.length === triangles.length) break
        triangles = next
      }
      after += triangles.length
      for (const name of names) {
        const to = primitive.getAttribute(name), size = to.getElementSize(), Type = to.getArray().constructor
        const more = POSITION.length - to.getCount()
        if (!more) continue
        const array = new Type(POSITION.length * size)
        array.set(to.getArray())
        const count = to.getCount()
        const made = to.clone().setArray(array)
        for (let i = count; i < POSITION.length; i++) made.setElement(i, data[name][i])
        primitive.setAttribute(name, made)
      }
      const flat = triangles.flat()
      primitive.setIndices(index.clone().setArray(POSITION.length > 65535 ? new Uint32Array(flat) : new Uint16Array(flat)))
    }
  }
  const { prune } = await import('@gltf-transform/functions')
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }))
  await io.write(file, doc)
  console.log(file.split('/').at(-1), before, '→', after, 'triangles')
}
