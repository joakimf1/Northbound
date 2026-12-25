// What the traveller's own model lacks where something is taken off him, for
// tools/garments.ts: shoulders for his tunic under the fur, the skin of his
// neck and wrists, his trousers above the hem, and a cape of cloth.
import { Vector3 } from 'three'
import { cut, neighbours } from './garment-cut.ts'
import { borders, clip, Cloth, core, fewer, finer, longer, paint, piece, relax, slice, solid, split, under, type Body } from './garment-fit.ts'
import { colourAt, readSkin } from './garment-mesh.ts'
import { cutHead } from './head-cut.ts'
import { mirrored, swatch } from './garment-swatch.ts'

const his = 'meshy-traveller-male'
/** How far above the joint his sleeves end. */
const cuff = 0.022
export const own = await readSkin('public/assets/characters/' + his + '.glb'), ownParts = cut(own, his)
// The shreds of skin that run up into his cuffs are no use without them.
for (const side of [1, -1]) {
  const at = (name: string) => own.rest.get((side > 0 ? 'Left' : 'Right') + name)!, up = at('ForeArm').clone().sub(at('Hand')).normalize()
  const shred = (t: number) => [0, 1, 2].some((k) => {
    const p = new Vector3().fromArray(own.at, own.index[t * 3 + k]! * 3).sub(at('Hand')), high = p.dot(up)
    return high > cuff || (high > -0.008 && p.addScaledVector(up, -high).length() > 0.037)
  })
  ownParts.forEach((part, t) => { if (part === 'hand' && spot(t)[0] * side > 0 && shred(t)) ownParts[t] = 'top' })
}

/** Colour in the middle of a triangle of his own skin, 0 to 255. */
function tone(t: number) {
  const [u, v] = [0, 1].map((k) => [0, 1, 2].reduce((sum, n) => sum + own.uv[own.index[t * 3 + n]! * 2 + k]! / 3, 0)) as [number, number]
  return colourAt(own.picture, u, v, 2)
}
function spot(t: number) {
  return [0, 1, 2].map((k) => [0, 1, 2].reduce((sum, n) => sum + own.at[own.index[t * 3 + n]! * 3 + k]! / 3, 0)) as [number, number, number]
}

/** The opening of his tunic, wrapped flat round the neck: how far round, how high. */
const opening = [[0.0065, 1.3], [0.0115, 1.411], [0.0225, 1.4775], [0.085, 1.505], [0.15, 1.527], [0.2, 1.541], [0.29, 1.545]] as const
/** How far outside that opening a place is, by the wrap. */
function beyond({ x, y, z }: Vector3) {
  const w = Math.abs(0.085 * Math.atan2(x, z - 0.02))
  let near = Infinity, side = 1
  for (let i = 1; i < opening.length; i++) {
    const [a, b] = opening[i - 1]!, [c, d] = opening[i]!, u = c - a, v = d - b
    const t = Math.min(1, Math.max(0, ((w - a) * u + (y - b) * v) / (u * u + v * v))), dx = w - a - u * t, dy = y - b - v * t, far = Math.hypot(dx, dy)
    if (far < near) { near = far; side = u * dy - v * dx < 0 ? 1 : -1 }
  }
  return near * side
}

/** Places in his own picture that can be laid anywhere. */
const blue = await swatch(own, [30, 44, 74], 0.098)
/** Over the shoulder from the chest to the back, as the weave runs. */
function drop({ y, z }: Vector3, front: boolean) {
  const high = 1.4, r = 0.11
  if (y < high) return front ? y - high : r * Math.PI + high - y
  return r * Math.atan2(y - high, z - 0.005)
}
const woolen = (p: Vector3, middle: Vector3) => blue(p.x, drop(p, middle.z > 0.005))
/** The braid down the left of the opening: how far from the edge, how wide, and how long before it turns. */
const braid = { from: 0.0095, wide: 0.019, long: 0.064 }
function braided(across: number, on: number): [number, number] {
  across = Math.min(1, Math.max(0, across))
  const y = 118 + 146 * mirrored(on / braid.long), inner = 277 - (y - 115) * 0.18, outer = 219.5 - (y - 115) * 0.133
  return [0.47 + (inner + (outer - inner) * across) * 0.000203, 0.78 + y * 0.000203]
}

