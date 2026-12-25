// Hair and beards in work for tools/hair.ts: cut off a figure's head, laid on
// the traveller's bare one, and drawn in one small picture of its own that
// says how light every strand is and leaves its colour to the game.
import sharp from 'sharp'
import { Vector3 } from 'three'
import type { Bare } from './head-bare.ts'
import { Sheet, spread, texel, texels } from './head-bake.ts'
import { neighbours } from './garment-cut.ts'
import { spotsOf } from './head-cut.ts'
import { Cloth, solid } from './garment-fit.ts'
import type { Picture, Skin } from './garment-mesh.ts'

export type Solid = ReturnType<typeof solid>
/** How much a place on a figure is hair, by its colour, 0 to 1. */
export type Hairy = (colour: readonly number[]) => number
/** Metres into where a style may have hair, on his own head; less than 0 is outside. */
export type Within = (at: Vector3) => number

/**
 * Triangles with any hair on them that hang together with what `root` says is
 * certainly of the style: brows, furs and collars are hair by their colour too.
 */
export function takeHair(skin: Skin, hairy: Hairy, within: Within, root: Within) {
  const takes = new Map<number, boolean>()
  for (let t = 0; t < skin.index.length / 3; t++) {
    const first = new Vector3().fromArray(skin.at, skin.index[t * 3]! * 3)
    if (within(first) < -0.08) continue
    let some = false, sure = false
    for (const { at, colour } of spotsOf(skin, t, 0)) if (within(at) > -0.002 && hairy(colour) > 0.5) { some = true; sure ||= root(at) > 0 }
    if (some) takes.set(t, sure)
  }
  const near = neighbours(skin.index, skin.weld), open = [...takes].flatMap(([t, sure]) => sure ? [t] : []), out = new Set(open)
  for (const t of open) for (const o of near[t]!) if (takes.has(o) && !out.has(o)) { out.add(o); open.push(o) }
  return out
}

/**
 * Brings the skin that came with the hair down on his, and the hair with it;
 * then lifts what would lie in his head. `ground` is his bare head, `gap` how
 * far off it hair lies at least.
 */
export function lay(cloth: Cloth, hairs: Float32Array, ground: Solid, gap: number, centre: (p: Vector3) => Vector3) {
  const weld = cloth.weld(), near = neighboursOf(cloth, weld)
  const held = new Map<number, Vector3>()
  for (const i of near.keys()) {
    if (hairs[i]! > 0.25) continue
    const on = ground.nearest(cloth.at[i]!, 0.03)
    if (on) held.set(i, on.at.clone().sub(cloth.at[i]!))
  }
  even(cloth, near, held, 80)
  const lift = () => {
    const need = new Map<number, Vector3>(), way = new Vector3()
    for (const i of near.keys()) {
      const p = cloth.at[i]!, from = centre(p), far = way.subVectors(p, from).length()
      const skin = ground.hits(from, way.divideScalar(far), far + 0.03).at(-1), off = 0.0007 + (gap - 0.0007) * Math.min(1, hairs[i]! * 1.4)
      if (skin !== undefined && skin + off > far) need.set(i, way.clone().multiplyScalar(skin + off - far))
    }
    return need
  }
  for (let again = 0; again < 3; again++) {
    const need = lift()
    even(cloth, near, need, 5, need)
  }
  for (const [i, v] of lift()) cloth.at[i]!.add(v)
  cloth.at.forEach((p, i) => { if (weld[i] !== i) p.copy(cloth.at[weld[i]!]!) })
  return cloth
}

function neighboursOf(cloth: Cloth, weld: Uint32Array) {
  const near = new Map<number, Set<number>>()
  for (let t = 0; t < cloth.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[cloth.index[t + k]!]!, b = weld[cloth.index[t + ((k + 1) % 3)]!]!
    near.set(a, (near.get(a) ?? new Set()).add(b))
    near.set(b, (near.get(b) ?? new Set()).add(a))
  }
  return near
}
/** Moves every place as those that are `held` move, evened out between them; `least` is never undercut. */
function even(cloth: Cloth, near: Map<number, Set<number>>, held: ReadonlyMap<number, Vector3>, passes: number, least?: ReadonlyMap<number, Vector3>) {
  const move = new Map(Array.from(near.keys(), (i) => [i, held.get(i)?.clone() ?? new Vector3()]))
  for (let pass = 0; pass < passes; pass++) for (const [i, others] of near) {
    if (!least && held.has(i)) continue
    const mean = new Vector3()
    for (const o of others) mean.addScaledVector(move.get(o)!, 1 / others.size)
    const own = least?.get(i)
    move.set(i, own && mean.dot(own) < own.lengthSq() ? own.clone() : mean)
  }
  for (const [i, v] of move) cloth.at[i]!.add(v)
}

