// The four market-day stalls (fair-places.ts), in each pitch's own frame: x
// along the counter, +z toward the customers, y 0 the ground at its middle.
// Trestles, poles and cloth that came on a cart or a boat and go again.
import { Color, Vector3 } from 'three'
import { antler, axeHead, beads, chain, cheese, crock, fleece, folded, hank, heap, ironBar, kettle, knife, limb, loaf, pelt, peltStack, scales, stockfish } from './fair-goods.ts'
import { counter, type Pitch } from './fair-places.ts'
import { palette, type Joinery } from './joinery.ts'
import { basket, blend, cord, sack } from './wares.ts'

type V = Vector3
type Ground = (x: number, z: number) => number
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1)
const top = counter.h
const hemp = 0xa38a5e

/** Two trestles and the boards laid over them. */
function table(j: Joinery, w: number, ground: Ground) {
  const deep = counter.d, z = counter.z, rows = 4
  for (const x of [-w / 2 + 0.34, w / 2 - 0.34]) {
    const wood = () => j.tone(palette.warm, 0.14)
    j.log(v(x, top - 0.075, z - deep / 2 + 0.01), v(x, top - 0.075, z + deep / 2 - 0.02), 0.034, wood(), { sides: 14, joints: 4, crook: 0.05, groove: 0.15 })
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      const foot = v(x + e * 0.2, 0, z + s * (deep / 2 + 0.02))
      foot.y = ground(foot.x, foot.z) - 0.05
      j.log(foot, v(x + e * 0.025, top - 0.065, z + s * (deep / 2 - 0.1)), 0.022, wood(), { sides: 12, joints: 4, crook: 0.07, groove: 0.1 })
    }
    for (const s of [-1, 1]) j.log(v(x - 0.13, 0.33, z + s * (deep / 2 - 0.045)), v(x + 0.13, 0.33, z + s * (deep / 2 - 0.045)), 0.014, wood(), { sides: 10, joints: 2, groove: 0.1 })
  }
  for (let i = 0; i < rows; i++) {
    const wide = deep / rows, at = z - deep / 2 + wide * (i + 0.5), a = (j.rng() - 0.5) * 0.05
    j.piece('wood', v(-w / 2 + a, top - 0.018, at), v(w / 2 + a * 0.6, top - 0.018, at), Z, Y, [wide / 2 - 0.004, 0.018], j.tone(palette.grey, 0.16), { rough: 0.004 })
  }
}

/** Cloth over the counter that hangs down in front in folds. */
function runner(j: Joinery, w: number, dye: number, edge: number, hang = 0.44) {
  const nx = j.plain ? 6 : 78, flat = j.plain ? 1 : 8, drop = j.plain ? 2 : 16, deep = counter.d, c = j.tone(dye, 0.05), trim = j.tone(edge, 0.05), seed = j.rng() * 9
  const rows = Array.from({ length: flat + drop + 1 }, (_, r) => Array.from({ length: nx + 1 }, (_, i) => {
    const x = (i / nx - 0.5) * w, k = r <= flat ? 0 : (r - flat) / drop
    if (!k) return v(x, top + 0.005 + 0.002 * Math.sin(x * 19 + r), counter.z - deep / 2 + 0.02 + (r / flat) * (deep - 0.01))
    const wave = Math.sin(x * 15 + seed + 0.9 * Math.sin(x * 4)) * 0.028 * k + Math.sin(x * 31 + seed) * 0.008 * k
    return v(x * (1 - 0.012 * k), top + 0.004 - hang * k - 0.012 * Math.sin(x * 3 + seed) * k, counter.z + deep / 2 + 0.012 + 0.012 * Math.min(1, k * 6) + wave)
  }))
  j.sheet('cloth', rows, (r, i) => {
    const k = r <= flat ? 0 : (r - flat) / drop, x = (i / nx - 0.5) * w
    const band = (k > 0.76 && k < 0.84) || (k > 0.88 && k < 0.93)
    return (band ? trim : c).clone().multiplyScalar(0.9 + (k ? 0.13 * Math.sin(x * 15 + seed + 0.9 * Math.sin(x * 4)) : 0.05) - 0.12 * k)
  }, true)
}

interface Awning {
  w: number
  /** Where it is tied, behind and in front: [z, height]. */
  back: readonly [number, number]
  front: readonly [number, number]
  /** Dyes of the lengths sewn together, in turn. */
  dyes: readonly number[]
  lengths: number
  /** How deep the front edge hangs, and whether it is cut in scallops. */
  hem?: number
  scallops?: boolean
  /** Squares of other cloth sewn over holes: [x, along, half size, dye]. */
  patches?: readonly (readonly [number, number, number, number])[]
}

