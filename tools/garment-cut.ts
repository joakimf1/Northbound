// Which part of a figure every triangle belongs to, told by where it is and
// by its colour (tools/garments.ts). One rule for each figure; what a rule
// gets wrong in single triangles is set right by their neighbours.
import { colourAt, type Skin } from './garment-mesh.ts'

export const parts = ['head', 'hand', 'top', 'legs', 'cape', 'clasp', 'off'] as const
export type Part = (typeof parts)[number]

/** The middle of a triangle: metres at rest, colour 0 to 255. */
interface Spot {
  x: number; y: number; z: number
  r: number; g: number; b: number
  skin: boolean
  /** From the elbow (0) to the wrist joint (1) and past it. */
  wrist: number
  /** Metres from the axis of the neck. */
  ring: number
}

const rules: Record<string, (s: Spot) => Part> = {
  // The fur, its two clasps and the thong between them come off as one.
  'meshy-traveller-male': ({ x, y, z, r, g, b, skin, ring }) => {
    const side = Math.abs(x), blue = b - r > 3 || (r < 45 && b >= r)
    if (side > 0.42) return (r > 110 && r - b > 28) || (side > 0.54 && y < 0.93) ? 'hand' : 'top'
    if (y < 0.578) return blue ? 'top' : 'legs'
    if (y < 0.7) return blue || r - b < 6 || (Math.max(r, g, b) - Math.min(r, g, b) < 30 && r - b < 14 && r > 68) ? 'top' : 'legs'
    if (y > 1.6 || (y > 1.48 && ring < 0.078)) return 'head'
    if (y > 1.38 && y < 1.445 && side < 0.115 && z > 0.1 && !blue && (side > 0.06 || z > 0.128)) return 'clasp'
    if (y > 1.4 && side < 0.035 && z > 0.05 && skin) return 'head'
    return y > 1.12 && !blue && r - b > 16 ? 'cape' : 'top'
  },
  'npc-peasant': ({ x, y, z, r, g, b, skin, wrist, ring }) =>
    (wrist > 0.93 && skin) || wrist > 1.3 ? 'hand'
    : y > 1.55 || (y > 1.455 && z > 0 && Math.abs(x) < 0.05) || (y > 1.33 && ring < 0.14 && ((r > 125 && r - g > 26) || r < 60)) ? 'head'
    : y < 0.69 || (y < 0.75 && r < 118 && r - g < 15 && r - b < 40 && r > 70) ? 'legs' : 'top',
  'npc-settler-woodsman': ({ y, r, skin, wrist, ring }) =>
    (wrist > 0.95 && skin) || wrist > 1.25 ? 'hand'
    : y > 1.56 || (y > 1.38 && ring < 0.1 && skin) ? 'head'
    : y < 0.64 || (y < 0.8 && r < 95) ? 'legs' : 'top',
  // His scabbard stays behind; the game hangs its own.
  'npc-guard': ({ x, y, z, r, b, skin, wrist, ring }) =>
    (wrist > 0.9 && skin) || wrist > 1.2 ? 'hand'
    : y > 1.565 || (y > 1.45 && ring < 0.085 && skin) ? 'head'
    : z > -0.05 && y < 1.06 && y > 0.4 && r - b > 18 && r < 110 && x > 0.13 + (1.04 - y) * 0.18 ? 'off'
    : y < 0.575 || (y < 0.64 && r < 85 && r - b > 8) ? 'legs' : 'top',
  // So does his quiver.
  'npc-hunter': ({ x, y, z, r, g, b, skin, wrist, ring }) =>
    (wrist > 0.9 && skin) || wrist > 1.2 ? 'hand'
    : (y > 1.665 && z > -0.12) || (y > 1.52 && ring < 0.09 && (skin || (r < 50 && y > 1.6))) ? 'head'
    : z > 0 && y < 1.09 && y > 0.65 && r < 100 && r - b > 14 && r - g > 9 && x < -0.11 - (1.1 - y) * 0.05 ? 'off'
    : y < 0.73 || (y < 0.77 && r > 70 && r - g < 14 && r - b < 34) ? 'legs' : 'top',
  'npc-outlaw': ({ x, y, z, skin, wrist, ring }) =>
    (wrist > 1 && skin) || wrist > 1.35 ? 'hand'
    : y > 1.6 || (y > 1.42 && ring < 0.09 && skin) || (y > 1.52 && Math.abs(x) < 0.078 && z > 0.04) ? 'head'
    : y < 0.47 ? 'legs' : 'top',
  // The braid of his beard goes with the head and leaves a slit at the neck.
  'npc-chieftain': ({ x, y, z, r, g, b, skin, wrist, ring }) =>
    (wrist > 0.85 && skin && r > 150) || wrist > 1.2 ? 'hand'
    : y > (z < -0.05 && r - b > 55 ? 1.664 : 1.655) || (y > 1.55 && ring < 0.09 && r - b <= 60) ? 'head'
    : y > 1.33 && Math.abs(x) < 0.034 && z > 0.09 && r - b < 45 && r - g < 32 ? 'head'
    : y < 0.69 || (y < 0.74 && b > r) ? 'legs' : 'top',
  'npc-merchant': ({ x, y, z, r, g, b, skin, wrist, ring }) =>
    (wrist > 0.9 && skin) || wrist > 1.2 ? 'hand'
    : y > 1.6 || (y > 1.45 && ring < 0.085 && skin) ? 'head'
    : y < 0.62 || (y < 0.68 && g < r && r - b > 10 && g - b < 26) ? 'legs'
    : y > (z < -0.02 ? 0.99 : 1.18) && g < r * 0.97 && r - g < 26 && !(Math.abs(x) < 0.045 && z > 0.06 && y < 1.4) ? 'cape' : 'top',
}