/** Rings of triangles inwards from the open edge. */
function depth(cloth: Cloth, edge: Set<number>, weld: Uint32Array) {
  const deep = new Map([...edge].map((i) => [i, 0]))
  for (let ring = 1, grown = true; grown; ring++) {
    grown = false
    for (let t = 0; t < cloth.index.length; t += 3) {
      const v = [0, 1, 2].map((k) => weld[cloth.index[t + k]!]!)
      if (v.some((i) => deep.get(i) === ring - 1)) for (const i of v) if (!deep.has(i)) { deep.set(i, ring); grown = true }
    }
  }
  return deep
}

/** Where the thong ran between the clasps. */
const thong = (p: Vector3) => Math.abs(p.x) < 0.108 && p.y > 1.375 && p.y < 1.465 && p.z > 0

/**
 * What lies under the fur: its own triangles, drawn tight over a body in a
 * tunic, with the front of the collar, which the fur and the clasps have
 * stained, as it is.
 */
function shoulders(over: Cloth, body: Body) {
  const near = neighbours(own.index, own.weld), covered = (t: number) => ownParts[t] === 'cape' || ownParts[t] === 'clasp'
  const under = new Set(ownParts.flatMap((_, t) => (covered(t) ? [t] : []))), still = new Set<number>(), spare = new Set<number>()
  // The fur has left its colour on the tunic round it.
  for (let ring = 0; ring < 9; ring++) for (const t of [...under]) for (const o of near[t]!) {
    if (ownParts[o] !== 'top' || under.has(o)) continue
    const [x, y, z] = spot(o), [r, , b] = tone(o)
    if (y > 1.1 && !(Math.abs(x) < 0.075 && z > 0.05) && (ring < 4 || b - r < 8)) under.add(o)
  }
  ownParts.forEach((part, t) => {
    const [x, y, z] = spot(t)
    if (part !== 'top' || under.has(t) || Math.abs(x) > 0.21) return
    // The front above the thong, but for the braid below it, and all the back.
    if (z > 0 ? y > 1.4085 || (y > 1.35 && Math.abs(x) > 0.047 && Math.abs(x) < 0.12) : y > 1.1) { under.add(t); (z > 0 ? still : spare).add(t) }
  })
  // Nor may scraps of the tunic be left between.
  const seen = new Set<number>()
  ownParts.forEach((part, start) => {
    if (part !== 'top' || under.has(start) || seen.has(start)) return
    const island = [start]
    seen.add(start)
    for (const t of island) for (const o of near[t]!) if (ownParts[o] === 'top' && !under.has(o) && !seen.has(o)) { seen.add(o); island.push(o) }
    if (island.length < 150 && island.every((t) => spot(t)[1] > 1.1)) for (const t of island) under.add(t)
  })
  const fill = piece(own, (t) => under.has(t)), rest = piece(own, (t) => !under.has(t))
  // The edge is held by what it grows out of.
  const place = (p: Vector3) => p.toArray().map((v) => v.toFixed(5)).join()
  const fixed = new Set(rest.at.map(place))
  for (const p of piece(own, (t) => still.has(t)).at) fixed.add(place(p))
  const weld = fill.weld(), edge = new Set<number>(), sewn = new Set(piece(own, (t) => spare.has(t)).at.map(place))
  fill.at.forEach((p, i) => { if (fixed.has(place(p))) edge.add(weld[i]!) })
  const deep = depth(fill, edge, weld), target = solid(over), inside = core(body), way = new Vector3()
  const lay = (p: Vector3, share: number) => {
    const from = inside(p), far = way.subVectors(p, from).length()
    if (far < 0.01) return
    const hit = target.hits(from, way.divideScalar(far), 0.3).at(-1)
    if (hit !== undefined) p.addScaledVector(way, (hit - far) * share)
  }
  // The thong only closes over.
  const bound = fill.at.map((p) => thong(p)), low = fill.at.map((p) => (p.z < 0.02 ? Math.min(1, Math.max(0, (p.y - 1.2) / 0.13)) : 1))
  fill.at.forEach((p, i) => { if (!edge.has(weld[i]!) && !bound[i] && !sewn.has(place(p))) lay(p, 1) })
  const held = (i: number) => (edge.has(weld[i]!) ? 0 : 1), sure = (i: number) => (bound[i] ? 0 : low[i]! * Math.min(1, (deep.get(weld[i]!) ?? 9) / 7))
  // The fur hangs over the tunic behind; that fold has to come out first.
  relax(fill, 320, (i) => (low[i]! < 1 || bound[i] ? 0.8 * held(i) : 0))
  relax(fill, 110, (i) => 0.7 * held(i), (p, i) => { if (sure(i)) lay(p, 0.8 * sure(i)) })
  relax(fill, 12, (i) => 0.5 * held(i))
  return { fill, under }
}