/** A sewn cloth stretched over poles: sags between them, drawn at the ties. */
function awning(j: Joinery, { w, back, front, dyes, lengths, hem = 0.16, scallops = true, patches = [] }: Awning) {
  const fine = j.plain ? 1 : 9, nx = lengths * fine, slope = j.plain ? 3 : 18, seed = j.rng() * 9
  const tones = Array.from({ length: lengths }, (_, k) => j.tone(dyes[k % dyes.length]!, 0.07))
  const spot = (x: number, q: number) => {
    const between = Math.cos((x / w) * Math.PI * 2) * 0.5 - 0.5
    const y = back[1] + (front[1] - back[1]) * q - 0.085 * Math.sin(q * Math.PI) * (1 - 0.5 * (2 * x / w) ** 2) + 0.05 * between * (q * q + (1 - q) ** 2) * 0.9
    return v(x * (1 - 0.018 * Math.sin(q * Math.PI)), y + 0.008 * Math.sin(x * 11 + seed) * Math.sin(q * 7), back[0] + (front[0] - back[0]) * q)
  }
  const drop = j.plain ? 1 : 7, cut = (x: number) => (scallops ? 0.72 + 0.28 * Math.abs(Math.sin((x / w + 0.5) * lengths * Math.PI)) : 1)
  const rows = Array.from({ length: slope + drop + 1 }, (_, r) => Array.from({ length: nx + 1 }, (_, i) => {
    const x = (i / nx - 0.5) * w, k = Math.max(0, r - slope) / drop, p = spot(x, Math.min(1, r / slope))
    p.y -= k * hem * cut(x)
    p.z += 0.02 * Math.min(1, k * 5) + 0.018 * k * Math.sin(x * 9 + seed) + 0.01 * k * Math.sin(x * 21)
    return p
  }))
  // Each length is its own strip so that the colours meet in a clean seam.
  for (let l = 0; l < lengths; l++) {
    const strip = rows.map((row) => row.slice(l * fine, (l + 1) * fine + 1))
    j.sheet('cloth', strip, (r, i) => {
      const seam = !j.plain && (i === 0 || i === fine), k = r / (slope + drop)
      return tones[l]!.clone().multiplyScalar((seam ? 0.7 : 0.96) * (0.9 + 0.1 * Math.sin(r * 0.7 + l * 2.3) * Math.sin(i * 0.9 + seed)) * (r > slope ? 0.9 : 1) * (k < 0.05 ? 0.82 : 1))
    }, true)
  }
  if (j.plain) return
  for (const [x, q, half, dye] of patches) {
    const c = j.tone(dye, 0.06), n = 6
    j.sheet('cloth', Array.from({ length: n + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, i) =>
      spot(x + ((i / n) * 2 - 1) * half, q + (((r / n) * 2 - 1) * half) / 2.1).add(v(0, 0.006, 0)))),
      (r, i) => c.clone().multiplyScalar(r % n && i % n ? 0.95 : 0.66), true)
  }
  // A rope sewn into the edges.
  const edge = (row: number) => rows[row]!.filter((_, i) => i % 3 === 0)
  cord(j, edge(0), 0.009, new Color(hemp), { fine: 2 })
  for (const i of [0, nx]) cord(j, rows.slice(0, slope + 1).filter((_, r) => r % 3 === 0).map((row) => row[i]!), 0.009, new Color(hemp), { fine: 2 })
}

/** Turns of cord round an upright pole. */
function lashing(j: Joinery, at: V, radius: number, turns = 5) {
  cord(j, Array.from({ length: turns * 7 }, (_, i) => at.clone().add(v(Math.cos(i * 0.9) * radius, (i / (turns * 7) - 0.5) * 0.085 + 0.006 * Math.sin(i * 2.1), Math.sin(i * 0.9) * radius))), 0.0062, new Color(hemp), { fine: 2, sides: 6 })
}

