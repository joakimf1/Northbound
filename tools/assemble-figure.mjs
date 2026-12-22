// Step 3 of 3 for an unrigged Meshy figure (docs/ASSET_INTAKE.md, "Rigging a
// figure"): the figure on the traveller's skeleton, with clips.
//   node tools/assemble-figure.mjs rest rest.json
//   node tools/assemble-figure.mjs figure reduced.glb out-prefix figure.glb
// The joints keep the traveller's rest rotations, so grips, sockets and clips
// made for `meshy-humanoid-v1` fit. Brand's own clips come from a rig that
// rests in a crouch and are turned over bone by bone.
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { copyToDocument, prune } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'

const characters = new URL('../public/assets/characters/', import.meta.url).pathname
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const short = (n) => n.getName().replace('mixamorig:', '')

/** Rest pose of a file's skeleton in world space, joints parents first. */
function skeleton(doc) {
  const joints = doc.getRoot().listSkins()[0].listJoints()
  const at = new Map()
  const visit = (node, parent) => {
    if (joints.includes(node)) {
      const p = new Vector3(), q = new Quaternion(), s = new Vector3()
      new Matrix4().fromArray(node.getWorldMatrix()).decompose(p, q, s)
      at.set(short(node), { node, parent, p, q, scale: s.x })
      parent = short(node)
    }
    for (const child of node.listChildren()) visit(child, parent)
  }
  for (const scene of doc.getRoot().listScenes()) for (const node of scene.listChildren()) visit(node)
  return at
}

function sample(channel, t) {
  const s = channel.getSampler()
  const times = s.getInput().getArray()
  const size = s.getOutput().getElementSize()
  const read = (i) => s.getOutput().getElement(i, new Array(size))
  let i = 0
  while (i < times.length - 2 && times[i + 1] <= t) i++
  const j = Math.min(i + 1, times.length - 1)
  const f = j === i ? 0 : Math.min(1, Math.max(0, (t - times[i]) / (times[j] - times[i])))
  return size === 4
    ? new Quaternion(...read(i)).normalize().slerp(new Quaternion(...read(j)).normalize(), f)
    : new Vector3(...read(i)).lerp(new Vector3(...read(j)), f)
}

const traveller = await io.read(characters + 'meshy-traveller-male.glb')
if (process.argv[2] === 'rest') {
  const all = [...skeleton(traveller)]
  const rest = Object.fromEntries(all.map(([k, v]) => [k, v.p.toArray()]))
  // In a hand's own frame the fingers point along +Y and the palm faces -Z.
  for (const [k, { q }] of all) {
    if (!/Hand$/.test(k)) continue
    rest[k + ':fingers'] = new Vector3(0, 1, 0).applyQuaternion(q).toArray()
    rest[k + ':palm'] = new Vector3(0, 0, -1).applyQuaternion(q).toArray()
  }
  writeFileSync(process.argv[3], JSON.stringify(rest))
  process.exit()
}
const [figure, reduced, prefix, output] = process.argv.slice(2)
if (!output) throw new Error('usage: figure reduced.glb out-prefix figure.glb')
const fitted = JSON.parse(readFileSync(prefix + '.json'))
const floats = (end) => new Float32Array(new Uint8Array(readFileSync(prefix + end)).buffer)

// ---- the skeleton: the traveller's rotations at the figure's own joints
const doc = traveller
const root = doc.getRoot()
const buffer = root.listBuffers()[0]
const original = skeleton(doc)
const seats = { ...fitted.joints, headfront: fitted.joints.Head.map((v, i) => v + (i === 2 ? 0.1 : 0)) }
for (const [name, { node }] of original) {
  const parent = new Matrix4().fromArray(node.getParentNode().getWorldMatrix())
  node.setTranslation(new Vector3(...seats[name]).applyMatrix4(parent.invert()).toArray())
}
const T = skeleton(doc)
const joints = root.listSkins()[0].listJoints()