// --- Its picture -----------------------------------------------------------

export interface Drawn { base: Sheet; normal: Sheet; on: Float32Array; /** Where every texel is, metres. */ at: Float32Array }

/**
 * Draws a piece small: its bits of the figure's picture are laid close
 * together, none turned, so that their bumps stay true. `alpha` is asked for
 * every texel with its place and colour, and says how much hair is there.
 */
export async function draw(cloth: Cloth, skin: Skin, size: number, hairy: Hairy, alpha: (at: Vector3, hair: number) => number): Promise<Drawn> {
  const from = skin.picture.width, islands = bits(cloth), boxes = islands.map((island) => {
    const u = island.map((i) => cloth.uv[i]![0] * from), v = island.map((i) => cloth.uv[i]![1] * from)
    const x = Math.min(...u), y = Math.min(...v)
    return { island, x, y, w: Math.max(...u) - x, h: Math.max(...v) - y }
  })
  let scale = 1, places = shelves(boxes, scale, size)
  while (!places) places = shelves(boxes, (scale *= 0.97), size)
  const old = cloth.uv.map((uv) => [...uv] as [number, number])
  boxes.forEach(({ island, x, y }, n) => {
    const [px, py] = places![n]!
    for (const i of island) cloth.uv[i] = [(px + (old[i]![0] * from - x) * scale) / size, (py + (old[i]![1] * from - y) * scale) / size]
  })
  const small = Math.round(from * Math.min(1, scale * 1.15))
  const flat = { create: { width: 1, height: 1, channels: 3, background: { r: 128, g: 128, b: 255 } } } as const
  const load = async (image?: Uint8Array): Promise<Picture> => ({ data: await (image ? sharp(image) : sharp(flat)).removeAlpha().resize(small, small).raw().toBuffer(), width: small, height: small, channels: 3 })
  const [base, normal] = await Promise.all([load(skin.textures.base), load(skin.textures.normal)])
  const out: Drawn = { base: new Sheet(size, 4), normal: new Sheet(size, 3), on: new Float32Array(size * size), at: new Float32Array(size * size * 3) }
  texels(cloth, size, (i, t, shares) => {
    if (out.on[i]) return
    const v = [0, 1, 2].map((k) => cloth.index[t + k]!), at = new Vector3()
    v.forEach((k, s) => at.addScaledVector(cloth.at[k]!, shares[s]!))
    const uv = [0, 1].map((k) => v.reduce((sum, c, s) => sum + old[c]![k]! * shares[s]!, 0)) as [number, number]
    const colour = texel(base, ...uv), bump = texel(normal, ...uv)
    out.on[i] = 1
    at.toArray(out.at, i * 3)
    const [r, g, b] = colour.map((c) => (c / 255) ** 2.2) as [number, number, number], hair = hairy(colour)
    out.base.data[i * 4] = 0.25 * r + 0.65 * g + 0.1 * b
    out.base.data[i * 4 + 1] = hair
    out.base.data[i * 4 + 3] = alpha(at, hair)
    bump.forEach((c, k) => { out.normal.data[i * 3 + k] = c })
  }, 1.2)
  return out
}