/** Four poles with cross poles between them, lashed, and stays to pegs. */
function frame(j: Joinery, w: number, back: readonly [number, number], front: readonly [number, number], ground: Ground, color = 0x7d6448) {
  const wood = () => j.tone(color, 0.14)
  for (const [z, h] of [back, front]) {
    for (const s of [-1, 1]) {
      const x = (s * w) / 2, y = ground(x, z)
      j.log(v(x + s * 0.03, y - 0.3, z), v(x, h + 0.13, z), 0.034, wood(), { sides: 16, joints: 7, crook: 0.06, groove: 0.08 })
      lashing(j, v(x, h - 0.015, z), 0.042)
      // The stay goes out to the side and to its own end.
      const peg = v(x + s * 0.62, 0, z + (z > 0 ? 0.35 : -0.55))
      peg.y = ground(peg.x, peg.z)
      const from = v(x, h + 0.03, z)
      cord(j, Array.from({ length: 6 }, (_, i) => from.clone().lerp(peg.clone().add(v(0, 0.07, 0)), i / 5).add(v(0, -0.035 * Math.sin((i / 5) * Math.PI), 0))), 0.0068, new Color(hemp), { fine: 4 })
      j.log(peg.clone().add(v(-s * 0.04, -0.12, 0)), peg.clone().add(v(s * 0.035, 0.12, 0)), 0.015, wood(), { sides: 10, joints: 2, groove: 0.1 })
    }
    j.log(v(-w / 2 - 0.14, h - 0.012, z), v(w / 2 + 0.14, h + 0.012, z), 0.027, wood(), { sides: 14, joints: 8, crook: 0.05, groove: 0.08 })
  }
}

/** Trodden straw round the stall. */
function straw(j: Joinery, ground: Ground, w: number, count = 260) {
  if (j.plain) return
  for (let i = 0; i < count; i++) {
    const x = (j.rng() - 0.5) * (w + 0.9), z = -0.9 + j.rng() * 2.5, a = j.rng() * Math.PI, l = 0.06 + 0.1 * j.rng(), y = ground(x, z) + 0.012 + 0.018 * j.rng()
    const d = v(Math.cos(a) * l, (j.rng() - 0.5) * 0.02, Math.sin(a) * l), s = v(-d.z, 0, d.x).normalize().multiplyScalar(0.0028)
    const p = v(x, y, z), c = j.tone(0xb79a5a, 0.22)
    j.face('plain', [p.clone().sub(s), p.clone().add(d).sub(s), p.clone().add(d).add(s), p.clone().add(s)], p.clone().add(v(0, -1, 0)), c)
  }
}

/** A box of thin boards, open at the top. */
function crate(j: Joinery, at: V, w: number, d: number, h: number, color: number = palette.pale) {
  const t = 0.012
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      j.piece('wood', at.clone().add(v(-w / 2, h * (0.25 + 0.5 * k), s * (d / 2 - t))), at.clone().add(v(w / 2, h * (0.25 + 0.5 * k), s * (d / 2 - t))), Z, Y, [t / 2, h * 0.24], j.tone(color, 0.14), { rough: 0.002 })
      j.piece('wood', at.clone().add(v(s * (w / 2 - t), h * (0.25 + 0.5 * k), -d / 2 + t)), at.clone().add(v(s * (w / 2 - t), h * (0.25 + 0.5 * k), d / 2 - t)), X, Y, [t / 2, h * 0.24], j.tone(color, 0.14), { rough: 0.002 })
    }
    for (const e of [-1, 1]) j.board(at.x + s * (w / 2 - 0.022), at.y + h / 2, at.z + e * (d / 2 - 0.022), 0.02, h * 0.98, 0.02, palette.dark)
  }
  j.piece('wood', at.clone().add(v(-w / 2 + t, 0.008, 0)), at.clone().add(v(w / 2 - t, 0.008, 0)), Z, Y, [d / 2 - t, 0.006], new Color(0x5a4430))
}