// ---- the body
const source = await io.read(reduced)
const from = source.getRoot().listMeshes()[0].listPrimitives()[0]
const primitive = copyToDocument(doc, source, [from]).get(from)
const mesh = root.listNodes().find((n) => n.getMesh()).getMesh()
for (const p of mesh.listPrimitives()) p.dispose()
mesh.addPrimitive(primitive).setName(figure)
const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
const position = floats('.pos')
const turn = floats('.nrm')
const normal = Float32Array.from(primitive.getAttribute('NORMAL').getArray())
if (position.length !== normal.length) throw new Error('The rig and the figure have different vertices')
for (let i = 0; i < normal.length; i += 3) {
  const [x, y, z] = normal.subarray(i, i + 3)
  const m = turn.subarray(i * 3, i * 3 + 9)
  new Vector3(m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z)
    .normalize().toArray(normal, i)
}
const slot = fitted.names.map((k) => joints.indexOf(T.get(k).node))
const index = Uint16Array.from(new Uint16Array(new Uint8Array(readFileSync(prefix + '.idx')).buffer), (i) => slot[i])
const weight = floats('.wgt')
primitive
  .setAttribute('POSITION', accessor('VEC3', position)).setAttribute('NORMAL', accessor('VEC3', normal))
  .setAttribute('JOINTS_0', accessor('VEC4', index)).setAttribute('WEIGHTS_0', accessor('VEC4', weight))
root.listSkins()[0].setInverseBindMatrices(accessor('MAT4', new Float32Array(
  joints.flatMap((n) => new Matrix4().fromArray(n.getWorldMatrix()).invert().toArray()))))
for (const b of root.listBuffers()) {
  if (b === buffer) continue
  for (const a of root.listAccessors()) if (a.getBuffer() === b) a.setBuffer(buffer)
  b.dispose()
}

// ---- clips
const brand = await io.read(characters + 'npc-frostfang-raider.glb')
const B = skeleton(brand)
const next = { Neck: 'Head' }
for (const s of ['Left', 'Right']) {
  Object.assign(next, { [s + 'Shoulder']: s + 'Arm', [s + 'Arm']: s + 'ForeArm', [s + 'ForeArm']: s + 'Hand',
    [s + 'UpLeg']: s + 'Leg', [s + 'Leg']: s + 'Foot', [s + 'Foot']: s + 'ToeBase' })
}
/** Orientation of the trunk from its line and the line across it. */
function frame(S, bottom, top, left, right) {
  const y = S.get(top).p.clone().sub(S.get(bottom).p).normalize()
  const x = S.get(left).p.clone().sub(S.get(right).p)
  x.addScaledVector(y, -x.dot(y)).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)))
}
/** For each bone, the turn from the figure's rest pose to Brand's crouch. */
function toCrouch() {
  const pelvis = (S) => frame(S, 'Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg')
  const chest = (S) => frame(S, 'Spine1', 'Spine2', 'LeftArm', 'RightArm')
  const hips = pelvis(B).multiply(pelvis(T).invert())
  const top = chest(B).multiply(chest(T).invert())
  const turns = new Map()
  for (const [name, { parent }] of T) {
    let q
    if (name === 'Hips') q = hips
    else if (name === 'Spine') q = hips.clone().slerp(top, 1 / 3)
    else if (name === 'Spine1') q = hips.clone().slerp(top, 2 / 3)
    else if (name === 'Spine2') q = top
    // His face at rest, judged from the model: turned a little to his right.
    else if (name === 'Head') q = new Quaternion().setFromEuler(new Euler(0.09, -0.33, 0, 'YXZ'))
    else {
      q = turns.get(parent).clone()
      const child = next[name]
      if (child) {
        const line = (S) => S.get(child).p.clone().sub(S.get(name).p).normalize()
        q.premultiply(new Quaternion().setFromUnitVectors(line(T).applyQuaternion(q), line(B)))
      }
    }
    turns.set(name, q)
  }
  return turns
}
const crouch = toCrouch()

