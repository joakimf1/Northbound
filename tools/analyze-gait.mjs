// Prints foot contact timing and stride for the locomotion clips of a
// Meshy-rig GLB, sampling the animated skeleton in three.js. Usage:
//   node tools/analyze-gait.mjs public/assets/characters/meshy-traveller-male.glb
import { readFile } from 'node:fs/promises'
import { AnimationMixer, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Node has no image decoder; skip textures, the skeleton is all we need.
globalThis.self ??= globalThis
const file = process.argv[2]
const clipsWanted = process.argv.slice(3)
const data = await readFile(file)
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
loader.register((parser) => ({
  name: 'skip-textures',
  loadTexture: () => Promise.resolve(null),
}))
const gltf = await loader.parseAsync(
  data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  '',
)
const root = gltf.scene
const bone = (name) => {
  let found
  root.traverse((n) => {
    if (n.name.replace(/[:_]/g, '') === name.replace(/[:_]/g, '')) found = n
  })
  return found
}
const left = bone('mixamorig:LeftFoot')
const right = bone('mixamorig:RightFoot')
const leftToe = bone('mixamorig:LeftToeBase')
const rightToe = bone('mixamorig:RightToeBase')
const hips = bone('mixamorig:Hips')
const v = new Vector3()
for (const clip of gltf.animations) {
  if (clipsWanted.length && !clipsWanted.includes(clip.name)) continue
  const mixer = new AnimationMixer(root)
  const action = mixer.clipAction(clip)
  action.play()
  const n = 60
  const rows = []
  for (let i = 0; i <= n; i++) {
    mixer.setTime((clip.duration * i) / n)
    root.updateMatrixWorld(true)
    const p = (b) => b.getWorldPosition(v).toArray().map((x) => +x.toFixed(3))
    const l = p(left),
      r = p(right),
      lt = p(leftToe),
      rt = p(rightToe),
      h = p(hips)
    rows.push({ t: i / n, l, r, lt, rt, h })
  }
  // Contact: the lowest foot. Stride: how far the planted foot travels in Z
  // (the model faces +Z, so a planted foot moves toward -Z) per cycle.
  const minL = Math.min(...rows.map((r) => Math.min(r.l[1], r.lt[1])))
  const minR = Math.min(...rows.map((r) => Math.min(r.r[1], r.rt[1])))
  const contacts = rows.map((row) => {
    const lc = Math.min(row.l[1], row.lt[1]) < minL + 0.03
    const rc = Math.min(row.r[1], row.rt[1]) < minR + 0.03
    return (lc ? 'L' : '.') + (rc ? 'R' : '.')
  })
  // Median foot speed over the middle of each stance (ends trimmed), which
  // is the ground speed the clip was animated for.
  const stanceSpeeds = [[], []]
  for (const [side, key] of [[0, 'l'], [1, 'r']]) {
    const planted = contacts.map((c) => c[side] !== '.')
    for (let i = 3; i < rows.length - 3; i++) {
      if (!planted.slice(i - 3, i + 4).every(Boolean)) continue
      const a = rows[i - 1][key],
        b = rows[i + 1][key]
      stanceSpeeds[side].push(
        (Math.hypot(b[0] - a[0], b[2] - a[2]) / 2) * (n / clip.duration),
      )
    }
  }
  const median = (xs) =>
    xs.length ? xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0
  const speed = (i) => median(stanceSpeeds[i])
  const hipY = rows.map((r) => r.h[1])
  console.log(
    clip.name.padEnd(28),
    clip.duration.toFixed(2) + 's',
    'stance speed L ' + speed(0).toFixed(2) + ' R ' + speed(1).toFixed(2) + ' m/s',
    'cycle ' + (((speed(0) + speed(1)) / 2) * clip.duration).toFixed(2) + ' m',
    'hips ' + Math.min(...hipY).toFixed(2) + '–' + Math.max(...hipY).toFixed(2),
  )
  console.log('   contacts', contacts.join(' '))
  const ends = [rows[0], rows[rows.length - 1]].map((r) => r.h.join(','))
  console.log('   hips first/last (x,y,z, model faces +Z):', ends.join('  '))
  const feet = rows[rows.length - 1]
  console.log('   last feet L', feet.l.join(','), 'R', feet.r.join(','))
  const dir = rows.map((r) => (r.l[0]-rows[0].l[0]).toFixed(2)+','+(r.l[2]-rows[0].l[2]).toFixed(2))
  if (process.env.VERBOSE) console.log('   left foot dx,dz', dir.join(' '))
}
