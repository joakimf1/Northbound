// What the traveller's own model lacks where something is taken off him, for
// tools/garments.ts: shoulders for his tunic under the fur, the skin of his
// neck and wrists, his trousers above the hem, and a cape of cloth.
import sharp from 'sharp'
import { Vector3 } from 'three'
import { bright, bust, feel, ramp, side } from './garment-bust.ts'
import { cut, neighbours } from './garment-cut.ts'
import { borders, clip, Cloth, core, fewer, finer, longer, openEdges, paint, piece, plump, relax, slice, solid, split, under, type Body } from './garment-fit.ts'
import { colourAt, readSkin } from './garment-mesh.ts'
import { cutHead } from './head-cut.ts'
import { mirrored, swatch } from './garment-swatch.ts'

const his = 'meshy-traveller-male'
export const own = await readSkin('public/assets/characters/' + his + '.glb'), ownParts = cut(own, his)
/** What runs up into his cuffs from his hands, more than `high` metres above the joint, goes with those: it is no use without them. */
export function shorten(high: number) {
  for (const side of [1, -1]) {
    const at = (name: string) => own.rest.get((side > 0 ? 'Left' : 'Right') + name)!, up = at('ForeArm').clone().sub(at('Hand')).normalize()
    const shred = (t: number) => [0, 1, 2].some((k) => {
      const p = new Vector3().fromArray(own.at, own.index[t * 3 + k]! * 3).sub(at('Hand')), far = p.dot(up)
      return far > high || (far > -0.008 && p.addScaledVector(up, -far).length() > 0.037)
    })
    ownParts.forEach((part, t) => { if (part === 'hand' && spot(t)[0] * side > 0 && shred(t)) ownParts[t] = 'top' })
  }
}
shorten(0.022)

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

const place = (p: Vector3) => p.toArray().map((v) => v.toFixed(4)).join()
const shine = new Map<string, Vector3>()
for (let i = 0; i < own.at.length; i += 3) shine.set(place(new Vector3().fromArray(own.at, i)), new Vector3().fromArray(own.normal, i))
/** Its normals, as his own skin has them where they meet. */
function joined(cloth: Cloth) {
  const edge = new Set(borders(cloth).flat()), weld = cloth.weld()
  return cloth.normals().map((n, i) => (edge.has(weld[i]!) && !thong(cloth.at[i]!) && shine.get(place(cloth.at[i]!))) || n)
}
/** And where the skin of his chest comes out over his neck, by its marks. */
function lighted(cloth: Cloth) {
  return joined(cloth).map((n, i) => (bright(cloth.mark[i]!) ? n.lerp(lit(cloth.at[i]!)?.normal ?? n, bright(cloth.mark[i]!)).normalize() : n))
}

// Where the wool lies on his neck behind, and where it opens in front.
const front = (p: Vector3) => Math.min(1, Math.max(0, (p.z - 0.045) / 0.02))
const behind = (p: Vector3) => Math.min(1, Math.max(0, (0.075 - p.z) / 0.05))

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

/** What shows of him in the opening of his own tunic, which has left its shadow there. */
const bib = (t: number) => {
  const [x, y, z] = spot(t)
  if (ownParts[t] !== 'head' || z < 0) return false
  return y < 1.494 + 2.6 * x * x + Math.max(0, 0.05 - z) * 0.5 || (y < 1.53 && tone(t)[0] < 160)
}
/** His own skin on the neck, with the light on it. */
const neck = piece(own, (t) => ownParts[t] === 'head' && !['crown', 'jaw'].includes(headed.get(t)!) && !bib(t))
/** How the light falls on what goes on from there; not as it turns in at the collar he had. */
const plain = neck.normals(), lit = feel(neck, neck.at.map((p, i) => { const n = shine.get(place(p))!; return n.dot(plain[i]!) > 0.8 ? n : plain[i]! }))
const bare = solid(neck)
/** How firmly a place stays where it is, since his own neck is right under it. */
export const held = (p: Vector3) => 1 - ramp(bare.nearest(p, 0.012)?.far ?? 1, 0.004, 0.011)
/** His throat and chest inside other clothes. */
function chest(fill: Cloth, back: Cloth) {
  const opening = piece(own, (t) => bib(t) && Math.abs(spot(t)[0]) < 0.02 && spot(t)[1] < 1.485 && tone(t)[0] > 165)
  return bust(neck, back, swollen(fill.copy(), () => -0.012).append(opening))
}

