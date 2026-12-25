// The farmsteads and the outer faces of the two burial chambers.
import { Group, Vector3 as V } from 'three'
import { crafted } from '../world/craft.ts'
import { type Joinery, palette } from '../world/joinery.ts'
import { basket, cord, sack } from '../world/wares.ts'
import { doors, shrines, yards, type Ground } from './layout.ts'

const soot = 0x302824,
  ash = 0x63564a,
  ochre = 0xa33f25
const sides = [-1, 1] as const
export function bindRune(j: Joinery, x: number, y: number, z: number, scale: number, colour = ochre) {
  // A fork, a lozenge and a staff cut in the same mark on both lintels.
  for (const [a, b, c, d] of [
    [0, -1, 0, 1],
    [-0.49, 0.97, 0, 0.53],
    [0.49, 0.97, 0, 0.53],
    [0, 0.35, -0.43, -0.08],
    [-0.43, -0.08, 0, -0.48],
    [0, -0.48, 0.43, -0.08],
    [0.43, -0.08, 0, 0.35],
  ] as const)
    j.log(
      new V(x + a * scale, y + b * scale, z),
      new V(x + c * scale, y + d * scale, z),
      0.049 * scale,
      j.tone(colour),
      { joints: 1, crook: 0 },
    )
}

export function ruin(j: Joinery, index: number) {
  const { x, z, grade: y, w, d } = yards[index]!,
    near = z - d / 2
  const log = (a: V, b: V, r: number, c = soot) => j.log(a, b, r, j.tone(c))
  for (const side of sides) {
    const end = x + (side * w) / 2
    for (let row = 0; row < (index ? 4 : 6); row++) {
      const h = y + 0.095 + row * 0.184
      log(new V(end, h, near - 0.21), new V(end, h, z + d / 2 + 0.18), 0.116, row < 3 ? ash : soot)
      log(
        new V(x + side * (0.96 + 0.33 * j.rng()), h + 0.08, near),
        new V(end + side * 0.2, h + 0.08, near),
        0.111,
        row < 2 ? ash : soot,
      )
      log(new V(end + 0.16 * side, h + 0.08, z + d / 2), new V(x, h + 0.08, z + d / 2), 0.11)
    }
    for (const edge of sides) {
      const px = end - 0.25 * side,
        pz = z + (d / 2) * edge
      const h = side === edge ? 2.58 : 1.3 + j.rng() * 0.68
      log(new V(px, y, pz), new V(px, h + y, pz + 0.1), 0.142)
      for (let i = 0; i < 9; i++) {
        const dx = (j.rng() - 0.5) * 0.2
        log(
          new V(px + dx, y + h - 0.11, pz + 0.1),
          new V(px + dx * 1.3, y + h + j.rng() * 0.28, pz + 0.11),
          0.023,
          ash,
        )
      }
      if (side === edge) log(new V(px, y + h, pz), new V(px - side * 1.25, y + 1.31, pz), 0.09)
    }
    log(new V(x + side * 1.09, y, near + 0.14), new V(x + side * 1.08, y + 2.26, near + 0.14), 0.118)
    log(new V(x + side * 1.08, y + 2.3, near + 0.14), new V(x + side * 0.47, y + 2.16, near + 0.14), 0.09)
    // A pair of broken rafters has come to rest against the back wall.
    log(new V(end, y + 0.19, z + 0.11), new V(end - side * 2, y + 1.29, z + d * 0.5), 0.108)
  }
  j.stack(x + w * 0.29, z + 0.8, 1.12, 1, y - 0.12, y + 1.96, { color: 0x5b5450 })
  j.shield(
    new V(x - 1.74, y + 0.66, near - 0.153),
    new V(0, 0, -1),
    new V(0, 1, 0),
    0.48,
    0x80362b,
    0x535c5a,
    0.52,
  )
  // Stuck shafts, split staves and scorched kindling.
  for (let i = 0; i < 8; i++) {
    const a = new V(x + (i % 2 ? 1 : -1) * (1.47 + j.rng() * 1.38), y + 0.31 + j.rng() * 0.38, near - 0.12)
    const b = a.clone().add(new V(j.rng() * 0.29, 0.06 + j.rng() * 0.23, -0.49 - j.rng() * 0.19))
    log(a, b, 0.012, palette.pale)
    log(b.clone().lerp(a, 0.19), b, 0.029, 0x9a8f77)
  }
  for (let i = 0; i < 67; i++) {
    const px = x + (j.rng() - 0.5) * (w - 0.45),
      pz = z + (j.rng() - 0.5) * (d - 0.3)
    const a = new V(px, y + 0.028, pz)
    log(a, a.clone().add(new V(0.5 - j.rng(), 0.015, 0.5 - j.rng())), 0.028 + j.rng() * 0.028, i % 3 ? soot : ash)
  }
  for (let i = 0; i < 8; i++)
    j.board(x - 1.59 + i * 0.17, y + 0.063, z, 0.158, 0.094, 1.73 + j.rng() * 0.22, i % 2 ? ash : palette.dark)
  basket(j, new V(x + 1.48, y, near + 0.75), 0.31, 0.28)
  sack(j, new V(x + 1.9, y, near + 0.66), 0.29, 0.5, { color: 0x63543d })
  bindRune(j, x - 1.09, y + 1.61, near + 0.012, 0.235, 0xe0b174)
}

