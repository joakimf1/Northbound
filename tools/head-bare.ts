// The traveller's own head without his hair and beard, for tools/hair.ts. Both
// are modelled on and painted in; under them go a scalp and a shaven jaw,
// shaped after figures of the game who have neither, with the last of his own
// skin carried on.
import { Vector3 } from 'three'
import { blur, disc, Sheet, spread, stubble, texel, texels } from './head-bake.ts'
import { colourOf } from './garment-cut.ts'
import { cutHead, hisHair, type HeadPart } from './head-cut.ts'
import { onto } from './head-fit.ts'
import { shareOf } from './hair-fit.ts'
import { borders, Cloth, finer, joints, openEdges, piece, relax, solid } from './garment-fit.ts'
import { readPlaces, readSkin, type Skin } from './garment-mesh.ts'
import { joined, own, ownParts } from './garment-own.ts'

const figures = 'public/assets/characters/npc-'
export const fit = onto(own)
export const headParts = cutHead(own, (t) => ownParts[t] === 'head')
export { throat }

const smooth = (v: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t) }

export interface Bare {
  cloth: Cloth
  /** What his own skin has there, edges and all. */
  normals: Vector3[]
  /** Draws its picture. */
  paint(size?: number): Painted
}
export interface Painted {
  size: number
  /** Red, green and blue, 0 to 255, and at what growth a hair shows, 0 to 1. */
  skin: Sheet
  /** Where his own hair grows, 0 to 1. */
  grows: Float32Array
}

interface Shape {
  part: HeadPart
  /** The figure with nothing there, another for where that one is covered, and how far to go to their shape. */
  like: string
  and?: string
  share: number
  centre: Vector3
  pole: Vector3
  reach: number
  /** Where hair comes from, and lies away from. */
  whorl?: Vector3
}
const shapes: Record<'scalp' | 'jaw', Shape> = {
  scalp: { part: 'crown', like: 'smith', and: 'raider-chief', share: 1, centre: new Vector3(0, 1.69, 0.005), pole: new Vector3(0, 0.8, -0.6), reach: 2.3, whorl: new Vector3(0.006, 1.775, -0.045) },
  jaw: { part: 'jaw', like: 'settler-hand', share: 0.75, centre: new Vector3(0, 1.605, 0.035), pole: new Vector3(0, -0.4, 0.9), reach: 2.1 },
}

export async function bare(name: keyof typeof shapes): Promise<Bare> {
  const { part, like, and = like, share, centre, pole, reach, whorl } = shapes[name]
  const figure = async (who: string) => fit(await readSkin(figures + who + '.glb')).skin, theirs = await figure(and)
  const cloth = finer(piece(own, (t) => headParts.get(t) === part), 0.011), was = cloth.at.map((p) => p.clone())
  const held = part === 'crown' ? nape(cloth) : new Set<number>()
  const weld = cloth.weld(), edge = new Set(borders(cloth).flat().filter((i) => !held.has(i)))
  // The figure's own skull or chin, seen from the middle of the head.
  const shape = [like === and ? theirs : await figure(like), theirs].map((skin) => solid(piece(skin, (t) => {
    const p = new Vector3(), [r, g] = colourOf(skin, t)
    for (let k = 0; k < 3; k++) p.add(new Vector3().fromArray(skin.at, skin.index[t * 3 + k]! * 3).divideScalar(3))
    return p.y > 1.5 && Math.hypot(p.x, p.z - 0.03) < 0.16 && r > 100 && r - g > 15
  })))
  const deep = steps(cloth, edge, weld), way = new Vector3()
  cloth.at.forEach((p, i) => {
    if (weld[i] !== i || edge.has(i) || cloth.mark[i]) return
    const far = way.subVectors(p, centre).length()
    way.divideScalar(far)
    const hit = shape.map((one) => one.hits(centre, way, far + 0.03).at(-1)).find((v) => v !== undefined)
    if (hit === undefined) return
    p.addScaledVector(way, (Math.min(hit, far) - far) * share * smooth(deep.get(i)!, 0, 0.03))
  })
  cloth.at.forEach((p, i) => p.copy(cloth.at[weld[i]!]!))
  relax(cloth, 14, (i) => (edge.has(i) || cloth.mark[i] === 1 ? 0 : 0.5))
  const flat = disc(centre, pole, reach), old = cloth.uv
  cloth.uv = cloth.at.map(flat)
  return { cloth, normals: lit(cloth), paint: (size = 512) => ({ size, ...paintSkin(cloth, old, was, theirs, { size, flat, whorl }) }) }
}

/** Skin that is there whatever he has on: his own, and what his tunics show of his neck. */
const throat = piece(own, (t) => ownParts[t] === 'head' && headParts.get(t) !== 'crown')
const places = new Set(throat.at.map(place))
{
  const { at, follows, index } = await readPlaces('public/assets/characters/garment-traveller.glb', 'skin'), behind = new Cloth()
  at.forEach((p, i) => behind.add(p, [0, 0], new Float32Array(joints.map((name) => follows[i]!.reduce((sum, [joint, share]) => sum + (joint === name ? share : 0), 0)))))
  behind.index = index
  throat.append(behind)
}

