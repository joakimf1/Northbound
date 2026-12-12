// Rebinds weapons that an auto-rigger skinned into a character mesh, so they
// move rigidly with one hand instead of stretching with the fingers, arms or
// legs. Written for the Frostfang raider (docs/ASSET_INTAKE.md):
//   node tools/rigid-weapons.mjs in.glb out.glb
// - Axe: the detached mesh piece left of the body (x < -0.4 in the bind pose,
//   the model faces +Z) → RightHand.
// - Shield → LeftHand (centre grip). The auto-rigger had spread it over the
//   upper arm, forearm, fingers and thigh. A disc is fitted to the shield's
//   middle band (outside the torso, clear of arm, fingers and thigh); mesh
//   islands lying mostly in that thin disc are moved whole, then islands
//   touching them that lie mostly in its slab (rims, straps, the handle).
// Prints how many vertices moved so a changed model can be spotted.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'

const [input, output] = process.argv.slice(2)
const armRadius = 0.085
const thighRadius = 0.14
const excluded = /^(LeftLeg|LeftFoot|LeftToeBase|LeftShoulder|Bone_)/
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(input)
const skin = doc.getRoot().listSkins()[0]
const names = skin.listJoints().map((j) => j.getName().replace('mixamorig:', ''))
const joint = (name) => {
  const i = names.indexOf(name)
  if (i < 0) throw new Error('Missing joint ' + name)
  return i
}
// Bind-pose joint positions from the inverse bind matrices.
const ibm = skin.getInverseBindMatrices().getArray()
const at = (i) => {
  const m = ibm.slice(i * 16, i * 16 + 16)
  const t = [m[12], m[13], m[14]]
  return [0, 1, 2].map(
    (k) => -(m[k * 4] * t[0] + m[k * 4 + 1] * t[1] + m[k * 4 + 2] * t[2]),
  )
}
const segment = (p, a, b) => {
  const ab = a.map((v, k) => b[k] - v)
  const ap = a.map((v, k) => p[k] - v)
  const t = Math.max(0, Math.min(1, ap.reduce((s, v, k) => s + v * ab[k], 0) / ab.reduce((s, v) => s + v * v, 0)))
  return Math.hypot(...ap.map((v, k) => v - ab[k] * t))
}
const arm = ['LeftArm', 'LeftForeArm', 'LeftHand'].map((n) => at(joint(n)))
const thigh = ['LeftUpLeg', 'LeftLeg'].map((n) => at(joint(n)))
// Finger chains from the wrist; their vertices keep bending with the fingers.
const fingerRadius = 0.04
const fingers = ['Thumb', 'Index', 'Middle'].map((f) =>
  ['LeftHand', `LeftHand${f}1`, `LeftHand${f}2`, `LeftHand${f}3`].map((n) =>
    at(joint(n)),
  ),
)
const nearFinger = (p) =>
  fingers.some((chain) =>
    chain.slice(1).some((b, k) => segment(p, chain[k], b) < fingerRadius),
  )
const right = joint('RightHand'),
  left = joint('LeftHand')

const jj = [0, 0, 0, 0],
  ww = [0, 0, 0, 0]
const dominant = (J, W, i) => {
  J.getElement(i, jj)
  W.getElement(i, ww)
  let best = 0
  for (let k = 1; k < 4; k++) if (ww[k] > ww[best]) best = k
  return jj[best]
}
let axe = 0,
  shield = 0
