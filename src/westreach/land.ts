// The shape of Westreach: how high it is, where its waters run and what
// grows where. Pure, so that the ground, the physics, the map and the tests
// all ask the same functions. In metres; the sea lies south, +z, and the
// land climbs north from Fossavik's black beach over a scarp to the high
// plain under the ice.
import { n, random, smooth } from '../world/cove.ts'

/** As far as one can walk; the fells and the sea close it in before that. */
export const bounds = { x0: -430, z0: -540, x1: 430, z1: 190 }

const bump = (v: number) => Math.exp(-v * v)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// ---- the coast

/** How far south the land reaches here. */
export const shore = (x: number) =>
  58 + 62 * bump((x + 214) / 62) + 74 * bump((x - 236) / 66) + 3.2 * Math.sin(x * 0.045) + 2.2 * n(x * 0.021, 5.2) - 26 * smooth((Math.abs(x) - 330) / 120)
/** 1 where the land ends in a cliff, 0 where it ends in a beach. */
export const cliff = (x: number) => Math.min(1, 1.35 * bump((x + 214) / 58) + 1.35 * bump((x - 236) / 60))

/** Stacks of basalt left standing in the surf. */
export const stacks = [
  { x: -246, z: 146, r: 7.5, h: 24 }, { x: -223, z: 158, r: 5, h: 33 }, { x: -204, z: 151, r: 3.8, h: 17 },
  { x: 262, z: 171, r: 9, h: 28 }, { x: 288, z: 158, r: 4.4, h: 15 },
] as const

// ---- the scarp

const across = 44
/** The edge of the high plain; the foot of it lies a little south. */
export const scarp = (x: number) =>
  -170 - 46 * bump((x - 40) / 52) + 58 * bump((x + 96) / 60) - 44 * bump((x + 262) / 74) - 50 * bump((x - 318) / 70) + 24 * n(x * 0.011, 2.7) + 7 * n(x * 0.047, 8.1)
export const drop = 28
/** The one place it can be climbed without a rope: the old gully. */
export const gully = { x: 172, z: -150 }
const breadth = (x: number) => 7 + 118 * bump((x - gully.x) / 34)

// ---- the waters

export const lake = { x: -118, z: -412, reach: 96, level: 61 }
const lakeShape = (x: number, z: number) => Math.hypot((x - lake.x) / 82, (z - lake.z) / 46) + 0.13 * n(x * 0.02, z * 0.02 + 4)

/** The middle of the Foss at this z, from the lake to the bay. */
export const river = (z: number) =>
  across + 13 * Math.sin((z + 172) * 0.026) * smooth((z + 172) / 40) + 5 * Math.sin(z * 0.061) * smooth((z + 172) / 40) -
  9 * Math.sin((z + 186) * 0.045) * smooth((-186 - z) / 30) - 106 * smooth((-262 - z) / 104)
/** Where it leaves the lake, where it goes over the edge, and where it ends. */
export const outlet = -376
export const falls = (() => {
  let z = -210
  for (let i = 0; i < 20; i++) z = scarp(river(z))
  return { x: river(z), z, top: 49.4, foot: 20.6 }
})()
export const mouth = shore(river(60)) + 2
export const pool = { x: river(falls.z + 13), z: falls.z + 14, r: 12 }

/** The height of the river's water at this z. */
export function riverLevel(z: number) {
  if (z < falls.z) return mix(lake.level, falls.top, smooth((z - outlet) / (falls.z - outlet)))
  const t = Math.min(1, (z - falls.z - 20) / (mouth - falls.z - 20))
  if (t <= 0) return falls.foot
  // Eases out of the pool before it runs downhill.
  return falls.foot * (1 - (t * t * 1.07) / (t + 0.07)) ** 1.25
}
export const riverHalf = (z: number) => (z < falls.z ? 2.6 : 3.1 + 1.6 * smooth((z - 10) / 50))
/** How far from the middle of the river, over the ground. */
export function riverDistance(x: number, z: number) {
  if (z < outlet || z > mouth) return Infinity
  const lean = river(z + 1) - river(z - 1)
  return Math.abs(x - river(z)) / Math.hypot(1, lean / 2)
}

/** Warm water in the moss, on the high plain. */
export const springs = [
  { x: 70, z: -300, r: 3.4, level: 0 }, { x: 78.5, z: -306, r: 1.7, level: 0 }, { x: 64, z: -309, r: 1.2, level: 0 },
]

// ---- places