const seen = await sharp(own.textures.base!).removeAlpha().raw().toBuffer({ resolveWithObject: true })
/** Whether it is skin that his picture has there. */
const flesh = ([u, v]: readonly [number, number]) => { const [r, , b] = colourAt({ data: seen.data, ...seen.info }, u, v); return r > 140 && r - b > 40 }
/** Metres up the sleeves and how wide, from inside his hands on. */
const rings = [[-0.007, 0.985], [0.005, 0.975], [0.02, 0.96], [0.04, 0.95], [0.07, 0.95]] as const
/** Skin from the edge of his hands on up the sleeves. What the picture of a hand has by that edge goes on there, back and forth. */
function wrists(body: Body) {
  const hands = piece(own, (t) => ownParts[t] === 'hand'), weld = hands.weld(), out = new Cloth(), across = new Map<string, readonly [number, number, number]>()
  hands.index.forEach((i, n) => { const [j, k] = [1, 2].map((on) => hands.index[n - (n % 3) + ((n + on) % 3)]!) as [number, number]; across.set(weld[i] + ',' + weld[j], [i, j, k]) })
  const mix = ([a, b]: readonly [number, number], [c, d]: readonly [number, number], t: number): [number, number] => [a + (c - a) * t, b + (d - b) * t]
  for (const side of ['Left', 'Right'] as const) {
    const { elbow, wrist } = body.arms[side], up = elbow.clone().sub(wrist).normalize()
    const loop = borders(hands).filter((l) => hands.at[l[0]!]!.x > 0 === (side === 'Left')).sort((a, b) => b.length - a.length)[0]!
    const middle = loop.reduce((sum, i) => sum.addScaledVector(hands.at[i]!, 1 / loop.length), new Vector3())
    const place = (i: number, [on, wide]: (typeof rings)[number]) => {
      const p = hands.at[i]!.clone().sub(middle), rise = p.dot(up)
      p.addScaledVector(up, -rise)
      // The jagged edge of the hand evens out on the way up.
      return p.multiplyScalar(wide).addScaledVector(up, on + rise * Math.max(0, 1 - Math.max(0, on) / 0.02)).add(middle)
    }
    loop.forEach((from, n) => {
      const [i, j, k] = across.get(from + ',' + loop[(n + 1) % loop.length])!, tip = hands.uv[k]!
      // By the edge there can be some of the sleeve he had.
      const [a, b] = [i, j].map((v) => [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => mix(hands.uv[v]!, tip, t)).find(flesh) ?? tip) as [[number, number], [number, number]]
      rings.forEach((ring, r) => {
        const inward = 0.8 * (1 - Math.abs(1 - Math.max(0, ring[0]) / 0.02))
        for (const [v, uv] of [[i, a], [j, b]] as const) out.add(place(v, ring), mix(uv, tip, Math.max(0, inward)), hands.weights[v]!.slice())
        const [p, q, s, t] = [out.size - 4, out.size - 3, out.size - 2, out.size - 1] as const
        if (r) out.index.push(p, s, q, q, s, t)
      })
    })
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

/** His neck, chest and wrists inside whatever he has on. */
function bareSkin(fill: Cloth, body: Body) {
  // One even tone; the little it moves gives the light a direction.
  const lay = (cloth: Cloth, like: typeof throat) => paint(cloth, (p) => like(like.step / 2 + p.x * 0.15, like.step / 2 + (p.y - 1.49) * 0.12))
  // In his own tunic only where the thong was, across the opening.
  const gap = clip(fill, (p) => (front(p) && p.y > 1.4 && p.y < 1.432 ? Math.min(0.003 - beyond(p), 0.0125 - Math.abs(p.x)) : -0.001))
  const back = clip(nape(fill), ({ x, z }) => Math.abs(Math.atan2(x, z)) - (side * Math.PI) / 180)
  back.mark.fill(0)
  return { inOwn: lay(nape(fill).append(gap), throat), inOthers: lay(clip(back.append(chest(fill, back.copy())), (p) => 0.105 - Math.abs(p.x)), throat).append(wrists(body)) }
}

/** How far out from the middle that cape goes on down his back, as one cloth with what hangs there (src/character/cloak-fall.ts). */
const falls = 0.24

/** How long the pattern of a border is (src/character/cloaks.ts). */
const repeat = 0.024
/** How far a place is from the `hem` that begins at one of `from`, and how far along that. */
function seam(hem: readonly (readonly [number, number])[], cloth: Cloth, from: ReadonlySet<number>) {
  const next = new Map(hem), ends = new Set(next.values()), starts = new Set([...next.keys()].filter((i) => !ends.has(i))), line: { at: Vector3; along: number }[] = []
  let long = 0, i = [...starts].find((start) => from.has(start))
  if (i === undefined) throw new Error('The hem has no end')
  for (;;) {
    starts.delete(i)
    // Where a sliver breaks it off it goes on close by.
    const at: Vector3 = cloth.at[i]!, j: number | undefined = next.get(i) ?? [...starts].filter((start) => cloth.at[start]!.distanceTo(at) < 0.004)[0]
    if (j === undefined) break
    const far = at.distanceTo(cloth.at[j]!), steps = Math.max(1, Math.ceil(far / 0.002))
    for (let k = 0; k < steps; k++) line.push({ at: at.clone().lerp(cloth.at[j]!, k / steps), along: long + (far * k) / steps })
    long += far
    i = j
  }
  // A whole number of times, so that it goes on down his back from either end.
  const scale = (Math.round(long / repeat) * repeat) / long
  return (p: Vector3) => {
    let far = Infinity, along = 0
    for (const place of line) { const d = place.at.distanceTo(p); if (d < far) { far = d; along = place.along * scale } }
    return { far, along }
  }
}

/** A cape of cloth over the same shoulders, open in front between his clasps, and the line behind that it falls from. */
function cape(fill: Cloth) {
  const round = relax(swollen(relax(fill.copy(), 30, () => 0.6), (p) => 0.015 + 0.007 * ramp(Math.abs(p.x), 0.1, 0.2)), 12, () => 0.5)
  const inside = ({ x, y, z }: Vector3) => {
    const side = Math.abs(x), back = 1 - ramp(z, -0.05, 0.06)
    const hem = y - (1.325 - 0.035 * back + 0.075 * ramp(side, 0.13, 0.29))
    const opening = z > 0 ? side - (0.058 + Math.max(0, 1.43 - y) * 0.42) : 1
    return Math.min(hem, opening, beyond(new Vector3(x, y, z)) - 0.012)
  }
  const whole = clip(round, inside).welded(), smooth = finer(whole, 0.014, (p) => p.z < 0.03)
  const cloth = split(smooth, (p) => p.x, [-falls, falls]).reduce((all, part) => all.append(part), new Cloth()).welded()
  const goesOn = (p: Vector3) => p.z < 0 && p.y < 1.42 && Math.abs(p.x) < falls + 1e-6
  const normals = cloth.normals(), weld = cloth.weld(), edge = openEdges(cloth), line = new Set(edge.flat().filter((i) => goesOn(cloth.at[i]!)))
  // Its thickness, turned in at the edge.
  const hem = edge.filter(([i, j]) => !line.has(i) || !line.has(j)), inner = new Map<number, number>(), run = seam(hem, cloth, line)
  const turned = (i: number) => {
    if (!inner.has(i)) inner.set(i, cloth.add(cloth.at[i]!.clone().addScaledVector(normals[i]!, -0.007), [0, 0], cloth.weights[weld[i]!]!.slice()))
    return inner.get(i)!
  }
  for (const [i, j] of hem) cloth.index.push(j, i, turned(i), j, turned(i), turned(j))
  const fall = new Cloth(), down = [...line].sort((a, b) => cloth.at[a]!.x - cloth.at[b]!.x), lit: Vector3[] = []
  for (const row of [0, 1]) down.forEach((i, n) => {
    const v = fall.add(cloth.at[i]!.clone().setY(cloth.at[i]!.y - row * 0.005), [n / (down.length - 1), row], cloth.weights[weld[i]!]!.slice())
    lit.push(normals[i]!)
    if (row && n) fall.index.push(v - down.length - 1, v - down.length, v, v - down.length - 1, v, v - 1)
  })
  // The border is drawn by how far a corner is from the hem, so that must be right between them.
  const mantle = paint(plump(fewer(cloth, 0.0006, (p) => Math.min(0.05, run(p).far))), (p) => { const { far, along } = run(p); return [Math.min(1, far * 10), along / 2.5] })
  return { mantle, fall, lit }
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
  const top = wool(fill), skin = bareSkin(fewer(fill, 0.002), body)
  const { mantle, fall, lit } = cape(rough)
  const thighs = longer(piece(own, (t) => ownParts[t] === 'legs'), 0.56, 0.2).top
  const parts = ownParts.map((part, t) => (part === 'top' && stained.has(t) ? 'collar' : bib(t) ? 'bib' : part))
  const kept = piece(own, (t) => parts[t] === 'top'), fur = piece(own, (t) => parts[t] === 'cape' || parts[t] === 'clasp')
  return { top, skin, thighs, mantle, fall, lit, parts, fur, tunic: kept.append(top) }
}
export type OwnPieces = ReturnType<typeof ownPieces>
export { joined, lighted, under }