export function altar(j: Joinery, index: number, ground: Ground) {
  const { x, z } = shrines[index]!,
    y = ground(x, z)
  j.rock(x, y + 1, z, 1.66, 3.12, 1.08, 0x6b746b, 0.05)
  // A dressed face on the split gneiss carries an incised ochre stave.
  j.board(x, y + 1.47, z - 0.46, 0.89, 1.54, 0.24, 0x555953, 'stone', 0.038)
  bindRune(j, x, y + 1.44, z - 0.606, 0.62)
  j.stack(x, z - 0.96, 1.54, 0.91, ground(x, z - 1) - 0.21, y + 0.45, { color: 0x666454 })
  j.rock(x, y + 0.49, z - 1, 1.86, 0.22, 1.21, 0x91897e)
  j.turned(
    'wood',
    x,
    y + 0.58,
    z - 1,
    [
      [0.085, 0],
      [0.21, 0.155],
      [0.19, 0.161],
      [0.074, 0.04],
      [0, 0.036],
    ],
    j.tone(0x995a39),
  )
  for (const s of sides) {
    // Antler tines, flax bindings and two strips of votive wool.
    const a = new V(x + 0.54 * s, y + 0.61, z - 0.97)
    const b = a.clone().add(new V(s * 0.2, 0.19, 0.02))
    const c = b.clone().add(new V(s * 0.14, 0.48, 0.12))
    cord(j, [a, b, c], 0.032, j.tone(0xd1bc8c), { rope: false })
    for (let k = 0; k < 3; k++) {
      const p = b.clone().lerp(c, 0.29 * k)
      cord(
        j,
        [p, p.clone().add(new V(-s * 0.105, 0.076, 0.018)), p.clone().add(new V(-s * 0.15, 0.2, 0.02))],
        0.016,
        j.tone(0xdac597),
        { rope: false },
      )
    }
    j.board(b.x, b.y - 0.23, b.z - 0.046, 0.088, 0.49, 0.024, s > 0 ? ochre : 0xc9b388, 'cloth')
  }
  for (let i = 0; i < 14; i++) {
    const a = 0.31 + i * 0.19,
      px = x + Math.cos(a) * 2,
      pz = z + Math.sin(a) * 1.6
    j.rock(px, ground(px, pz) + 0.04, pz, 0.5, 0.29 + j.rng() * 0.42, 0.47, 0x6d6855, a)
  }
}

export function facade(j: Joinery, index: number, ground: Ground) {
  const {
      mouth: { x, z },
    } = doors[index]!,
    y = ground(x, z - 0.38)
  j.board(x, y + 0.64, z, 1.49, 1.73, 0.18, 0x130e09)
  for (const s of sides) {
    j.stack(x + 0.87 * s, z, 0.55, 1.24, y - 0.46, y + 1.52)
    for (let i = 0; i < 6; i++) {
      const px = x + (1.32 + i * 0.35) * s,
        pz = z + 0.09 * i * i
      j.rock(px, ground(px, pz) + 0.06, pz, 0.69, 0.63, 0.89, 0x697049, 0.2 * i)
    }
    for (let i = 0; i < 5; i++) {
      const dx = s * (0.3 + j.rng() * 0.8)
      cord(
        j,
        [
          new V(x + dx, y + 1.57, z + 0.19),
          new V(x + dx * 0.91, y + 1.68, z - 0.45),
          new V(x + dx, y + 1.5, z - 0.61),
          new V(x + dx * 1.08, y + 0.75 + j.rng() * 0.63, z - 0.65),
        ],
        0.015 + j.rng() * 0.022,
        j.tone(palette.dark),
        { rope: false },
      )
    }
  }
  j.rock(x, y + 1.55, z, 2.65, 0.59, 1.36, 0x70715c)
  for (let i = 0; i < 4; i++) j.board(x, y - 0.16 + i * 0.139, z - 1.29 + i * 0.25, 1.27, 0.19, 0.33, palette.grey)
}

export function hillCountry(ground: Ground) {
  const root = new Group()
  root.name = 'ravnhavn:hollows'
  const slabs = doors.map(({ mouth: { x, z } }, i) => {
    const y = ground(x, z - 0.38)
    const slab = crafted(
      251 + i,
      (j) => {
        j.rock(x, y + 0.6, z - 0.2, 1.65, 1.9, 0.61, 0x535747)
        for (let k = 0; k < 18; k++)
          j.rock(x + j.rng() * 1.15 - 0.57, y + 1.2 + j.rng() * 0.2, z - 0.37, 0.48, 0.29, 0.52, 0x4c542b)
      },
      { name: 'Buried slab' },
    )
    root.add(
      slab,
      crafted(260 + i, (j) => facade(j, i, ground), { name: doors[i]!.name }),
    )
    return slab
  })
  for (const [i, site] of yards.entries()) root.add(crafted(270 + i, (j) => ruin(j, i), { name: site.name }))
  for (const [i, site] of shrines.entries())
    root.add(crafted(280 + i, (j) => altar(j, i, ground), { name: site.name }))
  return { root, slabs }
}