const samples = [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]] as const
/** The colour of one triangle. */
export function colourOf({ index, uv, picture }: Skin, t: number) {
  const out: [number, number, number] = [0, 0, 0], soft = picture.width > 1500 ? 2 : 1
  for (const share of samples) {
    const [p, q] = [0, 1].map((k) => share.reduce((s, of, n) => s + uv[index[t * 3 + n]! * 2 + k]! * of, 0)) as [number, number]
    colourAt(picture, p, q, soft).forEach((v, k) => { out[k]! += v / 4 })
  }
  return out
}

export function cut(skin: Skin, name: string): Part[] {
  const rule = rules[name]
  if (!rule) throw new Error('No rule for ' + name)
  const { index, at, weld, rest } = skin, count = index.length / 3
  const neck = rest.get('Neck')!
  let out = Array.from({ length: count }, (_, t): Part => {
    const v = [index[t * 3]!, index[t * 3 + 1]!, index[t * 3 + 2]!] as const
    const [x, y, z] = [0, 1, 2].map((k) => v.reduce((s, i) => s + at[i * 3 + k]! / 3, 0)) as [number, number, number]
    const [r, g, b] = colourOf(skin, t)
    const side = x > 0 ? 'Left' : 'Right', elbow = rest.get(side + 'ForeArm')!, along = rest.get(side + 'Hand')!.clone().sub(elbow)
    const wrist = Math.abs(x) > 0.3 ? ((x - elbow.x) * along.x + (y - elbow.y) * along.y + (z - elbow.z) * along.z) / along.lengthSq() : 0
    return rule({ x, y, z, r, g, b, wrist, skin: r - b > 30 && r - g > 18 && r > 75, ring: Math.hypot(x - neck.x, z - neck.z) })
  })
  const near = neighbours(index, weld)
  // A triangle that sticks out alone goes with the two beside it.
  for (let pass = 0; pass < 6; pass++) out = out.map((own, t) => {
    const votes = near[t]!.map((o) => out[o]!)
    const other = votes.find((v) => v !== own && votes.filter((w) => w === v).length >= 2)
    return other && votes.filter((v) => v === own).length <= 1 ? other : own
  })
  // Small islands go with what is round them.
  for (let pass = 0; pass < 3; pass++) for (const island of islands(near, out)) {
    if (island.length >= 120 || out[island[0]!] === 'clasp') continue
    const round = new Map<Part, number>()
    for (const t of island) for (const o of near[t]!) if (out[o] !== out[t]) round.set(out[o]!, (round.get(out[o]!) ?? 0) + 1)
    const [to] = [...round].sort((a, b) => b[1] - a[1])[0] ?? []
    if (to) for (const t of island) out[t] = to
  }
  return out
}

/** The triangles across every edge. */
export function neighbours(index: ArrayLike<number>, weld: ArrayLike<number>) {
  const near: number[][] = Array.from({ length: index.length / 3 }, () => []), edges = new Map<string, number[]>()
  for (let t = 0; t < near.length; t++) for (let k = 0; k < 3; k++) {
    const a = weld[index[t * 3 + k]!]!, b = weld[index[t * 3 + ((k + 1) % 3)]!]!, key = a < b ? a + ',' + b : b + ',' + a
    const others = edges.get(key) ?? []
    for (const o of others) { near[t]!.push(o); near[o]!.push(t) }
    edges.set(key, [...others, t])
  }
  return near
}

function islands(near: number[][], of: readonly Part[]) {
  const seen = new Uint8Array(near.length), out: number[][] = []
  for (let t = 0; t < near.length; t++) {
    if (seen[t]) continue
    const island = [t]
    seen[t] = 1
    for (const i of island) for (const o of near[i]!) if (!seen[o] && of[o] === of[t]) { seen[o] = 1; island.push(o) }
    out.push(island)
  }
  return out
}
