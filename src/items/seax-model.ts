// A code-built stand-in for the seax and its sheath, used when the Blender
// model (public/assets/items/seax.glb, tools/seax_model.py) cannot load.
// Proportions follow a broken-back Viking-age seax: a 30 cm single-edged
// blade whose back angles down toward the point, a 12.5 cm wooden grip with
// a brass ferrule and cap, and a riveted leather sheath worn edge-up.
//
// Held-item convention (see src/character/sockets.ts): metres, the grip at
// the origin and the blade along +Y. The edge faces -Z and the back +Z.
// The sheath is built in the knife's own frame, so a sheathed knife sits at
// the sheath's `seat` with no offset.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector2,
  BoxGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Blade length and where it starts above the grip centre, in metres. */
export const blade = { length: 0.3, base: 0.075 }
const grip = { half: 0.0625, width: 0.0105, depth: 0.0145 }

/** Back (+Z) and edge (-Z) of the blade at s = 0 (ferrule) … 1 (point). */
export function bladeProfile(s: number) {
  const tip = -0.009
  const back = s < 0.6 ? 0.012 : 0.012 + ((tip - 0.012) * (s - 0.6)) / 0.4
  const curve = Math.max(0, (s - 0.72) / 0.28)
  const edge = -0.023 + (tip + 0.023) * curve * curve
  return { back, edge }
}

const steel = new MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.55,
  roughness: 0.34,
})
const brass = new MeshStandardMaterial({
  color: 0xa5823f,
  metalness: 0.45,
  roughness: 0.42,
})
const wood = new MeshStandardMaterial({ color: 0x5b412c, roughness: 0.78 })
const leather = new MeshStandardMaterial({ color: 0x3e2a1b, roughness: 0.86 })

/**
 * Sweeps a closed cross-section along Y. `ring(s)` returns the section's
 * corners as [x, z] pairs; every side becomes its own strip, so creases stay
 * sharp while each strip shades smoothly along its length.
 */
