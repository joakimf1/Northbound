// Gives the round shield of tools/axe_shield_model.py the grip of a real one:
// a hole in the board behind the boss, where the knuckles go, and a long bar
// across it that tapers toward both ends and is riveted to the planks.
//
//   node tools/shield-grip.mjs public/assets/items/round-shield.glb
//
// Run it once, after the Blender script. Writes over the file.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import { BufferGeometry, Float32BufferAttribute, SphereGeometry } from 'three'

const file = process.argv[2]
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(file)
const root = doc.getRoot()
const mesh = (name) => root.listNodes().find((node) => node.getName() === 'round-shield_' + name).getMesh()
const material = (name) => root.listMaterials().find((m) => m.getName() === 'shield_' + name)
const buffer = root.listBuffers()[0]

/** The middle of the board, the radius of the hole (its first ring) and of the board. */
const cy = 0.12, hole = 0.06, R = 0.42
/** The back of the board at radius r; it faces −x and is dished. */
const back = (r) => -(0.04 + 0.008 * (1 - (r / R) ** 2) - 0.0045)

/** Drops the triangles around the axis. */
function open(name, inside) {
  const [primitive] = mesh(name).listPrimitives()
  const at = primitive.getAttribute('POSITION'), index = primitive.getIndices()
  const kept = []
  for (let i = 0; i < index.getCount(); i += 3) {
    const corners = [0, 1, 2].map((k) => index.getScalar(i + k))
    if (!corners.some((c) => { const [x, y, z] = at.getElement(c, []); return Math.hypot(y - cy, z) < 1e-4 && inside(x) })) kept.push(...corners)
  }
  if (kept.length === index.getCount()) throw new Error('Already open: ' + name)
  index.setArray(Uint16Array.from(kept))
}
open('front', () => true)
open('back', () => true)
// The boss is closed behind, over the hole.
open('boss', (x) => x > -0.06)

function primitive(geometry, of) {
  const add = (name, type) => doc.createAccessor().setType(type).setArray(Float32Array.from(geometry.getAttribute(name).array)).setBuffer(buffer)
  return doc.createPrimitive().setMaterial(of)
    .setAttribute('POSITION', add('position', 'VEC3')).setAttribute('NORMAL', add('normal', 'VEC3')).setAttribute('TEXCOORD_0', add('uv', 'VEC2'))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint16Array.from(geometry.getIndex().array)).setBuffer(buffer))
}
/** A strip of rings, each a list of points, closed round. */
function loft(rings, uv) {
  const n = rings[0].length, position = [], uvs = [], index = []
  rings.forEach((ring, i) => { for (let k = 0; k <= n; k++) { position.push(...ring[k % n]); uvs.push(...uv(i, k / n, ring[k % n])) } })
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) {
    const a = i * (n + 1) + k, b = a + n + 1
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // The seam round the bar is smooth.
  const normal = g.getAttribute('normal')
  for (let i = 0; i < rings.length; i++) {
    const a = i * (n + 1), b = a + n
    const s = [0, 1, 2].map((c) => normal.getComponent(a, c) + normal.getComponent(b, c)), l = Math.hypot(...s) || 1
    for (const v of [a, b]) normal.setXYZ(v, s[0] / l, s[1] / l, s[2] / l)
  }
  return g
}

// The edge of the hole, through the thickness of the board.
const round = 48
const ring = (x, r) => Array.from({ length: round }, (_, k) => {
  const a = (2 * Math.PI * k) / round
  return [x, cy + r * Math.cos(a), r * Math.sin(a)]
})
mesh('back').addPrimitive(primitive(loft([ring(back(hole), hole), ring(back(hole) - 0.009, hole)], (i, u) => [u, i * 0.02]), material('back')))

// The bar: round in the fist, flat on the planks.
const half = 0.36, steps = 40, sides = 14
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const shape = (z) => {
  const out = smooth(0.055, 0.13, Math.abs(z)), end = smooth(0.13, half, Math.abs(z))
  const deep = 0.0125 + (0.0075 - 0.0125) * out - 0.003 * end, wide = 0.0145 + (0.019 - 0.0145) * out - 0.009 * end
  // In the hand where src/character/shield-grip.ts has it.
  const lies = back(Math.abs(z)) + deep - 0.0008
  return { deep, wide, x: -0.0115 + (lies + 0.0115) * out, square: 2 + 1.6 * out }
}
const bars = []
for (let i = 0; i <= steps; i++) {
  const z = -half + (2 * half * i) / steps, { deep, wide, x, square } = shape(z)
  bars.push(Array.from({ length: sides }, (_, k) => {
    const a = (2 * Math.PI * k) / sides, c = Math.cos(a), s = Math.sin(a)
    const power = (v) => Math.sign(v) * Math.abs(v) ** (2 / square)
    return [x + deep * power(c), cy + wide * power(s), z]
  }))
}
const shut = (bar, z) => bar.map(([x, y]) => [x + (shape(z).x - x) * 0.999, y + (cy - y) * 0.999, z])
bars.unshift(shut(bars[0], -half))
bars.push(shut(bars.at(-1), half))
const grip = mesh('grip')
for (const old of grip.listPrimitives()) { grip.removePrimitive(old); old.dispose() }
// Along the grain of one plank in their picture.
grip.addPrimitive(primitive(loft(bars, (i, u, p) => [0.5 + p[2] * 1.1, 0.47 + 0.05 * u]), material('back')))
// Iron rivets through bar and board.
const position = [], normal = [], uv = [], index = []
for (const z of [-0.33, -0.17, 0.17, 0.33]) {
  const { x, deep } = shape(z)
  const g = new SphereGeometry(0.0065, 12, 6).scale(0.55, 1, 1).translate(x + deep - 0.0005, cy, z)
  index.push(...Array.from(g.getIndex().array, (v) => v + position.length / 3))
  position.push(...g.getAttribute('position').array)
  normal.push(...g.getAttribute('normal').array)
  uv.push(...g.getAttribute('uv').array)
}
const rivets = new BufferGeometry()
rivets.setAttribute('position', new Float32BufferAttribute(position, 3))
rivets.setAttribute('normal', new Float32BufferAttribute(normal, 3))
rivets.setAttribute('uv', new Float32BufferAttribute(uv, 2))
rivets.setIndex(index)
grip.addPrimitive(primitive(rivets, material('iron')))

await doc.transform(prune())
await io.write(file, doc)
console.log(root.listMeshes().map((m) => `${m.getName()}: ${m.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0)}`).join(', '))