/**
 * His hair ends in the air over a neck that is not there. The scalp goes on
 * down it, and in under the skin that his clothes show. Answers which places
 * of its edge are not held by his face and neck.
 */
function nape(cloth: Cloth) {
  const neck = solid(throat), loose = new Set<number>(), weld = cloth.weld(), down = new Map<number, number[]>()
  // Over that skin first, and then under it, near what holds it all the way.
  const rows = [[1.585, 0.002, 0], [1.572, 0.002, -0.0005], [1.56, 0.0015, -0.001], [1.548, -0.0005, -0.002], [1.532, -0.005, -0.006]] as const
  const held = (i: number) => places.has(place(cloth.at[i]!))
  const edge = openEdges(cloth).map(([i, j]) => [weld[i]!, weld[j]!] as const).filter(([a, b]) => !(held(a) && held(b)) && Math.max(cloth.at[a]!.y, cloth.at[b]!.y) <= 1.62)
  const rounds = unfolded(edge, cloth.at)
  const beneath = (i: number) => {
    if (!down.has(i)) {
      const from = cloth.at[i]!, out = new Vector3(Math.sin(rounds.get(i)!), 0, -Math.cos(rounds.get(i)!))
      let far = Math.hypot(from.x, from.z)
      down.set(i, rows.map(([y, over, beside], n) => {
        const hit = neck.hits(new Vector3(0, y, 0), out, 0.12).at(-1)
        if (hit !== undefined) far = Math.min(far, hit + (held(i) ? beside : over))
        return cloth.add(new Vector3(out.x * far, y, out.z * far), [0, 0], cloth.weights[i]!.slice(), n ? 1 : 0.5)
      }))
    }
    return down.get(i)!
  }
  for (const [a, b] of edge) {
    for (const v of [a, b]) if (!held(v)) loose.add(v)
    let from = [a, b] as const
    beneath(a).forEach((c, n) => {
      const d = beneath(b)[n]!
      cloth.index.push(from[1], from[0], c, from[1], c, d)
      from = [c, d]
    })
  }
  for (const column of down.values()) loose.add(column.at(-1)!)
  return loose
}
/** Where round him, from behind, each place of a jagged edge is, without what doubles back. */
function unfolded(edge: readonly (readonly [number, number])[], at: readonly Vector3[]) {
  const next = new Map(edge), after = new Set(next.values()), out = new Map<number, number>()
  for (const start of next.keys()) {
    if (after.has(start)) continue
    const line = [start]
    while (next.has(line.at(-1)!)) line.push(next.get(line.at(-1)!)!)
    const round = line.map((i) => Math.atan2(at[i]!.x, -at[i]!.z)), way = Math.sign(round.at(-1)! - round[0]!)
    // What runs back is evened out with what is beside it.
    const runs: { sum: number; n: number }[] = []
    for (const v of round) {
      runs.push({ sum: v * way, n: 1 })
      for (let last = runs.at(-1)!, before = runs.at(-2); before && before.sum / before.n >= last.sum / last.n; before = runs.at(-2)) {
        runs.pop()
        before.sum += last.sum
        before.n += last.n
        last = before
      }
    }
    const even = runs.flatMap(({ sum, n }) => Array.from({ length: n }, () => (sum / n) * way))
    line.forEach((i, n) => out.set(i, even[n]! * 0.8 + (round[0]! + ((round.at(-1)! - round[0]!) * n) / (line.length - 1)) * 0.2))
  }
  return out
}
function place(p: Vector3) { return p.toArray().map((v) => v.toFixed(5)).join() }
/** Where it goes over into the skin of his neck the light falls on both alike. */
function lit(cloth: Cloth) {
  const neck = solid(throat), theirs = throat.normals(), plain = cloth.normals()
  return joined(cloth).map((given, i) => {
    // At his collar one of his own turns in.
    const normal = given.dot(plain[i]!) < 0.2 ? plain[i]! : given
    const near = cloth.mark[i] ? neck.nearest(cloth.at[i]!, 0.02) : undefined
    if (!near) return normal
    const v = [0, 1, 2].map((k) => throat.index[near.triangle + k]!), share = shareOf(near.at, v.map((k) => throat.at[k]!))
    return normal.clone().lerp(v.reduce((sum, k, n) => sum.addScaledVector(theirs[k]!, share[n]!), new Vector3()).normalize(), cloth.mark[i]!).normalize()
  })
}

/** Metres along the cloth from its edge. */
function steps(cloth: Cloth, edge: ReadonlySet<number>, weld: Uint32Array) {
  const near = new Map<number, Map<number, number>>()
  for (let t = 0; t < cloth.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[cloth.index[t + k]!]!, b = weld[cloth.index[t + ((k + 1) % 3)]!]!, far = cloth.at[a]!.distanceTo(cloth.at[b]!)
    near.set(a, (near.get(a) ?? new Map()).set(b, far))
    near.set(b, (near.get(b) ?? new Map()).set(a, far))
  }
  const out = new Map([...edge].map((i) => [i, 0])), open = [...edge]
  for (const i of open) for (const [o, far] of near.get(i) ?? []) {
    const by = out.get(i)! + far
    if (by < (out.get(o) ?? Infinity) - 1e-6) { out.set(o, by); open.push(o) }
  }
  return out
}

