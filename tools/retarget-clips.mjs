// Copies animation clips between Meshy humanoids that share the Mixamo-style
// 24-joint skeleton, compensating for each rig's own rest orientations.
//
//   node tools/retarget-clips.mjs target.glb output.glb source.glb:Clip[=NewName],Clip2 [drop:Clip,...] [...]
//
// Bone rotations are transferred in armature space: every bone keeps the
// source's world-space rotation relative to its own rest pose, then is turned
// back into a local rotation under the target's parent. Hip translation is
// scaled by the ratio of rest hip heights. Other translations and scales keep
// the target's rest values. Checked against Meshy's own retargeted walks:
// mean bone difference 3–5° (docs/ASSET_INTAKE.md).
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [targetPath, outputPath, ...specs] = process.argv.slice(2)
if (!targetPath || !outputPath || !specs.length) {
  console.error('Usage: target.glb output.glb source.glb:Clip[=Name],...')
  process.exit(1)
}

const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
const inv = (q) => [-q[0], -q[1], -q[2], q[3]]
const norm = (q) => {
  const l = Math.hypot(...q) || 1
  return q.map((v) => v / l)
}

function skeleton(doc) {
  const skin = doc.getRoot().listSkins()[0]
  if (!skin) throw new Error('No skin')
  const joints = new Map(skin.listJoints().map((n) => [n.getName(), n]))
  const parent = new Map()
  for (const [name, node] of joints) {
    const p = node.getParentNode()
    if (p && joints.has(p.getName())) parent.set(name, p.getName())
  }
  // Parents before children.
  const order = []
  const visit = (name) => {
    if (order.includes(name)) return
    if (parent.has(name)) visit(parent.get(name))
    order.push(name)
  }
  for (const name of joints.keys()) visit(name)
  const rest = new Map(order.map((n) => [n, joints.get(n).getRotation()]))
  const global = new Map()
  for (const n of order) {
    const p = parent.get(n)
    global.set(n, p ? mul(global.get(p), rest.get(n)) : rest.get(n))
  }
  return { joints, parent, order, rest, global }
}

function sampler(channel) {
  const s = channel.getSampler()
  return { times: s.getInput().getArray(), values: s.getOutput().getArray() }
}

function sampleAt({ times, values }, t, size) {
  let i = 0
  while (i < times.length - 1 && times[i + 1] < t) i++
  const j = Math.min(i + 1, times.length - 1)
  const span = times[j] - times[i]
  const f = span > 0 ? Math.min(1, Math.max(0, (t - times[i]) / span)) : 0
  const a = Array.from(values.slice(i * size, i * size + size))
  const b = Array.from(values.slice(j * size, j * size + size))
  if (size === 4 && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) {
    for (let k = 0; k < 4; k++) b[k] = -b[k]
  }
  const out = a.map((v, k) => v + (b[k] - v) * f)
  return size === 4 ? norm(out) : out
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const target = await io.read(targetPath)
const T = skeleton(target)
const buffer = target.getRoot().listBuffers()[0]
const hips = 'mixamorig:Hips'

for (const spec of specs) {
  // drop:Clip,Clip removes clips from the target, for example after renaming.
  if (spec.startsWith('drop:')) {
    const names = spec.slice(5).split(',')
    for (const a of target.getRoot().listAnimations()) {
      if (names.includes(a.getName())) a.dispose()
    }
    continue
  }
  const split = spec.lastIndexOf(':')
  const sourcePath = spec.slice(0, split)
  const source = await io.read(sourcePath)
  const S = skeleton(source)
  const scale =
    T.joints.get(hips).getTranslation()[1] /
    S.joints.get(hips).getTranslation()[1]
  for (const item of spec.slice(split + 1).split(',')) {
    const [clipName, rename] = item.split('=')
    const anim = source
      .getRoot()
      .listAnimations()
      .find((a) => a.getName() === clipName)
    if (!anim) throw new Error(`No clip ${clipName} in ${sourcePath}`)
    const rot = new Map()
    let move
    for (const c of anim.listChannels()) {
      const name = c.getTargetNode()?.getName()
      if (c.getTargetPath() === 'rotation' && S.joints.has(name))
        rot.set(name, sampler(c))
      if (c.getTargetPath() === 'translation' && name === hips)
        move = sampler(c)
    }
    const times = (rot.get(hips) ?? [...rot.values()][0]).times
    const bones = T.order.filter((n) => S.joints.has(n))
    const out = new Map(
      bones.map((n) => [n, new Float32Array(times.length * 4)]),
    )
    for (let k = 0; k < times.length; k++) {
      const t = times[k]
      const sg = new Map()
      for (const n of S.order) {
        const local = rot.has(n) ? sampleAt(rot.get(n), t, 4) : S.rest.get(n)
        const p = S.parent.get(n)
        sg.set(n, p ? mul(sg.get(p), local) : local)
      }
      const tg = new Map()
      for (const n of bones) {
        const g = mul(mul(sg.get(n), inv(S.global.get(n))), T.global.get(n))
        tg.set(n, g)
        const p = T.parent.get(n)
        const local = norm(p && tg.has(p) ? mul(inv(tg.get(p)), g) : g)
        out.get(n).set(local, k * 4)
      }
    }
    const name = rename ?? clipName
    for (const old of target.getRoot().listAnimations()) {
      if (old.getName() === name) old.dispose()
    }
    const clip = target.createAnimation(name)
    const input = target
      .createAccessor()
      .setType('SCALAR')
      .setArray(new Float32Array(times))
      .setBuffer(buffer)
    for (const n of bones) {
      const s = target
        .createAnimationSampler()
        .setInput(input)
        .setOutput(
          target
            .createAccessor()
            .setType('VEC4')
            .setArray(out.get(n))
            .setBuffer(buffer),
        )
        .setInterpolation('LINEAR')
      clip
        .addSampler(s)
        .addChannel(
          target
            .createAnimationChannel()
            .setTargetNode(T.joints.get(n))
            .setTargetPath('rotation')
            .setSampler(s),
        )
    }
    if (move) {
      const values = new Float32Array(times.length * 3)
      for (let k = 0; k < times.length; k++) {
        values.set(
          sampleAt(move, times[k], 3).map((v) => v * scale),
          k * 3,
        )
      }
      const s = target
        .createAnimationSampler()
        .setInput(input)
        .setOutput(
          target
            .createAccessor()
            .setType('VEC3')
            .setArray(values)
            .setBuffer(buffer),
        )
        .setInterpolation('LINEAR')
      clip
        .addSampler(s)
        .addChannel(
          target
            .createAnimationChannel()
            .setTargetNode(T.joints.get(hips))
            .setTargetPath('translation')
            .setSampler(s),
        )
    }
    console.log(`${name}: ${times.length} keys from ${clipName}`)
  }
}
await target.transform(prune())
await io.write(outputPath, target)