// Which way Brand's axe and shield point, in his hands' own frames, measured
// from the mesh. The hands' roll differs between the rigs, so in his clips the
// figure's wrists are set by what they hold: a haft across the palm (`haftGrip`
// in src/character/sockets.ts, along -X with the edge toward +Y) and, for
// someone with a shield, its face toward `shieldSide` (`shieldGrip` in
// src/character/brigands.ts).
const body = brand.getRoot().listMeshes()[0].listPrimitives()[0]
const brandSkin = brand.getRoot().listSkins()[0]
function held(hand) {
  const slot = brandSkin.listJoints().indexOf(B.get(hand).node)
  const bind = new Matrix4().fromArray(brandSkin.getInverseBindMatrices().getElement(slot, new Array(16)))
  const points = []
  for (let i = 0; i < body.getAttribute('POSITION').getCount(); i++) {
    const k = body.getAttribute('JOINTS_0').getElement(i, []).indexOf(slot)
    if (k < 0 || body.getAttribute('WEIGHTS_0').getElement(i, [])[k] < 0.99) continue
    points.push(new Vector3(...body.getAttribute('POSITION').getElement(i, [])).applyMatrix4(bind).multiplyScalar(B.get(hand).scale))
  }
  return points
}
const middle = (points) => points.reduce((a, v) => a.add(v), new Vector3()).divideScalar(points.length)
const haft = new Vector3(0.483, 0.334, -0.18).normalize()
const edge = (() => {
  const points = held('RightHand')
  const grip = middle(points.filter((v) => v.dot(haft) > 0.12 && v.dot(haft) < 0.36))
  let far = new Vector3()
  for (const v of points) {
    if (v.dot(haft) < 0.42) continue
    const out = v.clone().sub(grip)
    out.addScaledVector(haft, -out.dot(haft))
    if (out.length() > far.length()) far = out
  }
  return far.normalize()
})()
const shieldSide = new Vector3(0, 0, 1)
/** Least slope of the forearm in from the shield (sine). */
const armBehind = 0.42
const axes = (x, y) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)))
/** Brand's right hand to the figure's, holding the same axe. */
const axeHand = axes(haft.clone().negate(), edge)
/** The way Brand's shield faces: square to its rim, away from his arm. */
const shieldFace = (() => {
  const points = held('LeftHand')
  const centre = middle(points)
  const reach = (v) => v.distanceTo(centre)
  const far = Math.max(...points.map(reach)) * 0.8
  const rim = points.filter((v) => reach(v) > far)
  const middleOfRim = middle(rim)
  let best = new Vector3(), thin = Infinity
  for (let i = 0; i < 4000; i++) {
    const y = 1 - (2 * i + 1) / 4000, r = Math.sqrt(1 - y * y), a = i * 2.399963
    const n = new Vector3(r * Math.cos(a), y, r * Math.sin(a))
    const spread = rim.reduce((sum, v) => sum + (v.dot(n) - middleOfRim.dot(n)) ** 2, 0) / rim.length
    if (spread < thin) [thin, best] = [spread, n]
  }
  if (thin > 0.03 ** 2) throw new Error("Brand's shield was not found")
  const { p, q } = B.get('LeftHand')
  const elbow = B.get('LeftForeArm').p.clone().sub(p).applyQuaternion(q.clone().invert())
  return best.dot(elbow) > 0 ? best.negate() : best
})()

/** Turns the wrist to `goal`, half of the roll taken by the forearm. */
function setHand(mine, side, goal) {
  const hand = side + 'Hand', arm = side + 'ForeArm'
  const line = T.get(hand).p.clone().sub(T.get(arm).p).normalize()
    .applyQuaternion(T.get(arm).q.clone().invert()).applyQuaternion(mine.get(arm))
  const turn = goal.clone().multiply(mine.get(hand).clone().invert())
  if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
  const roll = 2 * Math.atan2(new Vector3(turn.x, turn.y, turn.z).dot(line), turn.w)
  mine.get(arm).premultiply(new Quaternion().setFromAxisAngle(line, roll / 2))
  mine.set(hand, goal)
}
const still = new Map([...T.keys()].map((k) => [k, new Quaternion()]))

const soles = []
for (let i = 0; i < position.length / 3; i++) {
  if (position[i * 3 + 1] < 0.05) soles.push(i)
}
const inverse = new Map([...T].map(([k, j]) => [k, new Matrix4().compose(j.p, j.q, new Vector3(1, 1, 1)).invert()]))
const names = joints.map(short)
const armature = new Matrix4().fromArray(T.get('Hips').node.getParentNode().getWorldMatrix())
const base = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(armature))
const { shield } = JSON.parse(readFileSync(new URL('figures.json', import.meta.url)))[figure]