for (const mesh of doc.getRoot().listMeshes())
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION')
    const J = prim.getAttribute('JOINTS_0')
    const W = prim.getAttribute('WEIGHTS_0')
    const n = pos.getCount()
    // Connected pieces, welding vertices that share a position.
    const parent = Int32Array.from({ length: n }, (_, i) => i)
    const find = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]]
      return i
    }
    const union = (a, b) => {
      a = find(a)
      b = find(b)
      if (a !== b) parent[a] = b
    }
    const p = [0, 0, 0]
    const seen = new Map()
    for (let i = 0; i < n; i++) {
      pos.getElement(i, p)
      const key = p.map((v) => v.toFixed(5)).join()
      if (seen.has(key)) union(i, seen.get(key))
      else seen.set(key, i)
    }
    const index = prim.getIndices().getArray()
    for (let t = 0; t < index.length; t += 3) {
      union(index[t], index[t + 1])
      union(index[t + 1], index[t + 2])
    }
    const maxX = new Map()
    for (let i = 0; i < n; i++) {
      pos.getElement(i, p)
      const r = find(i)
      maxX.set(r, Math.max(maxX.get(r) ?? -Infinity, p[0]))
    }
    // Mesh islands as stored (no welding): UV seams split the body from the
    // shield, so whole islands are moved and no triangle is torn in two.
    const island = Int32Array.from({ length: n }, (_, i) => i)
    const root = (i) => {
      while (island[i] !== i) i = island[i] = island[island[i]]
      return i
    }
    for (let t = 0; t < index.length; t += 3)
      for (const [a, b] of [
        [index[t], index[t + 1]],
        [index[t + 1], index[t + 2]],
      ]) {
        const ra = root(a),
          rb = root(b)
        if (ra !== rb) island[ra] = rb
      }
    const clearOfLimbs = (q) =>
      Math.min(segment(q, arm[0], arm[1]), segment(q, arm[1], arm[2])) >
        armRadius &&
      segment(q, thigh[0], thigh[1]) > thighRadius &&
      !nearFinger(q)
    // 1. Fit the shield's disc to its certain middle band: outside the torso,
    //    between hip and chest, clear of the limbs.
    const seed = []
    for (let i = 0; i < n; i++) {
      pos.getElement(i, p)
      if (p[0] > 0.45 && p[1] > 0.7 && p[1] < 1.25 && clearOfLimbs(p))
        if (!excluded.test(names[dominant(J, W, i)])) seed.push([...p])
    }
    const centre = [0, 1, 2].map(
      (k) => seed.reduce((sum, q) => sum + q[k], 0) / seed.length,
    )
    const cov = [0, 1, 2].map((a) =>
      [0, 1, 2].map((b) =>
        seed.reduce((sum, q) => sum + (q[a] - centre[a]) * (q[b] - centre[b]), 0),
      ),
    )
    const trace = cov[0][0] + cov[1][1] + cov[2][2]
    let normal = [1, 0.3, 0.2]
    for (let it = 0; it < 200; it++) {
      const next = [0, 1, 2].map(
        (a) => trace * normal[a] - cov[a].reduce((sum, x, b) => sum + x * normal[b], 0),
      )
      const length = Math.hypot(...next)
      normal = next.map((x) => x / length)
    }
    const disc = (q) => {
      const d = q.reduce((sum, x, k) => sum + (x - centre[k]) * normal[k], 0)
      const r = Math.hypot(...q.map((x, k) => x - centre[k] - d * normal[k]))
      return [d, r]
    }
    const radii = seed.map((q) => disc(q)[1]).sort((a, b) => a - b)
    const radius = radii[radii.length - 1] + 0.03
    // 2. The shield is the thin slab of that disc; the boss stands out
    //    further near the centre.
    const inShield = (i) => {
      pos.getElement(i, p)
      const [d, r] = disc(p)
      const thick = r < 0.13 ? 0.14 : 0.06
      return Math.abs(d) < thick && r < radius && p[0] > 0.3 && clearOfLimbs(p)
    }
    console.log(
      'shield disc centre',
      centre.map((v) => v.toFixed(2)).join(','),
      'normal',
      normal.map((v) => v.toFixed(2)).join(','),
      'radius',
      radius.toFixed(2),
    )
    const votes = new Map()
    for (let i = 0; i < n; i++) {
      const r = root(i)
      const v = votes.get(r) ?? [0, 0]
      v[0] += inShield(i) ? 1 : 0
      v[1]++
      votes.set(r, v)
    }
    const chosen = new Set(
      [...votes].filter(([, [yes, all]]) => yes / all > 0.6).map(([r]) => r),
    )
    // 3. Grow by islands that touch the shield and lie mostly in its slab:
    //    rims and straps would otherwise tear away from it.
    const byPosition = new Map()
    for (let i = 0; i < n; i++) {
      pos.getElement(i, p)
      const key = p.map((v) => v.toFixed(4)).join()
      const list = byPosition.get(key)
      if (list) list.push(i)
      else byPosition.set(key, [i])
    }
    // The handle and straps behind the shield sit by the hand, so this step
    // ignores the limb test: being in the slab and touching is enough.
    const slab = new Map()
    for (let i = 0; i < n; i++) {
      pos.getElement(i, p)
      const [d, r] = disc(p)
      const v = slab.get(root(i)) ?? [0, 0]
      v[0] += Math.abs(d) < 0.16 && r < radius ? 1 : 0
      v[1]++
      slab.set(root(i), v)
    }
    for (let grown = true; grown; ) {
      grown = false
      for (const list of byPosition.values()) {
        if (!list.some((i) => chosen.has(root(i)))) continue
        for (const i of list) {
          const r = root(i)
          const [yes, all] = slab.get(r)
          if (!chosen.has(r) && yes / all > 0.5) {
            chosen.add(r)
            grown = true
          }
        }
      }
    }
    for (let i = 0; i < n; i++) {
      let bone = -1
      if (maxX.get(find(i)) < -0.4) {
        bone = right
        axe++
      } else if (chosen.has(root(i))) {
        bone = left
        shield++
      }
      if (bone < 0) continue
      J.setElement(i, [bone, 0, 0, 0])
      W.setElement(i, [1, 0, 0, 0])
    }
  }
await io.write(output, doc)
console.log('axe vertices', axe, 'shield vertices', shield)