/** Vertices that hang together in the picture. */
function bits(cloth: Cloth) {
  const root = Array.from({ length: cloth.size }, (_, i) => i)
  const top = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]!]!; return i }
  for (let t = 0; t < cloth.index.length; t += 3) { root[top(cloth.index[t]!)] = top(cloth.index[t + 1]!); root[top(cloth.index[t + 1]!)] = top(cloth.index[t + 2]!) }
  const out = new Map<number, number[]>()
  for (let i = 0; i < cloth.size; i++) out.set(top(i), [...(out.get(top(i)) ?? []), i])
  return [...out.values()]
}
function shelves(boxes: readonly { w: number; h: number }[], scale: number, size: number) {
  const gap = 3, out: [number, number][] = [], order = boxes.map((_, i) => i).sort((a, b) => boxes[b]!.h - boxes[a]!.h)
  // The lowest place it fits along a skyline.
  const sky = new Float32Array(size)
  for (const n of order) {
    const w = Math.ceil(boxes[n]!.w * scale) + gap * 2, h = Math.ceil(boxes[n]!.h * scale) + gap * 2
    let best = Infinity, left = 0
    for (let x = 0; x + w <= size; x += 2) {
      let y = 0
      for (let i = x; i < x + w; i++) y = Math.max(y, sky[i]!)
      if (y < best) { best = y; left = x }
    }
    if (best + h > size) return undefined
    sky.fill(best + h, left, left + w)
    out[n] = [left + gap, best + gap]
  }
  return out
}

/**
 * Without specks of hair in the skin, and of skin in the hair. What reaches the
 * edge of its bit of the picture may go on in another, unless `lone` says that
 * there is no hair but in specks where it is.
 */
export function tidy(alpha: Sheet, { on, at }: Drawn, lone: Within) {
  const { size, data } = alpha, seen = new Uint8Array(size * size), p = new Vector3()
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !on[start]) continue
    const hair = data[start]! > 0.5, open = [start]
    let edge = false
    seen[start] = 1
    for (const i of open) for (const o of [i - 1, i + 1, i - size, i + size]) {
      if (!on[o]) edge = true
      else if (!seen[o] && data[o]! > 0.5 === hair) { seen[o] = 1; open.push(o) }
    }
    if (hair ? open.length < 90 && (!edge || lone(p.fromArray(at, start * 3)) > 0) : open.length < 400 && !edge) for (const i of open) data[i] = hair ? 0 : 1
  }
}

/**
 * Mends it triangle by triangle, across the bits of its picture: what is clear
 * in the midst of hair, no more than `light` square metres, is a light lock,
 * unless it is cut away. Hair with only clear cloth round it hangs on nothing.
 * Gives the cloth without that.
 */
export function mend(cloth: Cloth, alpha: Sheet, within: Within, light = 0.0001) {
  const { index, uv, at } = cloth, near = neighbours(index, cloth.weld()), fills = new Set<number>(), drops = new Set<number>(), skin = new Set<number>()
  const shows = near.map((_, t) => [0, 1, 2, 3].some((k) => {
    const [u, v] = [0, 1].map((way) => [0, 1, 2].reduce((sum, c) => sum + uv[index[t * 3 + c]!]![way]! * (k === 3 ? 1 / 3 : k === c ? 0.8 : 0.1), 0))
    return alpha.read(u!, v!, 0) > 0.5
  }))
  const area = (some: Iterable<number>) => Array.from(some).reduce((sum, t) => {
    const [a, b, c] = [0, 1, 2].map((k) => at[index[t * 3 + k]!]!) as [Vector3, Vector3, Vector3]
    return sum + b.clone().sub(a).cross(c.clone().sub(a)).length() / 2
  }, 0)
  const cut = (t: number) => [0, 1, 2].some((k) => within(at[index[t * 3 + k]!]!) < 0), most = 0.01 * area(near.keys()), seen = new Set<number>()
  shows.forEach((hair, first) => {
    if (seen.has(first)) return
    const bit = new Set([first])
    for (const t of bit) for (const o of near[t]!) if (shows[o] === hair) bit.add(o)
    const goes = hair ? area(bit) < most && drops : area(bit) > light || [...bit].some((t) => near[t]!.length < 3 || cut(t)) ? skin : fills
    for (const t of bit) { seen.add(t); if (goes) goes.add(t) }
  })
  // And what is half of it.
  for (const t of [...fills]) for (const o of near[t]!) if (!near[o]!.some((n) => skin.has(n))) fills.add(o)
  texels(cloth, alpha.size, (i, t) => { if (fills.has(t / 3)) alpha.data[i] = 1 })
  const out = cloth.copy()
  out.index = out.index.filter((_, i) => !drops.has(Math.floor(i / 3)))
  return out.tidy()
}