/** Reads poses of `clip` from another skeleton, as local rotations and hip position on the figure. */
function reader(S, file, clip, turns) {
  const animation = file.getRoot().listAnimations().find((a) => a.getName() === clip)
  if (!animation) throw new Error('No clip ' + clip)
  const spin = new Map()
  let move
  for (const c of animation.listChannels()) {
    const bone = short(c.getTargetNode())
    if (c.getTargetPath() === 'rotation') spin.set(bone, c)
    if (c.getTargetPath() === 'translation' && bone === 'Hips') move = c
  }
  const ratio = T.get('Hips').p.y / S.get('Hips').p.y
  const armature = new Matrix4().fromArray(S.get('Hips').node.getParentNode().getWorldMatrix())
  const theirBase = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(armature))
  const at = (t) => {
    const world = new Map()
    for (const [bone, { node, parent }] of S) {
      const local = spin.has(bone) ? sample(spin.get(bone), t) : new Quaternion(...node.getRotation())
      world.set(bone, (parent ? world.get(parent) : theirBase).clone().multiply(local))
    }
    const mine = new Map()
    for (const [bone, { parent, q }] of T) {
      const from = S.get(bone) ? bone : parent
      mine.set(bone, world.get(from).clone().multiply(S.get(from).q.clone().invert()).multiply(turns.get(from)).multiply(q))
    }
    if (turns === crouch) {
      setHand(mine, 'Right', world.get('RightHand').clone().multiply(axeHand))
      if (shield) carryShield(mine, world.get('LeftHand'))
    }
    const local = new Map()
    for (const [bone, { parent }] of T) {
      local.set(bone, (parent ? mine.get(parent) : base).clone().invert().multiply(mine.get(bone)).normalize())
    }
    const hips = T.get('Hips').p.clone()
    if (move) hips.add(sample(move, t).applyMatrix4(armature).sub(S.get('Hips').p).multiplyScalar(ratio))
    return { local, hips }
  }
  at.duration = Math.max(...animation.listSamplers().map((s) => s.getInput().getArray().at(-1)))
  return at
}

function carryShield(mine, theirs) {
  const face = shieldSide.clone().applyQuaternion(mine.get('LeftHand'))
  const goal = shieldFace.clone().applyQuaternion(theirs)
  // His arm is part of the shield. A loose one needs room for a sleeve.
  const elbow = T.get('LeftForeArm').p.clone().sub(T.get('LeftHand').p).normalize()
    .applyQuaternion(T.get('LeftForeArm').q.clone().invert()).applyQuaternion(mine.get('LeftForeArm'))
  const lean = goal.dot(elbow)
  if (lean > -armBehind) {
    goal.addScaledVector(elbow, -lean).normalize()
      .multiplyScalar(Math.sqrt(1 - armBehind ** 2)).addScaledVector(elbow, -armBehind)
  }
  setHand(mine, 'Left', new Quaternion().setFromUnitVectors(face, goal).multiply(mine.get('LeftHand')))
}

const between = (a, b, w) => w <= 0 ? a : w >= 1 ? b : {
  local: new Map([...a.local].map(([k, q]) => [k, q.clone().slerp(b.local.get(k), w)])),
  hips: a.hips.clone().lerp(b.hips, w),
}
const ease = (t, from, to) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