/** Bread, cheese, butter, wool and cloth from three farms in the hills. */
function gyda(j: Joinery, ground: Ground, w: number) {
  const span = w + 0.32, back = [-1.02, 2.02] as const, front = [1.12, 2.36] as const
  table(j, w, ground)
  runner(j, w - 0.5, 0xcbbb95, 0x8b3a2a, 0.4)
  frame(j, span, back, front, ground)
  awning(j, { w: span + 0.2, back, front: [front[0] + 0.05, front[1] + 0.03], dyes: [0xc28a2e, 0xd9ccaa], lengths: 9, hem: 0.2 })
  // Loaves leaning in their crate and stacked beside it.
  const y = top + 0.006
  crate(j, v(-0.82, y, 0.62), 0.6, 0.42, 0.14)
  for (const [x, z, r, s] of [[-0.98, 0.535, 0.11, 1], [-0.7, 0.53, 0.108, 2], [-0.96, 0.7, 0.108, 3], [-0.68, 0.705, 0.11, 4]] as const) loaf(j, v(x, y + 0.02, z), r, { yaw: s, color: s % 2 ? 0x9c6130 : 0x85502a })
  for (const [x, z, r, s] of [[-0.86, 0.6, 0.12, 5], [-0.66, 0.65, 0.105, 6]] as const) loaf(j, v(x, y + 0.105, z), r, { yaw: s, color: 0xa56a35 })
  loaf(j, v(-0.36, y, 0.76), 0.13, { yaw: 0.6 })
  loaf(j, v(-0.35, y + 0.058, 0.74), 0.12, { yaw: 1.9, color: 0x4a2a20, dark: 0x25130f })
  // Cheeses: a big one that has been cut, small ones in a pile.
  j.board(0.06, y + 0.012, 0.66, 0.44, 0.024, 0.34, 0x86603c)
  cheese(j, v(0.06, y + 0.024, 0.66), 0.145, 0.105, { open: 0.85, yaw: 0.9 })
  for (const [x, h, z, r] of [[0.4, 0, 0.8, 0.075], [0.41, 0.066, 0.795, 0.072], [0.4, 0.132, 0.8, 0.069], [0.56, 0, 0.77, 0.076], [0.55, 0.067, 0.775, 0.07]] as const) cheese(j, v(x, y + h, z), r, 0.064, { rind: 0xc79a4c })
  knife(j, v(0.2, y + 0.026, 0.86), 0.24, 0.25)
  for (const [x, z, r, h, cloth] of [[-0.3, 0.42, 0.075, 0.17, 0xd9ceb2], [-0.12, 0.36, 0.068, 0.15, 0x9a4534], [0.32, 0.38, 0.085, 0.19, 0xd9ceb2]] as const) crock(j, v(x, y, z), r, h, { cloth, color: 0x80563a })
  // Eggs in a basket, on chaff.
  basket(j, v(0.88, y, 0.62), 0.135, 0.13, { handle: true })
  if (!j.plain) {
    heap(j, v(0.88, y + 0.05, 0.62), 0.13, 0.03, 0xb39655, 0)
    for (let k = 0; k < 19; k++) {
      const a = k * 2.4, r = 0.026 * Math.sqrt(k) * 0.98
      j.ball('plain', v(0.88 + Math.cos(a) * r, y + 0.115 + 0.022 * (1 - (r / 0.12) ** 2), 0.62 + Math.sin(a) * r), 0.0235, blend(0xe8dcc6, 0xb98a62, j.rng() ** 1.6), { sides: 16, tall: 1.24, foot: 0.74 })
    }
  }
  folded(j, v(1.1, y, 0.42), 0.32, 0.26, [0x3f5a6e, 0xb8a988, 0x7d3529, 0x7a7d49])
  // Yarn over the front pole, fleeces on a bench behind and in a basket.
  const dyes = [0x8c3425, 0xc28a2e, 0x35536b, 0xd2c6a6, 0x6e7541, 0x5d3b55, 0xa9613a]
  for (let k = 0; k < 7; k++) hank(j, v(-1.12 + k * 0.105 + 0.02 * j.rng(), front[1] - 0.03, front[0] - 0.03), 0.36 + 0.06 * j.rng(), dyes[k]!)
  basket(j, v(-0.95, ground(-0.95, -0.8), -0.8), 0.29, 0.42, { color: 0x8a6a42 })
  if (!j.plain) for (const [x, z, h, a] of [[-1.03, -0.78, 0.33, 0.3], [-0.83, -0.86, 0.34, 1.5], [-0.92, -0.7, 0.47, 2.4]] as const) fleece(j, v(x, ground(-0.95, -0.8) + h, z), 0.14, { yaw: a, color: a > 2 ? 0x6e5f50 : 0xd0c5aa })
  sack(j, v(0.7, ground(0.7, -0.66), -0.66), 0.22, 0.62, { color: 0xb09c78 })
  sack(j, v(1.1, ground(1.1, -0.6), -0.6), 0.2, 0.5, { color: 0xa08c6c, yaw: 1 })
  straw(j, ground, w)
}

