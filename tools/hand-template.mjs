// Takes one hand out of MakeHuman's base mesh, with its finger joints and
// hand-painted weights, as the pattern tools/rig-hands.ts fits to the figures.
//   node tools/hand-template.mjs base.obj default.mhskel default_weights.mhw
// The files are makehuman/data/3dobjs/base.obj, makehuman/data/rigs/default.mhskel
// and makehuman/data/rigs/default_weights.mhw in
// https://github.com/makehumancommunity/makehuman. All three say CC0 1.0 in
// their own headers (only MakeHuman's program code is AGPL; none is used).
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'
import { Matrix4, Vector3 } from 'three'

const [mesh, rig, painted] = process.argv.slice(2)
if (!painted) throw new Error('usage: base.obj default.mhskel default_weights.mhw')
const skeleton = JSON.parse(readFileSync(rig, 'utf8')), { weights, license } = JSON.parse(readFileSync(painted, 'utf8'))
if (skeleton.license !== 'CC0' || license !== 'CC0') throw new Error('These files are not CC0')

const spots = [], faces = []
let part = ''
for (const line of readFileSync(mesh, 'utf8').split('\n')) {
  const [kind, ...rest] = line.trim().split(/\s+/)
  // MakeHuman measures in decimetres.
  if (kind === 'v') spots.push(new Vector3(...rest.map(Number)).multiplyScalar(0.1))
  else if (kind === 'g') part = rest[0]
  else if (kind === 'f' && part === 'body') faces.push(rest.map((r) => parseInt(r) - 1))
}
const joint = (name) => {
  const all = skeleton.joints[name]
  return all.reduce((sum, i) => sum.add(spots[i]), new Vector3()).divideScalar(all.length)
}

// The right hand. The thumb's three bones, then three for each finger; the
// bones of the palm stay with the hand.
const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']
const bones = ['Hand', ...fingers.flatMap((f) => [1, 2, 3].map((k) => f + k))]
const chain = fingers.map((_, f) => [1, 2, 3].map((k) => `finger${f + 1}-${k}.R`))
const lines = chain.map((c) => [...c.map((b) => joint(skeleton.bones[b].head)), joint(skeleton.bones[c[2]].tail)])
const shares = new Map()
const give = (bone, slot) => {
  for (const [i, w] of weights[bone] ?? []) {
    if (!shares.has(i)) shares.set(i, new Array(16).fill(0))
    shares.get(i)[slot] += w
  }
}
for (const bone of ['wrist.R', 'metacarpal1.R', 'metacarpal2.R', 'metacarpal3.R', 'metacarpal4.R']) give(bone, 0)
chain.forEach((c, f) => c.forEach((bone, k) => give(bone, 1 + f * 3 + k)))

// Wrist at the origin, the middle knuckle along +y, the back toward +z.
const wrist = joint(skeleton.bones['wrist.R'].head)
const y = lines[2][0].clone().sub(wrist).normalize()
const x = lines[4][0].clone().sub(lines[1][0])
x.addScaledVector(y, -x.dot(y)).normalize()
const into = new Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(wrist).invert()
const index = new Map(), points = [], parts = []
const triangles = []
for (const face of faces) {
  if (!face.every((i) => shares.has(i))) continue
  const own = face.map((i) => {
    if (!index.has(i)) {
      index.set(i, points.length)
      points.push(spots[i].clone().applyMatrix4(into))
      const all = shares.get(i), sum = all.reduce((a, b) => a + b, 0)
      // What the forearm holds is not the fingers' business.
      parts.push(all.flatMap((w, b) => (w > 0.004 ? [b, Math.round((w / Math.max(sum, 1e-6)) * 1000) / 1000] : [])))
    }
    return index.get(i)
  })
  for (let k = 1; k < own.length - 1; k++) triangles.push(own[0], own[k], own[k + 1])
}

// The same hand in fewer triangles, for figures that are seen from a few
// metres. It keeps the round of the fingers and the creases they bend in.
const looks = points.map(() => new Vector3())
for (let t = 0; t < triangles.length; t += 3) {
  const [a, b, c] = triangles.slice(t, t + 3), n = points[b].clone().sub(points[a]).cross(points[c].clone().sub(points[a]))
  for (const i of [a, b, c]) looks[i].add(n)
}
const along = parts.map((w) => { let sum = 0; for (let k = 0; k < w.length; k += 2) sum += w[k + 1] * (w[k] ? 1 + ((w[k] - 1) % 3) : 0); return sum })
MeshoptSimplifier.useExperimentalFeatures = true // simplifyWithAttributes in 0.22
await MeshoptSimplifier.ready
const [light, off] = MeshoptSimplifier.simplifyWithAttributes(
  new Uint32Array(triangles), new Float32Array(points.flatMap((p) => p.toArray())), 3,
  new Float32Array(looks.flatMap((n, i) => [...n.normalize().toArray(), along[i]])), 4, [0.35, 0.35, 0.35, 0.12], null, 1500 * 3, 0.02, ['LockBorder'])

const tenths = (v) => v.toArray().map((c) => Math.round(c * 1e5) / 1e5)
const out = {
  about: 'The right hand of MakeHuman\'s base mesh (hm08) with its default rig and weights, CC0 1.0, https://github.com/makehumancommunity/makehuman. Metres; wrist at the origin, fingers along +y, back of the hand toward +z, thumb at -x.',
  bones, joints: lines.map((l) => l.map((p) => tenths(p.clone().applyMatrix4(into)))),
  points: points.map(tenths), triangles, light: [...light], weights: parts,
}
writeFileSync(new URL('hand-template.json', import.meta.url), JSON.stringify(out).replace(/("(?:about|bones|joints|points|triangles|light|weights)":)/g, '\n$1') + '\n')
console.log(points.length, 'points', triangles.length / 3, 'triangles', light.length / 3, 'light', off, out.joints.map((l) => l.map((p) => p.map((c) => Math.round(c * 1000)).join()).join(' ')).join('\n'))