/** Along the normals, `by` metres, or as far as `by` says. */
function swollen(cloth: Cloth, by: (p: Vector3) => number) {
  const normals = cloth.normals()
  cloth.at = cloth.at.map((p, i) => p.clone().addScaledVector(normals[i]!, by(p)))
  return cloth
}

/** Its normals, as his own skin has them where they meet. */
function joined(cloth: Cloth) {
  const place = (p: Vector3) => p.toArray().map((v) => v.toFixed(4)).join(), his = new Map<string, Vector3>()
  for (let i = 0; i < own.at.length; i += 3) his.set(place(new Vector3().fromArray(own.at, i)), new Vector3().fromArray(own.normal, i))
  const edge = new Set(borders(cloth).flat()), weld = cloth.weld()
  return cloth.normals().map((n, i) => (edge.has(weld[i]!) && !thong(cloth.at[i]!) && his.get(place(cloth.at[i]!))) || n)
}

// Where the wool lies on his neck behind, and where it opens in front.
const front = (p: Vector3) => Math.min(1, Math.max(0, (p.z - 0.045) / 0.02))
const behind = (p: Vector3) => Math.min(1, Math.max(0, (0.075 - p.z) / 0.05))
const ramp = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** How far each place is from the nearest of `line`. */
function from(line: readonly Vector3[]) {
  return (p: Vector3) => {
    let far = Infinity
    for (const q of line) far = Math.min(far, q.distanceTo(p))
    return far
  }
}

/** The wool of his tunic over `fill`, with the braid of the opening on round the neck. */
function wool(fill: Cloth) {
  // In front the wool has its own edge, but for where the thong was.
  const cloth = clip(fill, (p) => (front(p) && !(p.y > 1.4 && p.y < 1.432) ? Math.max(beyond(p), front(p) * 0.004) : beyond(p)))
  const round = from(borders(cloth).flat().map((i) => cloth.at[i]!).filter((p) => Math.abs(beyond(p)) < 0.002))
  const far = (p: Vector3) => {
    if (front(p) > 0.5 && p.y < 1.4075) return 1
    const flat = Math.max(0, beyond(p))
    return front(p) < 1 ? round(p) * (1 - front(p)) + flat * front(p) : flat
  }
  const along = (p: Vector3) => 0.085 * Math.atan2(p.x, p.z - 0.02) + (Math.abs(p.x) < 0.045 && p.z > 0 ? Math.sign(p.x) * p.y : 0)
  // A thin hem to it where it lies on the neck.
  const raised = swollen(cloth, (p) => 0.004 * behind(p) * Math.max(0, 1 - far(p) / 0.05))
  const [lip, trim, rest] = split(raised, far, [braid.from, braid.from + braid.wide]) as [Cloth, Cloth, Cloth]
  const plain = slice(slice(lip.append(rest), (p) => p.x, blue.step), (p) => drop(p, p.z > 0.005), blue.step)
  return paint(plain, woolen).append(paint(slice(trim, along, braid.long), (p) => braided((far(p) - braid.from) / braid.wide, along(p))))
}