/** Salt in open sacks, stockfish from the poles, and a tray of amber. */
function thorgils(j: Joinery, ground: Ground, w: number) {
  const span = w + 0.32, back = [-1.02, 2.08] as const, front = [1.12, 2.3] as const, y = top
  table(j, w, ground)
  frame(j, span, back, front, ground, 0x6d5a45)
  awning(j, { w: span + 0.16, back, front: [front[0] + 0.03, front[1] + 0.03], dyes: [0x50636f, 0x4a5c69, 0xc4b99f], lengths: 6, hem: 0.12, scallops: false, patches: [[-0.6, 0.42, 0.13, 0x8a7a5e], [0.75, 0.7, 0.1, 0x364b5c]] })
  // Stockfish in pairs, tails tied over the front pole.
  for (let k = 0; k < 9; k++) {
    const x = -1.14 + k * 0.145 + 0.02 * j.rng(), long = 0.46 + 0.12 * j.rng(), a = (j.rng() - 0.5) * 0.9
    const at = v(x, front[1] - 0.045, front[0] - 0.035)
    stockfish(j, at, long, v(Math.cos(a), 0, Math.sin(a)), v(-Math.sin(a), 0, Math.cos(a)))
    cord(j, [at.clone().add(v(0, -0.02, 0)), v(x, front[1] + 0.03, front[0]), at.clone().add(v(0.012, -0.025, -0.01))], 0.0034, new Color(hemp), { fine: 4, sides: 5 })
  }
  // The salt tub on the counter with its scoop, and the balance.
  j.turned('wood', -0.72, y, 0.56, [[0.2, 0], [0.225, 0.08], [0.24, 0.19], [0.226, 0.19], [0.21, 0.1], [0, 0.1]], (i) => new Color(0x8f6a45).multiplyScalar(0.8 + 0.3 * Math.abs(Math.sin(i * 2.7))), 26)
  for (const h of [0.035, 0.15]) j.turned('plain', -0.72, y, 0.56, [[0.212 + h * 0.14, h - 0.011], [0.215 + h * 0.14, h + 0.011]], new Color(0x3b3835), 26)
  heap(j, v(-0.72, y + 0.13, 0.56), 0.205, 0.13)
  limb(j, [[v(-0.68, y + 0.21, 0.6), 0.026], [v(-0.62, y + 0.235, 0.66), 0.02], [v(-0.57, y + 0.27, 0.71), 0.0095], [v(-0.46, y + 0.32, 0.79), 0.011]], (t, a) => new Color(0x9c7446).multiplyScalar(0.85 + 0.12 * Math.sin(a * 2 + t * 9)))
  scales(j, v(-0.12, y, 0.5), 0.5)
  // Amber laid out on dark cloth.
  folded(j, v(0.44, y, 0.66), 0.42, 0.34, [0x23262f], 0.02)
  for (let k = 0; k < 4; k++) {
    const x = 0.32 + k * 0.08, line = Array.from({ length: 12 }, (_, i) => { const a = (i / 11) * Math.PI * 1.9 + 0.2; return v(x + Math.sin(a) * 0.028, y + 0.028, 0.66 + Math.cos(a) * (0.12 - 0.01 * k)) })
    beads(j, line, 0.0078 + 0.0012 * (k % 3))
  }
  for (const [x, z, s] of [[0.6, 0.74, 0.02], [0.61, 0.6, 0.016], [0.27, 0.8, 0.017]] as const) if (!j.plain) j.ball('plain', v(x, y + 0.03, z), s, new Color(0xc4701c), { lumps: 0.16, sides: 18, tall: 0.7, foot: 0.7 })
  // Coils of line and floats.
  for (const [x, z, r] of [[0.92, 0.5, 0.105], [1.02, 0.76, 0.09]] as const)
    cord(j, Array.from({ length: 64 }, (_, i) => v(x + Math.cos(i * 0.62) * r * (1 + 0.1 * Math.sin(i * 1.7)), y + 0.012 + i * 0.0011, z + Math.sin(i * 0.62) * r * (1 + 0.1 * Math.cos(i * 1.3)))), 0.0062, new Color(0xb39c70), { fine: 2, sides: 6 })
  // Behind and beside: the barrel, and sacks with their necks rolled down.
  j.barrel(0.86, ground(0.86, -0.86), -0.86, 0.76, 0.3)
  for (const [x, z, r] of [[-0.5, 1.24, 0.21], [0.02, 1.27, 0.2]] as const) openSack(j, v(x, ground(x, z), z), r, 0.46)
  sack(j, v(-0.9, ground(-0.9, -0.66), -0.66), 0.24, 0.66, { color: 0xb8ab8d })
  straw(j, ground, w, 160)
}