export const places = {
  jetty: { x: -14, z: 61 },
  hall: { x: -44, z: 22 },
  falls: { x: falls.x - 9, z: falls.z + 24 },
  gully: { x: gully.x, z: -96 },
  spring: { x: 70, z: -300 },
  lake: { x: -44, z: -384 },
  columns: { x: -166, z: 74 },
  hermit: { x: 206, z: 44 },
  cliffs: { x: 246, z: 104 },
  beacon: { x: 300, z: -52 },
  lava: { x: -214, z: -96 },
} as const

/** Ground made level for a house or a yard, and how far it slopes off. */
export interface Pad {
  x: number
  z: number
  r: number
  rim: number
  y: number
}
const pads: Pad[] = []
/** Levels the ground there; houses.ts does it once, when it is read. */
export function level(x: number, z: number, r: number, rim = 4, y = height(x, z)) {
  pads.push({ x, z, r, rim, y })
  return y
}

// ---- the ground

const hill = (x: number, z: number, cx: number, cz: number, r: number, h: number) => {
  const d = Math.hypot(x - cx, z - cz) / r
  return d < 1 ? h * (1 - d * d) ** 2 : 0
}
/** 1 in the lava west of the river, which lies in frozen, mossy waves. */
export const lava = (x: number, z: number) =>
  smooth((-128 - x + 26 * n(x * 0.013, z * 0.017)) / 34) * smooth((shore(x) - 52 - z) / 26) * smooth((z + 470 + 30 * n(x * 0.02, 1)) / 40)

function wild(x: number, z: number) {
  const inland = shore(x) - z + 2.4 * n(x * 0.06, z * 0.06)
  if (inland < 0) {
    // Shallow off the beach, deep under the cliffs.
    let y = Math.max(-11, inland * mix(0.085, 0.42, cliff(x)))
    for (const s of stacks) {
      const d = Math.hypot(x - s.x, z - s.z)
      if (d < s.r * 3) y = Math.max(y, mix(-1.4, -9, smooth((d - s.r) / (s.r * 2))))
    }
    return y
  }
  // Beach, home fields, then the slope up to the foot of the scarp.
  const beach = 0.075 * inland + 2.6 * smooth((inland - 13) / 9) + 0.022 * inland * smooth((inland - 40) / 60)
  const swell = 1.5 * n(x * 0.019, z * 0.021) + 0.4 * n(x * 0.066, z * 0.061)
  let y = Math.min(inland * 0.2, beach + swell * smooth((inland - 22) / 40))
  const steep = cliff(x)
  if (steep > 0.02) {
    const top = 19 + 7 * steep + 2.4 * n(x * 0.04, z * 0.04)
    y = mix(y, Math.max(y, top * smooth(inland / 9) - 4 * smooth((inland - 40) / 130) * steep), smooth(steep * 1.6))
  }
  // Broad swells and hollows, so that no slope runs on for long.
  y += smooth((inland - 60) / 60) * (4.2 * n(x * 0.0085 + 4, z * 0.0095) + 1.8 * n(x * 0.024, z * 0.022 + 6))
  const edge = scarp(x), wide = breadth(x), up = smooth((edge - z + wide * 0.55) / wide)
  if (up > 0) {
    const plain = falls.top + 1.6 + 0.066 * Math.max(0, edge - z) + 5.5 * n(x * 0.0095, z * 0.0105 + 7) * smooth((edge - z) / 60) + 1.6 * n(x * 0.031, z * 0.028)
    y = mix(y, Math.max(plain, y + drop * 0.6), up)
  }
  y += hill(x, z, places.beacon.x, places.beacon.z, 118, 34) + hill(x, z, 128, -372, 120, 17) + hill(x, z, -300, -250, 130, 21)
  const rough = lava(x, z)
  if (rough) {
    // Ropes and tumbled plates: ridges run across the way it flowed.
    const wave = Math.abs(n(x * 0.05 + 3, z * 0.075)) + 0.5 * Math.abs(n(x * 0.13, z * 0.16 + 9))
    // The path through it is the one feet have found round the worst of them.
    const trodden = mix(0.22, 1, smooth((wayDistance(x, z) - 1) / 5))
    y += rough * (3.2 + trodden * (2.5 * (0.6 - wave) + 1.5 * (0.35 - Math.abs(n(x * 0.23, z * 0.21 + 4))) + 0.5 * n(x * 0.41, z * 0.41)))
  }
  // The fells that close the land in.
  const side = Math.sign(x) * 11
  const rim = Math.max(0, Math.abs(x) - 366 - 44 * n(z * 0.0105, side) - 16 * n(z * 0.034, side + 5)) +
    Math.max(0, -470 - z + 38 * n(x * 0.0095, 3) + 15 * n(x * 0.031, 9))
  if (rim) y += Math.min(rim * 0.95, 60 + rim * 0.42) * (0.8 + 0.42 * n(x * 0.017, z * 0.017) + 0.2 * n(x * 0.047, z * 0.047)) * smooth(inland / 30)
  return y
}