const place = (p: Vector3) => p.toArray().map((v) => v.toFixed(5)).join()
/** What of the skin of his own head stays whatever hair he has: its edge holds the skin beside it. */
const headed = cutHead(own, (t) => ownParts[t] === 'head'), stays = new Set(piece(own, (t) => ownParts[t] === 'head' && headed.get(t) !== 'crown').at.map(place))
/** The skin of his nape, on down inside whatever he has on, and up under his hair rather than out to its tips. */
function nape(fill: Cloth) {
  const bare = clip(clip(fill, (p) => 0.06 - 0.03 * ramp(p.z, -0.05, 0) - beyond(p)), (p) => 0.02 - p.z)
  const cloth = swollen(bare, (p) => -(0.004 * ramp(beyond(p), -0.004, 0.012) + 0.015 * ramp(beyond(p), 0.012, 0.055)))
  const neck = solid(cloth), weld = cloth.weld(), edge = new Set(borders(cloth).flat().map((i) => weld[i]!)), middle = new Vector3(0, 0, 0.02), low = 1.572, out = new Vector3()
  const wide = (round: number) => neck.hits(middle.clone().setY(low), out.set(Math.sin(round), 0, Math.cos(round)), 0.12).at(-1)
  cloth.at = cloth.at.map((p, i) => {
    if (p.y < low + 0.008 || stays.has(place(p))) return p
    const round = Math.atan2(p.x - middle.x, p.z - middle.z), near = [-0.3, -0.15, 0, 0.15, 0.3].flatMap((by) => wide(round + by) ?? []), rises = edge.has(weld[i]!)
    const far = Math.min(Math.hypot(p.x - middle.x, p.z - middle.z), near.reduce((sum, v) => sum + v / near.length, 0) - (rises ? 0.002 : 0))
    return new Vector3(middle.x + Math.sin(round) * far, rises ? 1.614 : p.y, middle.z + Math.cos(round) * far)
  })
  return cloth
}

/** Rings on from an open edge of `from`, each laid by `on`. */
function further(from: Cloth, loop: readonly number[], closed: boolean, rings: readonly ((p: Vector3, i: number, all: readonly Vector3[]) => Vector3)[]) {
  const out = new Cloth()
  let line = loop.map((i) => from.at[i]!.clone())
  const rows = rings.map((on) => {
    line = line.map(on)
    return line.map((p, n) => out.add(p.clone(), [0, 0], from.weights[loop[n]!]!.slice()))
  })
  for (let r = 1; r < rows.length; r++) for (let n = 0; n < loop.length - (closed ? 0 : 1); n++) {
    const m = (n + 1) % loop.length, [a, b, c, d] = [rows[r - 1]![n]!, rows[r - 1]![m]!, rows[r]![n]!, rows[r]![m]!]
    out.index.push(a, c, b, b, c, d)
  }
  return out
}

/** What shows of him in the opening of his own tunic, which has left its shadow there. */
const bib = (t: number) => {
  const [x, y, z] = spot(t)
  if (ownParts[t] !== 'head' || z < 0) return false
  return y < 1.494 + 2.6 * x * x + Math.max(0, 0.05 - z) * 0.5 || (y < 1.53 && tone(t)[0] < 160)
}
/** The skin of his chest instead, from above that opening on down. */
function chest(body: Body, over: Cloth) {
  const head = piece(own, (t) => ownParts[t] === 'head' && !bib(t)), weld = head.weld(), normals = head.normals(), inside = core(body), target = solid(over)
  const seen = (i: number) => head.at[i]!.z > 0.004 && head.at[i]!.y < 1.56
  // The longest stretch of open edge in front.
  let loop: number[] = []
  for (const all of borders(head)) for (let n = 0; n < all.length; n++) {
    if (!seen(all[n]!) || seen(all.at(n - 1)!)) continue
    const run: number[] = []
    for (let k = n; run.length < all.length && seen(all[k % all.length]!); k++) run.push(all[k % all.length]!)
    if (run.length > loop.length) loop = run
  }
  // Away from the skin there is, across the edge.
  const ends = (list: readonly Vector3[], n: number) => [list[Math.max(0, n - 1)]!, list[Math.min(list.length - 1, n + 1)]!] as const
  let away = loop.map((i, n) => {
    const [a, b] = ends(loop.map((j) => head.at[j]!), n)
    return b.clone().sub(a).cross(normals[weld[i]!]!).normalize()
  })
  const even = (list: Vector3[], passes: number) => {
    for (let k = 0; k < passes; k++) list = list.map((v, n) => { const [a, b] = ends(list, n); return v.clone().multiplyScalar(2).add(a).add(b).multiplyScalar(0.25) })
    return list
  }
  away = even(away, 12).map((v) => v.normalize())
  const deep = 0.013, way = new Vector3()
  const lay = (p: Vector3, share: number) => {
    const from = inside(p), far = way.subVectors(p, from).length(), hit = target.hits(from, way.divideScalar(far), 0.3).at(-1)
    return hit === undefined ? p : p.addScaledVector(way, (hit - deep - far) * share)
  }
  const on = (by: number, share: number) => (_: Vector3, n: number, line: readonly Vector3[]) => {
    const [a, b] = ends(line, n)
    return lay(line[n]!.clone().multiplyScalar(2).add(a).add(b).multiplyScalar(0.25).addScaledVector(away[n]!, by), share)
  }
  // Over the shadow of the collar that is painted on him.
  const start = (p: Vector3, n: number) => p.clone().addScaledVector(away[n]!, -0.007).addScaledVector(normals[weld[loop[n]!]!]!, 0.0012)
  return further(head, loop, false, [start, on(0.01, 0), on(0.01, 0.3), on(0.012, 0.6), on(0.014, 1), on(0.016, 1), on(0.016, 1)])
}

