// Original temporary character. Build the skinned GLB offline, no external art.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { writeFileSync, mkdirSync } from 'node:fs'

// GLTFExporter uses the browser FileReader interface for binary output.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const bones = []
function joint(name, parent, x, y, z = 0) {
  const bone = new T.Bone()
  bone.name = name
  bone.position.set(x, y, z)
  parent?.add(bone)
  bones.push(bone)
  return bone
}
const hips = joint('Hips', null, 0, 0.99)
const chest = joint('Chest', hips, 0, 0.15)
const head = joint('Head', chest, 0, 0.405)
const position = [],
  color = [],
  skin = [],
  weights = [],
  indices = []
// Profiles are horizontal elliptical sections in bind space, bottom to top.
// Optional final field blends the ring with the parent joint.
function profile(bone, hex, x, rings, n = 20) {
  const tint = new T.Color(hex)
  const start = position.length / 3
  for (const [y, w, d, z = 0, blend = 0] of rings) {
    for (let i = 0; i < n; i++) {
      const angle = (i * 2 * Math.PI) / n
      position.push(x + w * Math.cos(angle), y, z + d * Math.sin(angle))
      color.push(...tint.toArray())
      skin.push(
        bones.indexOf(bone),
        Math.max(0, bones.indexOf(bone.parent)),
        0,
        0,
      )
      weights.push(1 - blend, blend, 0, 0)
    }
  }
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = start + j * n + i,
        b = start + j * n + ((i + 1) % n)
      indices.push(a, a + n, b, b, a + n, b + n)
    }
  const top = start + (rings.length - 1) * n
  for (let i = 1; i < n - 1; i++)
    indices.push(start, start + i, start + i + 1, top, top + i + 1, top + i)
}
const wool = 0x25515a,
  leather = 0x513026,
  trim = 0xbd8646,
  skinTone = 0xc28660,
  hair = 0x46291d
profile(chest, wool, 0, [
  [0.86, 0.21, 0.15, 0, 1],
  [0.99, 0.18, 0.14, 0, 1],
  [1.12, 0.15, 0.118, 0, 0.65],
  [1.33, 0.205, 0.138],
  [1.43, 0.237, 0.132],
  [1.485, 0.188, 0.109],
  [1.52, 0.082, 0.08],
])
for (const y of [0.879, 1.04, 1.105]) {
  const w = y < 0.9 ? 0.211 : 0.18,
    d = y < 0.9 ? 0.154 : 0.14
  profile(hips, y === 1.04 ? leather : trim, 0, [
    [y, w, d],
    [y + (y === 1.04 ? 0.064 : 0.014), w - 0.003, d],
  ])
}
profile(head, skinTone, 0, [
  [1.46, 0.061, 0.06],
  [1.6, 0.062, 0.062],
  [1.61, 0.079, 0.096, -0.012],
  [1.714, 0.093, 0.112],
  [1.79, 0.066, 0.083],
])
profile(head, hair, 0, [
  [1.53, 0.039, 0.046, -0.08],
  [1.592, 0.083, 0.088, -0.036],
  [1.66, 0.085, 0.06, -0.051],
])
profile(head, hair, 0, [
  [1.59, 0.088, 0.078, 0.057],
  [1.73, 0.103, 0.105, 0.017],
  [1.79, 0.09, 0.097],
  [1.824, 0.05, 0.067],
  [1.83, 0.014, 0.022],
])
// Iron cap with a bronze band and cheek guards
profile(head, 0x445364, 0, [
  [1.706, 0.11, 0.129],
  [1.78, 0.107, 0.126],
  [1.829, 0.076, 0.084],
  [1.859, 0.014, 0.026],
])
profile(head, trim, 0, [
  [1.709, 0.113, 0.133],
  [1.731, 0.112, 0.132],
])
for (const s of [-1, 1])
  profile(head, 0x34404f, 0.092 * s, [
    [1.59, 0.009, 0.035, -0.036],
    [1.702, 0.021, 0.06, -0.027],
    [1.727, 0.019, 0.059, -0.025],
  ])