export function height(x: number, z: number) {
  let y = wild(x, z)
  const inLake = lakeShape(x, z)
  // Its shores stand over the water all round.
  if (inLake < 3) y = Math.max(y, mix(lake.level + 1.4, y, smooth((inLake - 1.3) / 1.6)))
  if (inLake < 1.5) y = mix(Math.min(y, lake.level - 0.35 - 3.4 * smooth((1 - inLake) / 0.7)), Math.max(y, lake.level + 0.5), smooth((inLake - 0.94) / 0.4))
  const off = riverDistance(x, z)
  if (off < 26) {
    const half = riverHalf(z), water = riverLevel(z), bed = water - 0.55 - 0.35 * bump(off / half)
    const bank = smooth((off - half * 0.8) / (z < falls.z ? 9 : 13))
    // Between the brink and the pool the water falls free.
    const free = z > falls.z - 0.5 && z < falls.z + 7
    // At its mouth it lies open in the sand, without banks.
    const wet = free ? Math.min(y, mix(falls.foot - 1, y, smooth((off - 4) / 9))) : mix(bed, mix(y, Math.max(y, water + 0.25), smooth((mouth - z) / 30)), bank)
    y = mix(y, wet, smooth((mouth - z) / 4))
  }
  const basin = Math.hypot(x - pool.x, z - pool.z)
  if (basin < pool.r + 9 && z > falls.z + 1) y = Math.min(y, mix(falls.foot - 1.05, Math.max(y, falls.foot + 0.3), smooth((basin - pool.r * 0.72) / 9)))
  for (const p of pads) {
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < p.r + p.rim) y = mix(p.y, y, smooth((d - p.r) / p.rim))
  }
  for (const s of springs) {
    // A bowl with a rim round it, and an apron down to the ground about.
    const d = Math.hypot(x - s.x, z - s.z), apron = 2 + 1.1 * s.r
    if (s.level && d < s.r + 1 + apron) y = mix(s.level + 0.34 - 0.95 * smooth((s.r + 0.5 - d) / 1.8), y, smooth((d - s.r - 1) / apron))
  }
  return y
}

export function uprightness(x: number, z: number) {
  const gx = (height(x + 1, z) - height(x - 1, z)) / 2, gz = (height(x, z + 1) - height(x, z - 1)) / 2
  return 1 / Math.hypot(1, gx, gz)
}

// ---- what covers it

export type Cover = 'sand' | 'field' | 'heath' | 'moss' | 'birch' | 'marsh' | 'rock' | 'sinter'

const nearPlace = (x: number, z: number) =>
  Object.values(places).some((p) => Math.hypot(x - p.x, z - p.z) < 12)
/** Birch woods: the lee under the scarp in the east, and the high plain. */
export const wood = (x: number, z: number) => {
  const low = smooth((x - 74) / 40) * smooth((-6 - z) / 40) * smooth((x - gully.x) ** 2 + (z + 120) ** 2 > 0 ? 1 : 0)
  const high = smooth((x + 20) / 60) * smooth((scarp(x) - 26 - z) / 30) * smooth((z + 470) / 40)
  return Math.max(low, high) * smooth((n(x * 0.019, z * 0.019 + 3) + 0.34) / 0.3)
}
/** Metres above the reach of the highest tides; below 0 lies sand. */
export const aboveTides = (x: number, z: number, y: number) =>
  cliff(x) < 0.5 ? y - 2.3 - 0.7 * n(x * 0.08, z * 0.08) : shore(x) - z - 5