/** Writes `length` seconds of `pose(t)` as clip `name`, the lowest sole on the ground in every frame. */
function write(name, length, pose) {
  const frames = Math.max(2, Math.round(length * 30) + 1)
  const times = Float32Array.from({ length: frames }, (_, k) => (k / (frames - 1)) * length)
  const out = new Map([...T.keys()].map((k) => [k, new Float32Array(frames * 4)]))
  const hips = new Float32Array(frames * 3)
  const point = new Vector3(), sum = new Vector3()
  for (let k = 0; k < frames; k++) {
    const now = pose(times[k])
    const mine = new Map(), place = new Map()
    for (const [bone, { parent, p }] of T) {
      now.local.get(bone).toArray(out.get(bone), k * 4)
      mine.set(bone, (parent ? mine.get(parent) : base).clone().multiply(now.local.get(bone)))
      place.set(bone, parent
        ? p.clone().sub(T.get(parent).p).applyQuaternion(T.get(parent).q.clone().invert())
          .applyQuaternion(mine.get(parent)).add(place.get(parent))
        : now.hips.clone())
    }
    const bones = names.map((bone) =>
      new Matrix4().compose(place.get(bone), mine.get(bone), new Vector3(1, 1, 1)).multiply(inverse.get(bone)))
    let low = Infinity
    for (const i of soles) {
      sum.set(0, 0, 0)
      for (let j = 0; j < 4; j++) {
        const w = weight[i * 4 + j]
        if (w) sum.addScaledVector(point.fromArray(position, i * 3).applyMatrix4(bones[index[i * 4 + j]]), w)
      }
      low = Math.min(low, sum.y)
    }
    place.get('Hips').setY(place.get('Hips').y - low).applyMatrix4(armature.clone().invert()).toArray(hips, k * 3)
  }
  const made = doc.createAnimation(name)
  const input = accessor('SCALAR', times)
  const add = (node, path, type, values) => {
    const s = doc.createAnimationSampler().setInput(input).setOutput(accessor(type, values))
    made.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s))
  }
  for (const [bone, values] of out) {
    // Neighbouring keys on the same side of the quaternion sphere.
    for (let i = 4; i < values.length; i += 4) {
      const dot = values[i] * values[i - 4] + values[i + 1] * values[i - 3] + values[i + 2] * values[i - 2] + values[i + 3] * values[i - 1]
      if (dot < 0) for (let j = 0; j < 4; j++) values[i + j] *= -1
    }
    add(T.get(bone).node, 'rotation', 'VEC4', values)
  }
  add(T.get('Hips').node, 'translation', 'VEC3', hips)
}
const existing = root.listAnimations()
const own = (clip) => reader(original, doc, clip, still)
const brands = (clip, turns = crouch) => reader(B, brand, clip, turns)
const copy = (name, at) => write(name, at.duration, at)
// The traveller's own, for going about unarmed.
for (const clip of ['Idle', 'Walking', 'Running']) copy('figure:' + clip, own(clip))
for (const a of existing) a.dispose()
for (const a of root.listAnimations()) a.setName(a.getName().replace('figure:', ''))
for (const clip of ['Idle_12', 'Shrug', 'Block', 'Hit_React']) copy(clip, brands(clip))
copy('Armed_Walk', brands('Walking'))
// These two reached Brand as plain turns from the rest pose. With a shield
// they keep his stoop, so it covers the same parts.
for (const clip of ['Hit_React_2', 'Surrender']) copy(clip, brands(clip, shield ? crouch : still))

// The chop, in the times Brand's own has (src/character/axe-chop.ts).
const { source: attack, length: chopLength, stroke, back } = JSON.parse(
  readFileSync(new URL('../src/character/axe-chop.json', import.meta.url)))
const strokeAt = (t) => {
  const i = Math.max(1, stroke.findIndex(([at]) => at >= t))
  const [[t0, s0], [t1, s1]] = [stroke[i - 1], stroke[i]]
  return s0 + ((s1 - s0) * (t - t0)) / (t1 - t0)
}
const combo = brands(attack)
const guard = combo(0)
const spot = guard.hips.clone().setY(0)
/** Keeps the face turned on the opponent ahead. */
function watching({ local, hips }, amount) {
  const world = new Map()
  const turned = new Map(local)
  for (const [bone, { parent, q }] of T) {
    const above = parent ? world.get(parent) : base
    const own = above.clone().multiply(local.get(bone))
    if (bone === 'Neck' || bone === 'Head') {
      own.slerp(q, bone === 'Head' ? amount : amount / 2)
      turned.set(bone, above.clone().invert().multiply(own).normalize())
    }
    world.set(bone, own)
  }
  return { local: turned, hips }
}
write('Axe_Chop', chopLength, (t) => {
  const now = watching(between(combo(strokeAt(t)), guard, ease(t, ...back)), 0.7)
  return { local: now.local, hips: now.hips.clone().sub(spot) }
})
// Waiting for an opening: the same guard, breathing as Brand does on watch.
const watch = brands('Alert')
const first = watch(0)
write('Alert', watch.duration, (t) => {
  const breath = watch(t)
  const local = new Map([...guard.local].map(([bone, q]) => {
    if (!/Spine|Shoulder|Arm|Hand/.test(bone)) return [bone, q]
    const sway = new Quaternion().slerp(first.local.get(bone).clone().invert().multiply(breath.local.get(bone)), 0.3)
    return [bone, q.clone().multiply(sway)]
  }))
  return { local: watching({ local }, 0.8).local, hips: guard.hips.clone().sub(spot) }
})

await doc.transform(prune())
await io.write(output, doc)
console.log(`${figure}: ${root.listAnimations().map((a) => a.getName()).join(', ')}, ${(statSync(output).size / 1e6).toFixed(2)} MB`)