const throatTone = [214, 162, 129]
function paintSkin(cloth: Cloth, oldUv: readonly [number, number][], was: Vector3[], theirs: Skin, { size, flat, whorl }: { size: number; flat: (p: Vector3) => [number, number]; whorl?: Vector3 }) {
  const n = size * size, colour = new Sheet(size, 3), sure = new Float32Array(n), on = new Uint8Array(n), hair = new Float32Array(n), detail = new Sheet(size, 3), seen = new Float32Array(n)
  const donor = piece(theirs, (t) => theirs.at[theirs.index[t * 3]! * 3 + 1]! > 1.5), from = solid(donor), lie = new Float32Array(n * 2)
  texels(cloth, size, (i, t, shares) => {
    const v = [0, 1, 2].map((k) => cloth.index[t + k]!), p = new Vector3(), old = new Vector3(), uv = [0, 0]
    let added = 0
    v.forEach((k, s) => { added += cloth.mark[k]! * shares[s]!; p.addScaledVector(cloth.at[k]!, shares[s]!); old.addScaledVector(was[k] ?? cloth.at[k]!, shares[s]!); uv[0]! += oldUv[k]![0] * shares[s]!; uv[1]! += oldUv[k]![1] * shares[s]! })
    const own3 = texel(own.picture, uv[0]!, uv[1]!), hairy = added > 0.02 ? Math.max(0, 1 - added * 3) : hisHair({ at: old, colour: own3 })
    if (on[i]) return
    on[i] = 1
    hair[i] = hairy
    sure[i] = (hairy < 0.02 && !added) || added > 0.8 ? 1 : 0
    // At the bottom it meets the skin his clothes show, which is of one tone.
    ;(added > 0.8 ? throatTone : own3).forEach((c, k) => { colour.data[i * 3 + k] = c })
    const near = from.nearest(p, 0.03)
    if (near) {
      const c = [0, 1, 2].map((k) => donor.index[near.triangle + k]!), share = shareOf(near.at, c.map((k) => donor.at[k]!))
      const at = [0, 1].map((k) => c.reduce((sum, d, s) => sum + donor.uv[d]![k]! * share[s]!, 0))
      const their = texel(theirs.picture, at[0]!, at[1]!)
      if (their[0] - their[1] > 22) { their.forEach((c, k) => { detail.data[i * 3 + k] = c }); seen[i] = 1 }
    }
    // Down the face, or away from the whorl.
    const fall = whorl ? p.clone().sub(whorl) : new Vector3(0, -1, 0.15), a = flat(p), b = flat(p.clone().addScaledVector(fall.normalize(), 0.004)), long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    lie[i * 2] = (b[0] - a[0]) / long
    lie[i * 2 + 1] = (b[1] - a[1]) / long
  })
  // The skin right by the hair has some of it on it.
  const clean = shrink(sure, on, size, 6), grown = spread(colour, clean), soft = blur(detail, seen, size / 40)
  const skin = new Sheet(size, 4), short = stubble(size, on, (i) => [lie[i * 2]!, lie[i * 2 + 1]!], size / 90)
  for (let i = 0; i < n; i++) {
    const keep = blurred(clean, size, i)
    for (let k = 0; k < 3; k++) {
      const grain = seen[i] ? Math.min(1.12, Math.max(0.86, detail.data[i * 3 + k]! / Math.max(1, soft.data[i * 3 + k]!))) : 1
      skin.data[i * 4 + k] = colour.data[i * 3 + k]! * keep + grown.data[i * 3 + k]! * (1 + (grain - 1) * 0.55) * (1 - keep)
    }
    skin.data[i * 4 + 3] = short[i]!
  }
  // It thins out towards the edge, for beyond it he has none.
  const mask = new Sheet(size, 1)
  mask.data.set(on)
  const inside = blur(mask, new Float32Array(n).fill(1), 7)
  for (let i = 0; i < n; i++) hair[i]! *= smooth(inside.data[i]!, 0.5, 0.94)
  return { skin: margin(skin, on), grows: hair }
}

/** Without the outermost `by` texels towards what else is `on` the piece. */
function shrink(mask: Float32Array, on: Uint8Array, size: number, by: number) {
  let from = mask
  for (let pass = 0; pass < by; pass++) {
    const to = from.slice()
    for (let i = 0; i < from.length; i++) if (from[i] && [i - 1, i + 1, i - size, i + size].some((o) => on[o] && !from[o])) to[i] = 0
    from = to
  }
  return from
}
function blurred(mask: Float32Array, size: number, i: number) {
  if (!mask[i]) return 0
  let sum = 0
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) sum += mask[i + y * size + x] ?? 0
  return Math.min(1, Math.max(0, sum / 49 - 0.4) / 0.5)
}
/** Goes on past the edge of the piece, for the smaller pictures of it. */
function margin(sheet: Sheet, on: Uint8Array) {
  return spread(sheet, Float32Array.from(on))
}