/** A sack with its neck rolled down, full of salt. */
function openSack(j: Joinery, at: V, radius: number, height: number) {
  const c = j.tone(0xd2c4a2, 0.06), seed = j.rng() * 9, sides = j.plain ? 8 : 48, rings = j.plain ? 4 : 28
  const roll = 0.032
  const rows = Array.from({ length: rings + 1 }, (_, k) => {
    const t = k / rings, body = Math.min(1, t / 0.74), lip = Math.max(0, (t - 0.74) / 0.26) * Math.PI * 1.7
    return Array.from({ length: sides + 1 }, (_, i) => {
      const a = turn(i, sides), fold = (0.012 + 0.03 * body) * Math.sin(a * 9 + seed + t * 3) + 0.03 * Math.sin(a * 3 - seed)
      const wall = radius * (0.78 + 0.28 * Math.sin(Math.PI * (0.1 + body * 0.74)) ** 0.8) * (1 + fold + 0.035 * Math.sin(body * 9 + 2 * Math.sin(a + seed)) * (1 - body))
      const r = wall + (lip ? roll * (Math.cos(lip) - 1) * -1 : 0), y = height * body + (lip ? roll * Math.sin(lip) : 0)
      return at.clone().add(v(Math.cos(a) * r, y, Math.sin(a) * r * 0.94))
    })
  })
  j.sheet('cloth', rows, (k, i) => c.clone().multiplyScalar((0.66 + 0.34 * Math.min(1, (k / rings) * 2.4)) * (0.9 + 0.12 * Math.sin(turn(i, sides) * 9 + seed))))
  heap(j, at.clone().add(v(0, height - 0.035, 0)), radius * 0.97, 0.11)
}
const turn = (i: number, sides: number) => ((i % sides) / sides) * Math.PI * 2

/** Furs over a rack and a table under the spruce, antlers, rolled hides. */
function kolbein(j: Joinery, ground: Ground, w: number) {
  const y = top
  table(j, w, ground)
  peltStack(j, v(-0.5, y, 0.56), 0.86, 0.66, [[0x5a4030, 0x8a6a4a], [0x8c8a86, 0xb9b5ab], [0x7c4a22, 0xb88a54]])
  peltStack(j, v(0.42, y, 0.6), 0.62, 0.56, [[0x2e2622, 0x54443a], [0xb7aea0, 0xd8d2c5]])
  antler(j, v(0.28, y + 0.075, 0.5), 0.42, 0.5)
  antler(j, v(0.62, y + 0.08, 0.78), 0.38, 2.7)
  // The rack: two crossed pairs and a long pole on the sunny side.
  const x = 1.52, h = 1.62
  for (const z of [-0.32, 1.02]) {
    for (const s of [-1, 1]) j.log(v(x + s * 0.34, ground(x + s * 0.34, z) - 0.12, z), v(x - s * 0.07, h + 0.12, z + s * 0.03), 0.027, j.tone(0x6d5640, 0.12), { sides: 14, joints: 6, crook: 0.07, groove: 0.08 })
    lashing(j, v(x, h - 0.03, z), 0.05, 4)
  }
  j.log(v(x, h, -0.52), v(x, h + 0.02, 1.22), 0.025, j.tone(0x7d6448, 0.12), { sides: 14, joints: 8, crook: 0.06, groove: 0.08 })
  // Fox, marten and white hare hang by the nose, toward the customers.
  const kinds = [
    { back: 0x8a4f26, flank: 0xb9895a, tail: 0.38, tip: 0xe6dccb, long: 0.76, wide: 0.32 },
    { back: 0x4a3222, flank: 0x6f5038, tail: 0.24, tip: 0x3a2618, long: 0.6, wide: 0.24 },
    { back: 0xb4b0a8, flank: 0xd8d3c8, tail: 0.38, tip: 0x7a7672, long: 0.78, wide: 0.33 },
    { back: 0x3a2b22, flank: 0x57412f, tail: 0.25, tip: 0x261a13, long: 0.58, wide: 0.25 },
    { back: 0x93572b, flank: 0xbf9264, tail: 0.38, tip: 0xe6dccb, long: 0.74, wide: 0.32 },
  ]
  kinds.forEach((kind, k) => {
    const z = -0.26 + k * 0.31, at = v(x - 0.035, h - 0.05, z)
    pelt(j, at, kind.long, kind.wide, Z, v(-1, 0, 0), kind)
    cord(j, [at.clone().add(v(0, -0.03, 0)), v(x - 0.028, h + 0.01, z), v(x + 0.015, h + 0.03, z), v(x + 0.03, h - 0.02, z + 0.01)], 0.0036, new Color(hemp), { fine: 4, sides: 5 })
  })
  // Hides rolled fur inward and tied, on the grass behind.
  for (const [a, z, r, c, lift] of [[-0.62, -0.74, 0.12, 0xbf9f74, 0], [-0.5, -0.5, 0.1, 0xa98660, 0], [-0.56, -0.63, 0.105, 0xcdb088, 0.17]] as const) {
    const n = j.plain ? 6 : 40, base = ground(a, z) + r * 0.8 + lift, seed = j.rng() * 9
    // Soft: pressed flat below, drawn in by the cords, open at the ends.
    const at = (t: number, q: number, k = 1) => {
      const x = (t - 0.5) * 0.84, tied = 0.13 * (Math.exp(-(((x + 0.2) / 0.035) ** 2)) + Math.exp(-(((x - 0.2) / 0.035) ** 2)))
      const R = r * k * (1 - tied) * (1 + 0.03 * Math.sin(3 * q + seed + 4 * t) + 0.02 * Math.sin(7 * q - 9 * t))
      return v(a + x, base + Math.sin(q) * R * (Math.sin(q) < 0 ? 0.78 : 0.9) - 0.02 * Math.sin(t * Math.PI), z + Math.cos(q) * R * 1.08 + 0.02 * Math.sin(t * 5 + seed))
    }
    const lap = (q: number) => Math.exp(-(((q - 1) / 0.07) ** 2))
    j.sheet('cloth', Array.from({ length: j.plain ? 3 : 29 }, (_, k, m = j.plain ? 2 : 28) => Array.from({ length: n + 1 }, (_, i) => at(k / m, turn(i, n)))),
      (k, i) => blend(c, 0x5a4028, 0.62 * lap(turn(i, n))).multiplyScalar(0.84 + 0.08 * Math.sin(k * 1.1 + i * 0.5 + seed) + 0.06 * Math.sin(i * 1.9)))
    for (const e of [0, 1]) j.sheet('cloth', Array.from({ length: 10 }, (_, k) => Array.from({ length: n + 1 }, (_, i) => at(e, turn(i, n), k / 9).add(v((e ? -1 : 1) * 0.035 * (1 - k / 9), 0, 0)))),
      (k, i) => blend(0x4a3322, c, (0.5 + 0.5 * Math.sin(k * 2.1 + turn(i, n))) ** 3).multiplyScalar(0.8), !e)
    for (const s of [-0.2, 0.2]) cord(j, Array.from({ length: 24 }, (_, i) => at(0.5 + (s + i * 0.0008) / 0.84, i * 0.62, 1.05)), 0.0052, new Color(hemp), { fine: 2, sides: 5 })
  }
  straw(j, ground, w, 120)
}