/** Skin from the edge of his hands on up the sleeves. */
function wrists(body: Body) {
  const hands = piece(own, (t) => ownParts[t] === 'hand'), out = new Cloth()
  for (const side of ['Left', 'Right'] as const) {
    const { elbow, wrist } = body.arms[side], up = elbow.clone().sub(wrist).normalize()
    const loop = borders(hands).filter((l) => hands.at[l[0]!]!.x > 0 === (side === 'Left')).sort((a, b) => b.length - a.length)[0]!
    const middle = loop.reduce((sum, i) => sum.addScaledVector(hands.at[i]!, 1 / loop.length), new Vector3())
    // The jagged edge of the hand evens out on the way up.
    const ring = (on: number, wide: number) => (_: Vector3, n: number) => {
      const p = hands.at[loop[n]!]!.clone().sub(middle), rise = p.dot(up)
      p.addScaledVector(up, -rise)
      return p.multiplyScalar(wide).addScaledVector(up, on + rise * Math.max(0, 1 - Math.max(0, on) / 0.02)).add(middle)
    }
    out.append(further(hands, loop, true, [ring(-0.007, 0.985), ring(0.005, 0.975), ring(0.02, 0.96), ring(0.04, 0.95), ring(0.07, 0.95)]))
  }
  return out
}

/** Its mean colour, over what `takes` says of his own model. */
function toneOf(takes: (t: number) => boolean) {
  const sum = [0, 0, 0]
  let n = 0
  ownParts.forEach((_, t) => { if (takes(t)) { n++; tone(t).forEach((v, k) => { sum[k]! += v }) } })
  return sum.map((v) => v / n)
}
const throat = await swatch(own, toneOf((t) => ownParts[t] === 'head' && spot(t)[1] < 1.53 && spot(t)[1] > 1.4 && tone(t)[0] > 185), 0.035)
const palm = await swatch(own, toneOf((t) => ownParts[t] === 'hand' && Math.abs(spot(t)[0]) < 0.5), 0.03)

/** His neck, chest and wrists inside whatever he has on. */
function bareSkin(fill: Cloth, body: Body, over: Cloth) {
  // One even tone; the little it moves gives the light a direction.
  const lay = (cloth: Cloth, like: typeof throat) => paint(cloth, (p) => like(like.step / 2 + p.x * 0.05, like.step / 2 + (p.y - 1.4) * 0.05))
  // In his own tunic only where the thong was, across the opening.
  const gap = clip(fill, (p) => (front(p) && p.y > 1.4 && p.y < 1.432 ? Math.min(0.003 - beyond(p), 0.0125 - Math.abs(p.x)) : -0.001))
  return { inOwn: lay(nape(fill).append(gap), throat), inOthers: lay(clip(nape(fill).append(chest(body, over)), (p) => 0.105 - Math.abs(p.x)), throat).append(lay(wrists(body), palm)) }
}