export const cover = (x: number, z: number, y = height(x, z)): Cover => (aboveTides(x, z, y) < 0 ? 'sand' : grows(x, z, y))
/** What covers a spot that the sea does not reach. */
export function grows(x: number, z: number, y: number): Exclude<Cover, 'sand'> {
  if (springs.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 2.6)) return 'sinter'
  if (y > 92) return 'rock'
  if (lava(x, z) > 0.4) return 'moss'
  if (lakeShape(x, z) < 1.42 || (z < -300 && n(x * 0.016 + 9, z * 0.018) > 0.36 && y < 66)) return 'marsh'
  if (wood(x, z) > 0.5) return 'birch'
  if (Math.hypot((x + 26) / 74, (z - 6) / 62) < 1 + 0.1 * n(x * 0.05, z * 0.05)) return 'field'
  return 'heath'
}

// ---- ways

type Way = readonly (readonly [x: number, z: number])[]
export const ways: Record<string, Way> = {
  shore: [[-14, 60], [-14, 49], [-19, 34], [-24, 25], [-27, 15], [-22, 3], [-8, -8], [12, -22], [13.6, -35], [15, -48], [22, -70], [18, -96], [20, -118], [falls.x - 10, falls.z + 40], [falls.x - 9, falls.z + 24]],
  gully: [[12, -22], [18, -33], [21.8, -39.4], [27.9, -36.8], [40.1, -31.2], [46.2, -28.5], [54, -30], [62, -36], [92, -48], [122, -66], [148, -84], [164, -104], [172, -132], [171, -162], [166, -190], [150, -214], [122, -240], [100, -266], [82, -284], [72, -294]],
  lake: [[72, -294], [52, -312], [26, -336], [-4, -362], [-24, -382], [-36, -386]],
  hermit: [[62, -36], [92, -20], [124, 0], [156, 18], [184, 34], [202, 42], [222, 66], [242, 96]],
  beacon: [[184, 34], [216, 12], [246, -14], [272, -34], [294, -48]],
  strand: [[-19, 34], [-42, 40], [-72, 44], [-104, 47], [-126, 52], [-136, 57]],
  lava: [[-27, 15], [-56, 2], [-88, -14], [-122, -38], [-156, -62], [-188, -82], [-210, -94]],
}
const segments = Object.values(ways).flatMap((way) => way.slice(1).map(([bx, bz], i) => {
  const [ax, az] = way[i]!, dx = bx - ax, dz = bz - az
  return { ax, az, dx, dz, long: dx * dx + dz * dz, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) }
}))
/** How far the nearest path is, or 12 metres if none is nearer: it is asked
 * for at every point of the land, and no one needs more. */
export function wayDistance(x: number, z: number) {
  let best = 12 * 12
  for (const s of segments) {
    const beyond = Math.max(0, s.x0 - x, x - s.x1) ** 2 + Math.max(0, s.z0 - z, z - s.z1) ** 2
    if (beyond >= best) continue
    const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.long))
    best = Math.min(best, (x - s.ax - t * s.dx) ** 2 + (z - s.az - t * s.dz) ** 2)
  }
  return Math.sqrt(best)
}

// ---- what grows and lies about, by tiles of 50 metres

export const span = 50
export interface Growth {
  x: number
  y: number
  z: number
  size: number
}
export function growth(i: number, j: number, at = height) {
  const rng = random(4099 * i + 733 * j + 17), trees: Growth[] = [], rocks: Growth[] = []
  for (let k = -90; k < 150; k++) {
    const x = (i + rng()) * span, z = (j + rng()) * span, size = rng(), lot = rng()
    const y = at(x, z)
    if (y < 1.2 || riverDistance(x, z) < 6 || lakeShape(x, z) < 1.3 || wayDistance(x, z) < 1.9 || nearPlace(x, z) || Math.hypot(x + 26, z - 14) < 46) continue
    if (Math.abs(x) > 460 || z < -560) continue
    const kind = cover(x, z, y)
    // The lava breaks up into blocks of its own.
    if (k < 0) {
      if (kind === 'moss' && lot < 0.62) rocks.push({ x, y, z, size: 0.3 + 1.25 * size ** 2.4 })
    } else if (k < 34) {
      if (lot < (kind === 'moss' ? 0.9 : kind === 'field' ? 0.12 : 0.45)) rocks.push({ x, y, z, size: 0.2 + 0.75 * size ** 2 })
    } else if ((kind === 'birch' ? lot < 0.8 : kind === 'heath' && lot < 0.03) && uprightness(x, z) > 0.76 && !trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.9))
      trees.push({ x, y, z, size: 2.8 + 3.2 * size })
  }
  return { trees, rocks }
}

// Each spring lies a little under the ground it comes up in.
for (const s of springs) s.level = height(s.x, s.z) - 0.45