/** Bars, axe heads, knives, chain and kettles, and leather against sparks. */
function hroald(j: Joinery, ground: Ground, w: number) {
  const span = w + 0.32, back = [-1.02, 1.98] as const, front = [1.12, 2.28] as const, y = top
  table(j, w, ground)
  frame(j, span, back, front, ground, 0x5f4b38)
  awning(j, { w: span + 0.12, back, front: [front[0] + 0.03, front[1] + 0.03], dyes: [0x6b4c33, 0x5c4230, 0x745337], lengths: 5, hem: 0.1, scallops: false, patches: [[0.35, 0.55, 0.12, 0x8a6a4a], [-0.95, 0.3, 0.1, 0x4a3526]] })
  // Bars stacked crosswise.
  for (let layer = 0; layer < 3; layer++)
    for (let k = 0; k < 6 - layer; k++) {
      const a = v(-0.86, y + 0.012 + layer * 0.024, 0.6), o = (k - (5 - layer) / 2) * 0.036
      if (layer % 2) ironBar(j, a.clone().add(v(o * 2.2, 0, -0.17)), a.clone().add(v(o * 2.2 + 0.01, 0, 0.18)))
      else ironBar(j, a.clone().add(v(-0.25, 0, o * 1.7)), a.clone().add(v(0.26, 0, o * 1.7 + 0.01)))
    }
  // Axe heads in rows on a hide, knives beside them.
  peltStack(j, v(0, y, 0.6), 0.74, 0.6, [[0x6a4c30, 0x7d5d3e]])
  for (const [x, z, s, b] of [[-0.24, 0.4, 0.17, 0.35], [-0.24, 0.62, 0.18, 0.5], [-0.24, 0.84, 0.16, 0.2], [0.04, 0.42, 0.19, 0.55], [0.04, 0.68, 0.17, 0.3]] as const) axeHead(j, v(x, y + 0.036, z), s, 0.05 * Math.sin(z * 30), b)
  for (let k = 0; k < 5; k++) knife(j, v(0.42 + k * 0.07, y + 0.004, 0.86 - 0.02 * (k % 2)), 0.23 + 0.02 * (k % 3), Math.PI / 2 + 0.06 * Math.sin(k * 3))
  // Nails in a bowl; a whetstone.
  j.turned('wood', 0.5, y, 0.42, [[0.05, 0], [0.095, 0.03], [0.112, 0.062], [0.1, 0.062], [0.08, 0.03], [0, 0.026]], new Color(0x86603c), 28)
  if (!j.plain) for (let i = 0; i < 46; i++) {
    const a = j.rng() * 6.28, r = 0.07 * Math.sqrt(j.rng()), d = j.rng() * 6.28, at = v(0.5 + Math.cos(a) * r, y + 0.036 + 0.026 * j.rng(), 0.42 + Math.sin(a) * r)
    j.piece('plain', at, at.clone().add(v(Math.cos(d) * 0.045, 0.012 * (j.rng() - 0.3), Math.sin(d) * 0.045)), v(-Math.sin(d), 0, Math.cos(d)), Y, [0.0032, 0.0032], new Color(0x55524f).multiplyScalar(0.8 + 0.5 * j.rng()), { end: [0.0008, 0.0008] })
  }
  j.piece('stone', v(0.7, y + 0.014, 0.38), v(0.93, y + 0.014, 0.44), v(-0.25, 0, 0.97).normalize(), Y, [0.02, 0.013], j.tone(0x7b7c78, 0.05), { rough: 0.002 })
  kettle(j, v(1.02, y, 0.62), 0.17)
  // More kettles hang from the front pole, and a length of chain.
  for (const [x, r] of [[-1.05, 0.13], [-0.7, 0.105]] as const) {
    const at = v(x, front[1] - 0.2 - r * 1.32, front[0] - 0.03)
    kettle(j, at, r)
    cord(j, [v(x, at.y + r * 1.24, at.z), v(x + 0.004, at.y + r * 1.24 + 0.09, at.z), v(x, front[1] + 0.03, front[0])], 0.0055, new Color(hemp), { fine: 3 })
  }
  chain(j, [v(0.86, front[1] + 0.02, front[0] - 0.035), v(0.875, front[1] - 0.42, front[0] - 0.04), v(0.94, front[1] - 0.6, front[0] - 0.04), v(1.02, front[1] - 0.44, front[0] - 0.04), v(1.04, front[1] + 0.02, front[0] - 0.035)], 0.058)
  // Shafts for the axes stand in a barrel at the end; spears lean with them.
  const bx = -1.72, bz = 0.18, by = ground(bx, bz)
  j.barrel(bx, by, bz, 0.62, 0.26, { color: 0x6f5238 })
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, r = 0.05 + 0.02 * k ** 0.7, long = 0.78 + 0.2 * j.rng(), spear = k === 2 || k === 6
    const foot = v(bx + Math.cos(a) * r * 0.6, by + 0.5, bz + Math.sin(a) * r * 0.6), tip = foot.clone().add(v(Math.cos(a) * 0.12, spear ? 1.42 : long, Math.sin(a) * 0.12))
    j.log(foot, tip, 0.0165, j.tone(0xa07c50, 0.12), { sides: 12, joints: 4, crook: 0.05, groove: 0.05 })
    if (spear && !j.plain) {
      const d = tip.clone().sub(foot).normalize(), p = (t: number) => tip.clone().addScaledVector(d, t)
      limb(j, [[p(-0.08), 0.019], [p(0), 0.017], [p(0.05), 0.012], [p(0.08), 0.01]], () => new Color(0x4d4d52))
      const side = v(1, 0, 0).addScaledVector(d, -d.x).normalize(), out = v().crossVectors(d, side)
      for (const s of [1, -1]) j.sheet('plain', Array.from({ length: 13 }, (_, i) => { const t = i / 12, half = 0.034 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.8; return [p(0.07 + 0.24 * t).addScaledVector(side, -half), p(0.07 + 0.24 * t).addScaledVector(out, s * 0.007 * (1 - t)), p(0.07 + 0.24 * t).addScaledVector(side, half)] }), (_, i) => new Color(i === 1 ? 0x5d6065 : 0x84878b), s > 0)
    }
  }
  straw(j, ground, w, 140)
}

export const stallPlans: Record<Pitch['id'], (j: Joinery, ground: Ground, w: number) => void> = { gyda, thorgils, kolbein, hroald }