function sweep(
  stations: number,
  y: (s: number) => number,
  ring: (s: number) => [number, number][],
  tint?: (side: number) => number,
) {
  const position: number[] = [],
    color: number[] = []
  const sides = ring(0).length
  for (let side = 0; side < sides; side++) {
    const shade = tint?.(side) ?? 1
    for (let i = 0; i < stations; i++) {
      const s0 = i / stations,
        s1 = (i + 1) / stations
      const a = ring(s0),
        b = ring(s1)
      const n = (side + 1) % sides
      const quad = [
        [a[side]!, y(s0)],
        [a[n]!, y(s0)],
        [b[n]!, y(s1)],
        [b[side]!, y(s1)],
      ] as const
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [[x, z], h] = quad[k]!
        position.push(x, h, z)
        color.push(shade, shade, shade)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
  geometry.computeVertexNormals()
  return geometry
}

function bladeGeometry() {
  // Flat sides meet a ground edge bevel along the lower third.
  return sweep(
    28,
    (s) => blade.base + s * blade.length,
    (s) => {
      const { back, edge } = bladeProfile(s)
      const t = 0.0062 * (1 - 0.55 * s)
      const bevel = edge + 0.32 * (back - edge)
      return [
        [t / 2, back],
        [t * 0.42, bevel],
        [0, edge],
        [-t * 0.42, bevel],
        [-t / 2, back],
      ]
    },
    // Back, bevel, bevel, flat, flat: the ground edge catches more light.
    (side) => [0.62, 0.88, 0.88, 0.66, 0.74][side]!,
  )
}

/** An oval lathe: `profile` is [radius, y] pairs, squashed to `ratio` in X. */
function oval(profile: [number, number][], ratio: number, segments = 14) {
  return new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    segments,
  ).scale(ratio, 1, 1)
}

function gripGeometry() {
  const h = grip.half
  // Slightly waisted for the fingers, swelling toward the cap.
  return oval(
    [
      [0.0001, -h],
      [grip.depth * 0.96, -h],
      [grip.depth * 1.04, -h * 0.55],
      [grip.depth * 0.9, 0],
      [grip.depth * 0.94, h * 0.6],
      [grip.depth * 0.86, h],
      [0.0001, h],
    ],
    grip.width / grip.depth,
  )
}

function fittings() {
  const h = grip.half
  const ferrule = oval(
    [
      [grip.depth * 0.9, h - 0.001],
      [grip.depth * 0.98, h + 0.002],
      [grip.depth * 0.92, blade.base],
      [0.008, blade.base + 0.001],
    ],
    0.62,
  )
  const cap = oval(
    [
      [0.0001, -h - 0.009],
      [grip.depth * 0.6, -h - 0.0075],
      [grip.depth * 0.98, -h - 0.002],
      [grip.depth * 0.96, -h + 0.001],
    ],
    grip.width / grip.depth,
  )
  return mergeGeometries([ferrule, cap])
}

/** The sheath's shell, its brass and the seat where the knife rests. */
function sheath() {
  const group = new Group()
  group.name = 'seax:sheath'
  const mouth = blade.base - 0.004
  const end = blade.base + blade.length + 0.016
  const along = (s: number) => mouth + s * (end - mouth)
  const shell = sweep(
    24,
    along,
    (s) => {
      // Follow the blade with room for it, closing to a rounded point.
      const b = bladeProfile(Math.min(1, ((end - mouth) * s) / blade.length))
      const close = Math.max(0, (s - 0.9) / 0.1)
      const back = b.back + 0.004 - 0.004 * close
      const edge = b.edge - 0.0045 + 0.004 * close
      const t = (0.0068 + 0.0062 * (1 - 0.55 * s)) * (1 - 0.6 * close * close)
      const mid = (back + edge) / 2
      // Rounded back and faces, a pinched seam along the edge.
      return [
        [t * 0.35, back + 0.0015],
        [t / 2, back - 0.002],
        [t * 0.5, mid],
        [0.0018, edge + 0.0012],
        [0.0012, edge - 0.004],
        [-0.0012, edge - 0.004],
        [-0.0018, edge + 0.0012],
        [-t * 0.5, mid],
        [-t / 2, back - 0.002],
        [-t * 0.35, back + 0.0015],
      ]
    },
  )
  // Two leather bands around the sheath carry it on the belt.
  const straps = [0.11, 0.27].map((y) => {
    const { back, edge } = bladeProfile(y / blade.length)
    const width = back - edge + 0.016
    return new BoxGeometry(0.0158, 0.014, width).translate(
      0,
      blade.base + y,
      (back + edge) / 2 - 0.001,
    )
  })
  for (const g of straps) g.deleteAttribute('uv')
  shell.deleteAttribute('color')
  const leatherMesh = new Mesh(
    mergeGeometries([shell, ...straps.map((g) => g.toNonIndexed())]),
    leather,
  )
  // A brass mouth band and rivets along the seam on both faces.
  const parts: BufferGeometry[] = [
    oval(
      [
        [0.0175, mouth],
        [0.0178, mouth + 0.006],
        [0.0172, mouth + 0.011],
      ],
      0.45,
    ).translate(0, 0, -0.005),
  ]
  for (let i = 0; i < 7; i++) {
    const s = 0.08 + i * 0.12
    const { edge } = bladeProfile(Math.min(1, s))
    for (const side of [-1, 1])
      parts.push(
        new SphereGeometry(0.0021, 6, 4)
          .scale(0.6, 1, 1)
          .translate(side * 0.0026, blade.base + s * blade.length, edge - 0.0028),
      )
  }
  for (const g of parts) {
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
  }
  const brassGeometry = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
  brassGeometry.computeVertexNormals()
  const brassMesh = new Mesh(brassGeometry, brass)
  const seat = new Object3D()
  seat.name = 'seax:seat'
  group.add(leatherMesh, brassMesh, seat)
  for (const mesh of [leatherMesh, brassMesh]) mesh.castShadow = true
  group.userData.seat = seat
  return group
}

/**
 * A seax ready to hold: `userData.sheath` carries its sheath, whose
 * `userData.seat` is where the knife rests when sheathed.
 */
export function seaxModel() {
  const knife = new Group()
  knife.name = 'seax'
  for (const [geometry, material] of [
    [bladeGeometry(), steel],
    [gripGeometry(), wood],
    [fittings(), brass],
  ] as const) {
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = true
    knife.add(mesh)
  }
  knife.userData.sheath = sheath()
  return knife
}