/** A cape of cloth over the same shoulders, open in front between his clasps. */
function cape(fill: Cloth) {
  const round = relax(swollen(relax(fill.copy(), 30, () => 0.6), (p) => 0.015 + 0.007 * ramp(Math.abs(p.x), 0.1, 0.2)), 12, () => 0.5)
  const inside = ({ x, y, z }: Vector3) => {
    const side = Math.abs(x), back = 1 - ramp(z, -0.05, 0.06)
    const hem = y - (1.325 - 0.035 * back + 0.075 * ramp(side, 0.13, 0.29))
    const opening = z > 0 ? side - (0.058 + Math.max(0, 1.43 - y) * 0.42) : 1
    return Math.min(hem, opening, beyond(new Vector3(x, y, z)) - 0.012)
  }
  const cloth = clip(round, inside).welded(), edge = borders(cloth), far = from(edge.flat().map((i) => cloth.at[i]!))
  const along = (p: Vector3) => Math.abs(p.x) + p.y
  // Its thickness, turned in at the edge.
  const normals = cloth.normals(), weld = cloth.weld()
  for (const loop of edge) {
    const inner = loop.map((i) => cloth.add(cloth.at[i]!.clone().addScaledVector(normals[i]!, -0.007), [0, 0], cloth.weights[weld[i]!]!.slice()))
    loop.forEach((i, n) => { const m = (n + 1) % loop.length; cloth.index.push(loop[m]!, i, inner[n]!, loop[m]!, inner[n]!, inner[m]!) })
  }
  return paint(fewer(cloth, 0.0012), (p) => [Math.min(1, far(p) * 10), Math.min(1, along(p) / 2.5)])
}

/** Pushes `cloth` out until it lies `gap` over `what`. */
export function over(cloth: Cloth, what: Cloth, body: Body, gap: number) {
  const beneath = solid(what), inside = core(body), way = new Vector3(), weld = cloth.weld()
  const push = () => cloth.at.forEach((p, i) => {
    if (weld[i] !== i || p.y > 1.6) return
    const from = inside(p), far = way.subVectors(p, from).length()
    const hit = beneath.hits(from, way.divideScalar(far), far + 0.05).at(-1)
    if (hit !== undefined && hit + gap > far) p.addScaledVector(way, hit + gap - far)
  })
  const settle = () => cloth.at.forEach((p, i) => { if (weld[i] !== i) p.copy(cloth.at[weld[i]!]!) })
  const was = cloth.at.map((p) => p.clone())
  push()
  settle()
  // Neighbours come along, so it does not crease.
  const moved = cloth.copy()
  moved.at = cloth.at.map((p, i) => p.clone().sub(was[i]!))
  const near = cloth.copy()
  near.at = was
  const spread = spreadOut(near, moved.at)
  cloth.at = was.map((p, i) => p.add(spread[i]!))
  push()
  settle()
  return cloth
}
/** Evens out how far vertices have moved, never less than each needs. */
function spreadOut(cloth: Cloth, moves: readonly Vector3[]) {
  const weld = cloth.weld(), near = new Map<number, Set<number>>()
  for (let t = 0; t < cloth.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[cloth.index[t + k]!]!, b = weld[cloth.index[t + ((k + 1) % 3)]!]!
    near.set(a, (near.get(a) ?? new Set()).add(b))
    near.set(b, (near.get(b) ?? new Set()).add(a))
  }
  let all = moves.map((m) => m.clone())
  for (let pass = 0; pass < 8; pass++) {
    const next = all.map((m) => m.clone())
    for (const [i, others] of near) {
      const mean = new Vector3()
      for (const o of others) mean.addScaledVector(all[o]!, 1 / others.size)
      if (mean.length() > moves[i]!.length()) next[i]!.copy(mean)
    }
    all = next
  }
  return all.map((_, i) => all[weld[i]!]!)
}

/** Everything of his own that the game needs, and what other clothes go under. */
export function ownPieces(tunic: Cloth, body: Body) {
  const { fill: rough, under: stained } = shoulders(tunic, body)
  // The thong was a few long triangles; the braid across it takes more.
  const near = (p: Vector3) => (p.z > 0.04 && p.y > 1.39 && p.y < 1.52 && Math.abs(p.x) < 0.1) || (p.y > 1.45 && Math.abs(beyond(p)) < 0.045)
  const fill = finer(fewer(rough.welded(), 0.0012), 0.012, near)
  const top = wool(fill), skin = bareSkin(fewer(fill, 0.002), body, tunic)
  const mantle = cape(rough)
  const thighs = longer(piece(own, (t) => ownParts[t] === 'legs'), 0.56, 0.2).top
  const parts = ownParts.map((part, t) => (part === 'top' && stained.has(t) ? 'collar' : bib(t) ? 'bib' : part))
  const kept = piece(own, (t) => parts[t] === 'top'), fur = piece(own, (t) => parts[t] === 'cape' || parts[t] === 'clasp')
  return { top, skin, thighs, mantle, parts, fur, tunic: kept.append(top) }
}
export type OwnPieces = ReturnType<typeof ownPieces>
export { joined, under }