profile(head, hair, 0, [
  [1.44, 0.013, 0.018, 0.15],
  [1.62, 0.038, 0.039, 0.139],
  [1.73, 0.023, 0.025, 0.106],
])
profile(
  head,
  skinTone,
  0,
  [
    [1.65, 0.021, 0.02, -0.117],
    [1.709, 0.011, 0.012, -0.103],
  ],
  10,
)
// Folded russet mantle and hood
profile(chest, 0x833b25, 0, [
  [1.345, 0.244, 0.157, 0.019],
  [1.43, 0.277, 0.172, 0.018],
  [1.492, 0.219, 0.146, 0.015],
  [1.556, 0.11, 0.112],
])
profile(chest, trim, 0, [
  [1.35, 0.25, 0.16, 0.019],
  [1.364, 0.254, 0.164, 0.019],
])
profile(chest, 0x672e23, 0, [
  [1.26, 0.045, 0.028, 0.141],
  [1.38, 0.14, 0.076, 0.138],
  [1.49, 0.142, 0.094, 0.103],
  [1.55, 0.095, 0.082, 0.075],
])
for (const side of [-1, 1]) {
  const tag = side < 0 ? 'L' : 'R'
  const x = 0.1 * side,
    a = 0.245 * side
  const thigh = joint('Thigh' + tag, hips, x, 0)
  const shin = joint('Shin' + tag, thigh, 0, -0.45)
  const foot = joint('Foot' + tag, shin, 0, -0.45)
  const arm = joint('Arm' + tag, chest, a, 0.284)
  const fore = joint('Fore' + tag, arm, 0, -0.304)
  const hand = joint('Hand' + tag, fore, 0, -0.262)
  // Riveted shoulder pieces follow the upper arm independently.
  for (let j = 0; j < 3; j++) {
    const y = 1.303 + j * 0.054
    const r = 0.093 + j * 0.006
    profile(arm, 0x455263, a, [
      [y, r, 0.109],
      [y + 0.03, r + 0.008, 0.112],
      [y + 0.083, r - 0.014, 0.093],
    ])
    profile(arm, trim, a, [
      [y, r + 0.003, 0.111],
      [y + 0.01, r + 0.006, 0.113],
    ])
  }
  profile(arm, 0x394554, a, [
    [1.445, 0.106, 0.105],
    [1.49, 0.092, 0.093],
    [1.516, 0.049, 0.061],
    [1.519, 0.014, 0.018],
  ])
  profile(thigh, 0x433837, x, [
    [0.49, 0.066, 0.073],
    [0.56, 0.075, 0.084],
    [0.81, 0.098, 0.116],
    [0.965, 0.094, 0.105],
  ])
  profile(shin, 0x433837, x, [
    [0.31, 0.064, 0.069],
    [0.48, 0.075, 0.082],
    [0.55, 0.068, 0.078, 0, 0.6],
    [0.59, 0.058, 0.06, 0, 1],
  ])
  profile(shin, leather, x, [
    [0.07, 0.052, 0.074],
    [0.16, 0.055, 0.068],
    [0.32, 0.074, 0.089, 0.009],
    [0.401, 0.077, 0.083],
  ])
  for (const y of [0.325, 0.382])
    profile(shin, 0x925a32, x, [
      [y, 0.08, 0.095],
      [y + 0.017, 0.08, 0.094],
    ])
  profile(foot, leather, x, [
    [0.002, 0.071, 0.146, -0.058],
    [0.047, 0.074, 0.15, -0.06],
    [0.08, 0.071, 0.14, -0.052],
    [0.122, 0.061, 0.084, -0.009],
  ])
  profile(arm, wool, a, [
    [1.072, 0.057, 0.069],
    [1.3, 0.078, 0.084],
    [1.426, 0.079, 0.081],
    [1.47, 0.043, 0.047],
  ])
  profile(fore, wool, a, [
    [0.893, 0.045, 0.049],
    [1.053, 0.062, 0.069],
    [1.113, 0.061, 0.07, 0, 0.36],
    [1.157, 0.05, 0.05, 0, 0.95],
  ])
  profile(fore, leather, a, [
    [0.859, 0.046, 0.049],
    [1.01, 0.064, 0.071],
  ])
  profile(fore, trim, a, [
    [0.883, 0.052, 0.056],
    [0.896, 0.052, 0.056],
  ])
  profile(hand, skinTone, a, [
    [0.715, 0.025, 0.033],
    [0.75, 0.039, 0.05],
    [0.82, 0.041, 0.054],
    [0.88, 0.032, 0.039],
  ])
  profile(
    hand,
    skinTone,
    a - 0.022 * side,
    [
      [0.749, 0.016, 0.022, -0.048],
      [0.824, 0.022, 0.027, -0.038],
    ],
    10,
  )
  profile(
    head,
    hair,
    0.041 * side,
    [
      [1.687, 0.021, 0.009, -0.103],
      [1.699, 0.021, 0.011, -0.102],
    ],
    10,
  )
}
const geometry = new T.BufferGeometry()
geometry.setIndex(indices)
geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(skin, 4))
geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
geometry.computeVertexNormals()
const mesh = new T.SkinnedMesh(
  geometry,
  new T.MeshStandardMaterial({ vertexColors: true }),
)
mesh.add(hips)
mesh.bind(new T.Skeleton(bones))
const scene = new T.Scene()
scene.add(mesh)
const glb = await new GLTFExporter().parseAsync(scene, {
  binary: true,
  trs: true,
})
mkdirSync('public/assets', { recursive: true })
writeFileSync('public/assets/traveller.glb', Buffer.from(glb))