/** Its strands as light and dark round one mean, as strong as asked for, ready for a file. */
export async function pictures({ base, normal, on }: Drawn, contrast: number, quality = 82) {
  const n = base.size * base.size, logs: number[] = []
  for (let i = 0; i < n; i++) if (on[i] && base.data[i * 4 + 3]! > 0.5 && base.data[i * 4 + 1]! > 0.6) logs.push(Math.log(Math.max(0.0005, base.data[i * 4]!)))
  const mean = logs.reduce((a, b) => a + b, 0) / logs.length, wide = Math.sqrt(logs.reduce((a, b) => a + (b - mean) ** 2, 0) / logs.length)
  const strong = Math.min(1.5, contrast / wide), grey = new Sheet(base.size, 2)
  for (let i = 0; i < n; i++) {
    // What skin shows between the strands is no lighter than they are.
    const v = Math.min((Math.log(Math.max(0.0005, base.data[i * 4]!)) - mean) * strong, base.data[i * 4 + 1]! < 0.6 ? -0.1 : 1.15)
    grey.data[i * 2] = 255 * (0.18 * Math.exp(Math.max(-1.25, v))) ** (1 / 2.2)
    grey.data[i * 2 + 1] = 255 * base.data[i * 4 + 3]!
  }
  const all = spread(grey, on), bumps = spread(normal, on)
  const rgba = Buffer.alloc(n * 4), rgb = Buffer.alloc(n * 3)
  for (let i = 0; i < n; i++) {
    const v = Math.round(Math.min(255, Math.max(0, all.data[i * 2]!)))
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v
    rgba[i * 4 + 3] = on[i] ? Math.round(grey.data[i * 2 + 1]!) : Math.round(all.data[i * 2 + 1]!)
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = Math.round(bumps.data[i * 3 + k]!)
  }
  const raw = { width: base.size, height: base.size }
  return {
    mean: Math.exp(mean), wide,
    base: await sharp(rgba, { raw: { ...raw, channels: 4 } }).webp({ quality, alphaQuality: 80, exact: true, effort: 6 }).toBuffer(),
    normal: await sharp(rgb, { raw: { ...raw, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer(),
  }
}

/** Where on the bare skin that hair lies over it, 0 to 1. */
export function shadeOn({ cloth, normals }: Bare, hair: Cloth, picture: Sheet, size: number, reach = 0.05) {
  const over = solid(hair), out = new Float32Array(size * size), on = new Float32Array(size * size), uv = [0, 0]
  texels(cloth, size, (i, t, shares) => {
    if (on[i]) return
    on[i] = 1
    const at = new Vector3(), way = new Vector3()
    for (let k = 0; k < 3; k++) { const v = cloth.index[t + k]!; at.addScaledVector(cloth.at[v]!, shares[k]!); way.addScaledVector(normals[v]!, shares[k]!) }
    const from = at.clone().addScaledVector(way.normalize(), -0.002), far = over.hits(from, way, reach)
    for (const d of far) {
      const near = over.nearest(from.clone().addScaledVector(way, d), 0.004)
      if (!near) continue
      const c = [0, 1, 2].map((k) => hair.index[near.triangle + k]!), share = shareOf(near.at, c.map((k) => hair.at[k]!))
      c.forEach((v, k) => { uv[0] = (k ? uv[0]! : 0) + hair.uv[v]![0] * share[k]!; uv[1] = (k ? uv[1]! : 0) + hair.uv[v]![1] * share[k]! })
      if (picture.read(uv[0]!, uv[1]!, 3) > 0.5) { out[i] = 1; break }
    }
  })
  return { over: out, on }
}

export function shareOf(p: Vector3, [a, b, c]: Vector3[]) {
  const u = b!.clone().sub(a!), v = c!.clone().sub(a!), w = p.clone().sub(a!), uu = u.dot(u), uv = u.dot(v), vv = v.dot(v), wu = w.dot(u), wv = w.dot(v), all = uu * vv - uv * uv || 1
  const s = (vv * wu - uv * wv) / all, t = (uu * wv - uv * wu) / all
  return [1 - s - t, s, t]
}
