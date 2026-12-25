// Gives a figure hands with fingers that bend. The generated figures have
// coarse hands, fingers grown together and no joints beyond the wrist. From
// the wrist on they get MakeHuman's hand instead (tools/hand-template.mjs,
// CC0), as large as their own and in the same place (tools/hand-fit.ts), in
// the skin or the gloves they had: fifteen joints in each hand, and weights
// that a person has painted.
//
//   node tools/rig-hands.ts figure.glb [out.glb] [--mittens]
//
// Run once, last of all the steps for a new figure (docs/ASSET_INTAKE.md): a
// figure that has finger joints already is left alone.
//
// The hand bones are turned as well, so that they mean the same in every
// figure: +y from the wrist to the middle knuckle, +z out of the back of the
// hand. The automatic rigs had them up to 127 degrees round the arm from
// that, and what a hand held lay askew in it.
import { resolve } from 'node:path'
import type { Accessor, Document, Node, Primitive, TextureInfo, TypedArray } from '@gltf-transform/core'
import type { Transform } from '@gltf-transform/extensions'
import sharp from 'sharp'
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { fingerOf, fingers, fitMitten, fitPair, pattern, patternFaces, Surface, type Finger, type Fit } from './hand-fit.ts'
import { body, files, handFrame, handOf, mirrored, plain, sides, tipsOf, type Side } from './hand-mesh.ts'
import { eased, type Digit } from '../src/character/fingers.ts'

const { smoothstep, lerp } = MathUtils

/** Longest edges, in metres, of the old skin that is left at the wrist. */
const longest = 0.012
/** Where the new hand begins, above the wrist, if no sleeve reaches further. */
const begin = 0.028

/** How a hand lies in its old bone: columns are the new axes. Always as a right hand. */
export function anatomy(fit: Pick<Fit, 'joints' | 'at'>) {
  const wrist = new Vector3(fit.at[3], fit.at[4], fit.at[5])
  const [, index, middle, ring, little] = fit.joints.map((line) => line[0]!) as [Vector3, Vector3, Vector3, Vector3, Vector3]
  const y = new Vector3().addScaledVector(index, 0.25).addScaledVector(middle, 0.5).addScaledVector(ring, 0.25).sub(wrist).normalize()
  const x = little.clone().sub(index)
  x.addScaledVector(y, -x.dot(y)).normalize()
  return new Matrix4().makeBasis(x, y, x.clone().cross(y))
}

/** The colour of the figure at a place in its picture, as its points carry it: red, green and blue, 0 to 1. */
export type Paint = (u: number, v: number) => readonly [number, number, number]

export async function paintOf(doc: Document): Promise<Paint | undefined> {
  const material = body(doc).primitives[0]!.getMaterial(), picture = material?.getBaseColorTexture()?.getImage()
  if (!picture) return
  const { data, info } = await sharp(picture).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const on = stretched(material!.getBaseColorTextureInfo())
  const texel = (t: number, size: number) => ((Math.floor(t * size) % size) + size) % size
  return (u, v) => {
    const [x, y] = on(u, v), at = (texel(y, info.height) * info.width + texel(x, info.width)) * 3
    return [data[at]! / 255, data[at + 1]! / 255, data[at + 2]! / 255]
  }
}
/** Packed files stretch the places over the picture. */
function stretched(info: TextureInfo | null) {
  const how = info?.getExtension<Transform>('KHR_texture_transform')
  const [x, y] = how?.getOffset() ?? [0, 0], [w, h] = how?.getScale() ?? [1, 1]
  return (u: number, v: number) => [x! + u * w!, y! + v * h!] as [number, number]
}

/**
 * The picture of bumps was made for the old hand, and turns its coarse sides
 * to where a round hand looks. On a hand that is round that shows as shards,
 * so there it is made flat. `worn` are the triangles of the new hands in the
 * picture.
 */
export async function flattenBumps(doc: Document, worn: readonly (readonly [number, number])[]) {
  const material = body(doc).primitives[0]!.getMaterial(), texture = material?.getNormalTexture(), picture = texture?.getImage()
  if (!picture) return
  const { data, info } = await sharp(picture).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const on = stretched(material!.getNormalTextureInfo()), { width, height } = info
  // A little past them, for the smaller sizes of the picture.
  const edge = width / 340
  for (let t = 0; t < worn.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const [u, v] = on(...worn[t + k]!); return [u * width, v * height] as const }) as [Spot, Spot, Spot]
    const [low, high] = [Math.min, Math.max].map((f, i) => [0, 1].map((k) => Math.round(f(a[k]!, b[k]!, c[k]!) + (i ? edge : -edge)))) as [number[], number[]]
    for (let y = low[1]!; y <= high[1]!; y++)
      for (let x = low[0]!; x <= high[0]!; x++)
        if (inside([x + 0.5, y + 0.5], a, b, c, edge)) data.set([128, 128, 255], ((((y % height) + height) % height) * width + (((x % width) + width) % width)) * 3)
  }
  texture!.setImage(await sharp(data, { raw: info }).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp')
}
type Spot = readonly [number, number]
/** Whether a point is in a triangle, or as near it as `edge`. */
function inside([x, y]: Spot, a: Spot, b: Spot, c: Spot, edge: number) {
  const way = Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) || 1
  return ([[a, b], [b, c], [c, a]] as const).every(([p, q]) =>
    (way * ((q[0] - p[0]) * (y - p[1]) - (x - p[0]) * (q[1] - p[1]))) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1) > -edge)
}
/** A colour told by how light it is, in doublings, and by its lean to red and from green to blue. */
export const tone = ([r, g, b]: readonly [number, number, number]) => {
  const light = 0.3 * r + 0.59 * g + 0.11 * b
  return [Math.log2(light + 0.03), (r - g) / (light + 0.06), (g - b) / (light + 0.06)] as const
}

/** The places in a triangle where its colours are looked at. */
const looksAt: readonly (readonly [number, number, number])[] = [
  [0.34, 0.33, 0.33], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5],
  [0.75, 0.25, 0], [0.25, 0.75, 0], [0, 0.75, 0.25], [0, 0.25, 0.75], [0.25, 0, 0.75], [0.75, 0, 0.25],
]
type Tone = readonly [number, number, number]
const blend = (tones: readonly Tone[]) => [0, 1, 2].map((k) => tones.reduce((sum, t) => sum + t[k]!, 0) / tones.length) as unknown as Tone
/** How much two colours of skin differ to the eye: 1 is an edge that shows. */
const unlike = (a: Tone, b: Tone) => Math.hypot((a[0] - b[0]) / 0.12, (a[1] - b[1]) / 0.05, (a[2] - b[2]) / 0.05)
const middling = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!

/**
 * What colour the skin of a hand has, all over and at each place, and whether
 * a colour could be its own. A generated picture has bits of sleeve and stone
 * and shadow on the hand; those do not come along to the new one.
 */
export class Complexion {
  readonly all: Tone
  readonly here: Tone[]
  /** The triangles that show skin and nothing else. */
  readonly clean: boolean[]
  /** What each of them shows on the whole. */
  readonly mean: Tone[]
  private readonly middles: readonly Vector3[]
  private readonly flats: readonly Vector3[]
  constructor(tones: readonly (readonly Tone[])[], middles: readonly Vector3[], flats: readonly Vector3[], high: (p: Vector3) => number) {
    this.middles = middles, this.flats = flats, this.mean = tones.map(blend)
    const of = (lists: readonly (readonly Tone[])[]) => [0, 1, 2].map((k) => middling(lists.flatMap((l) => l.map((t) => t[k]!)))) as unknown as Tone
    const heights = middles.map(high)
    this.all = of(tones.filter((_, t) => heights[t]! > 0.075))
    this.here = tones.map((own, t) => {
      const near = of(tones.filter((_, o) => heights[o]! > 0.03 && middles[o]!.distanceTo(middles[t]!) < 0.022 && flats[o]!.dot(flats[t]!) > 0.2).concat([own]))
      return near.map((x, k) => this.all[k]! + MathUtils.clamp(x - this.all[k]!, -[0.4, 0.07, 0.05][k]!, [0.4, 0.07, 0.05][k]!)) as unknown as Tone
    })
    this.clean = tones.map((own, t) => own.every((tone) => this.off(tone, t) < 1))
  }
  /** The colour that the skin has about a place, with no edges in it. */
  about(p: Vector3, n: Vector3): Tone | undefined {
    const sum = [0, 0, 0]
    let all = 0
    this.mean.forEach((tone, t) => {
      const facing = this.flats[t]!.dot(n)
      if (!this.clean[t] || facing < 0.1) return
      const w = facing * Math.exp(-(this.middles[t]!.distanceToSquared(p) / 0.009 ** 2) / 2)
      all += w, tone.forEach((x, k) => { sum[k]! += x * w })
    })
    return all > 1e-4 ? (sum.map((x) => x / all) as unknown as Tone) : undefined
  }
  /** The triangle by a place that is most like a colour. */
  like(tone: Tone, p: Vector3, n: Vector3, allowed: (t: number) => boolean) {
    let best = Infinity, found = -1
    this.mean.forEach((own, t) => {
      if (!this.clean[t] || this.flats[t]!.dot(n) < 0.1) return
      const cost = unlike(own, tone) + this.middles[t]!.distanceTo(p) / 0.02
      if (cost < best && allowed(t)) best = cost, found = t
    })
    return found
  }
  /** How far a colour lies from the skin's by triangle `t`, or from all of it: 1 is as far as skin goes. */
  off(tone: Tone, t = -1) {
    const skin = this.here[t] ?? this.all, wide = t < 0 ? 1.4 : 1
    return Math.hypot((tone[0] - skin[0]) / 0.42, (tone[1] - skin[1]) / 0.1, (tone[2] - skin[2]) / 0.08) / wide
  }
}

/** One number for each kind of value a vertex carries, in the order of the file. */
interface Skin {
  primitive: Primitive
  names: string[]
  lists: { accessor: Accessor; size: number; data: number[] }[]
  /** The share of each vertex by joint. */
  shares: Map<number, number>[]
  index: number[]
}

function read(primitive: Primitive): Skin {
  const names = primitive.listSemantics().filter((name) => !/JOINTS|WEIGHTS/.test(name))
  const lists = names.map((name) => {
    const accessor = primitive.getAttribute(name)!, size = accessor.getElementSize(), data = new Array<number>(accessor.getCount() * size), one: number[] = []
    for (let i = 0; i < accessor.getCount(); i++) accessor.getElement(i, one).forEach((x, k) => { data[i * size + k] = x })
    return { accessor, size, data }
  })
  const joints = primitive.getAttribute('JOINTS_0')!, weights = primitive.getAttribute('WEIGHTS_0')!
  const j = [0, 0, 0, 0], w = [0, 0, 0, 0]
  const shares = Array.from({ length: joints.getCount() }, (_, i) => {
    joints.getElement(i, j), weights.getElement(i, w)
    const all = new Map<number, number>()
    j.forEach((slot, k) => { if (w[k]! > 0) all.set(slot, (all.get(slot) ?? 0) + w[k]!) })
    return all
  })
  const indices = primitive.getIndices()!
  return { primitive, names, lists, shares, index: Array.from({ length: indices.getCount() }, (_, i) => indices.getScalar(i)) }
}

/** The same kind of array as before, holding `data`. */
function store(doc: Document, was: Accessor, data: ArrayLike<number>, normalized: boolean) {
  const old = was.getArray()!
  const array = new (old.constructor as new (n: number) => TypedArray)(data.length)
  const most = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[old.constructor.name]
  for (let i = 0; i < data.length; i++) {
    const x = data[i]!
    array[i] = most === undefined ? x : Math.round(normalized ? MathUtils.clamp(x, most === 127 || most === 32767 ? -1 : 0, 1) * most : x)
  }
  return doc.createAccessor(was.getName()).setType(was.getType()).setBuffer(was.getBuffer()).setNormalized(was.getNormalized()).setArray(array)
}

export interface Report {
  side: Side
  /** How far the new hand lies from the old one, on the whole, in metres. */
  error: number
  /** The fingers that stood free, by which the others were found. */
  named: Finger[]
  /** How far the hand bone was turned about the arm, in degrees. */
  roll: number
  /** Where the new hand begins, in metres above the wrist. */
  cut: number
  /** What is left of the old hand above that: nothing, if all is well. */
  left: number
  /** Where the triangles of the new hand are in the picture, corner by corner. */
  worn: [number, number][]
}

const handsOf = (doc: Document) => sides.map((side) => {
  const hand = handOf(doc, side)!
  return side === 'Left' ? mirrored(hand) : hand
})

/** Finds the hands of a figure; nothing for one that has finger joints already. */
export function fitHands(doc: Document, mittens = false): Fit[] | undefined {
  if (body(doc).joints.some((j) => /Hand(Thumb|Index)/.test(plain(j)))) return
  const jobs = handsOf(doc).map((h) => ({ skin: { spots: h.spots, normals: h.normals, triangles: h.triangles }, held: h.held, tips: tipsOf(h) }))
  return mittens ? jobs.map(fitMitten) : fitPair(jobs)
}

export function rigHands(doc: Document, fits: readonly Fit[], paint?: Paint, mittens = false): Report[] {
  const { skin, joints, primitives, node } = body(doc), hands = handsOf(doc)

  const inverses = skin.getInverseBindMatrices()!
  const binds = joints.map((_, i) => new Matrix4().fromArray(inverses.getElement(i, new Array(16))))
  const skins = primitives.map(read)
  const reports: Report[] = []
  const born: Node[] = []

  sides.forEach((side, h) => {
    const fit = fits[h]!, slot = joints.findIndex((n) => plain(n) === side + 'Hand'), bone = joints[slot]!
    const frame = handFrame(doc, slot), size = new Vector3().setFromMatrixScale(new Matrix4().fromArray(bone.getWorldMatrix())).x
    const flip = side === 'Left' ? new Matrix4().makeScale(-1, 1, 1) : new Matrix4()
    const into = flip.clone().multiply(frame), back = into.clone().invert()

    // 1. The joints. Slots for them come after all the others.
    const right = anatomy(fit)
    // A left hand is the mirror picture, with its x to the thumb.
    const own = side === 'Left' ? mirror(right) : right
    const turn = new Quaternion().setFromRotationMatrix(own)
    const first = joints.length + born.length
    const unit = 1 / size
    const toNew = own.clone().invert()
    binds[slot] = new Matrix4().makeRotationFromQuaternion(turn).invert().multiply(binds[slot]!)
    const facing = new Quaternion().fromArray(bone.getRotation())
    bone.setRotation(facing.multiply(turn).toArray() as [number, number, number, number])
    for (const clip of doc.getRoot().listAnimations())
      for (const channel of clip.listChannels()) {
        if (channel.getTargetNode() !== bone || channel.getTargetPath() !== 'rotation') continue
        const sampler = channel.getSampler()!, output = sampler.getOutput()!, q = new Quaternion(), four: number[] = []
        const data: number[] = []
        for (let i = 0; i < output.getCount(); i++) q.fromArray(output.getElement(i, four)).multiply(turn).normalize().toArray(data, i * 4)
        sampler.setOutput(store(doc, output, data, output.getNormalized()))
      }
    const thick = thickness(fit)
    // Like the places of the joints, the sizes are in the units of the figure.
    bone.setExtras({ ...bone.getExtras(), palm: round(thick.palm * unit) })
    const digits: Digit[] = [], own15: Node[] = []
    fingers.forEach((finger, f) => {
      let parent = bone
      const above = new Matrix4()
      for (let k = 0; k < 3; k++) {
        // In the new frame of the hand, in metres.
        const at = (p: Vector3) => p.clone().applyMatrix4(flip).applyMatrix4(toNew)
        const from = at(fit.joints[f]![k]!), to = at(fit.joints[f]![k + 1]!)
        if (!k) digits.push({ root: from.clone(), long: [0, 0, 0], thick: thick.fingers[f]! })
        const y = to.clone().sub(from), long = y.length()
        y.divideScalar(long)
        ;(digits[f]!.long as number[])[k] = long
        const z = fit.backs[f]![k]!.clone().applyMatrix4(flip).applyMatrix4(toNew)
        z.addScaledVector(y, -z.dot(y)).normalize()
        const here = new Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(from.multiplyScalar(unit))
        binds.push(here.clone().invert().multiply(binds[slot]!))
        const made = doc.createNode(bone.getName() + finger + (k + 1))
          .setTranslation(new Vector3().setFromMatrixPosition(above.clone().invert().multiply(here)).toArray())
          .setExtras({ long: round(long * unit), thick: round(thick.fingers[f]![k]! * unit) })
        parent.addChild(made), born.push(made), own15.push(made)
        parent = made, above.copy(here)
      }
    })

    // They rest as an easy hand does, however the figure was modelled.
    eased({ side: side === 'Right' ? 1 : -1, palm: thick.palm, digits }).forEach((q, i) => own15[i]!.setRotation(q.toArray() as [number, number, number, number]))

    // 2. The old hand, as the new one was fitted to it. It is made rounder at
    // the wrist, where the new hand grows out of it.
    const upright = right.clone().invert().multiply(into), straight = back.clone().transpose()
    const one = skins[0]!, label = new Map<string, Finger>()
    for (const f of fit.known) for (const i of f.spots) label.set(key(hands[h]!.spots[i]!), f.finger)
    refine(one, upright, slot)
    const shape = new Surface(fit.points, patternFaces), up = right.clone().invert().elements
    const high = (p: Vector3) => p.x * up[1]! + p.y * up[5]! + p.z * up[9]! + up[13]!
    // The line up through the middle of the wrist, from where the wrist is.
    const axis = new Vector3(up[1], up[5], up[9]), core = new Vector3()
    const around = fit.points.filter((p) => Math.abs(high(p) - begin) < 0.015)
    for (const p of around) core.addScaledVector(p, 1 / around.length)
    core.addScaledVector(axis, -high(core))
    if (mittens) tighten(one, slot, into, core, axis, high)
    const old = { index: [] as number[], points: [] as Vector3[], normals: [] as Vector3[], finger: [] as (Finger | undefined)[], faces: [] as [number, number, number][] }
    {
      const slots = new Map<number, number>(), { places, normals } = spaces(one)
      const of = (i: number) => {
        if (!slots.has(i)) {
          slots.set(i, old.points.length)
          const at = new Vector3().fromArray(places, i * 3).applyMatrix4(into)
          old.index.push(i), old.points.push(at), old.finger.push(label.get(key(at)))
          old.normals.push(new Vector3().fromArray(normals, i * 3).transformDirection(straight))
        }
        return slots.get(i)!
      }
      for (let t = 0; t < one.index.length; t += 3) {
        const three = one.index.slice(t, t + 3)
        if (!three.every((i) => (one.shares[i]!.get(slot) ?? 0) > 0.02)) continue
        // A left hand was turned over to be fitted.
        if (side === 'Left') three.reverse()
        old.faces.push(three.map(of) as [number, number, number])
      }
    }
    let skinned = new Surface(old.points, old.faces, old.normals)
    const charts = chartsOf(old.faces, old.points.length)
    // Where in the picture a place on the old hand is, and what it shows.
    const picture = one.lists[one.names.indexOf('TEXCOORD_0')]?.data
    const corner = (c: number, k: number) => picture![old.index[c]! * 2 + k]!
    const placed = ({ triangle, share }: { triangle: number; share: readonly number[] }) => [0, 1].map((k) => old.faces[triangle]!.reduce((sum, c, q) => sum + corner(c, k) * share[q]!, 0)) as [number, number]
    const flesh = paint && picture && !mittens ? new Complexion(
      old.faces.map((_, triangle) => looksAt.map((share) => tone(paint(...placed({ triangle, share }))))),
      old.faces.map((face) => face.reduce((sum, c) => sum.addScaledVector(old.points[c]!, 1 / 3), new Vector3())), skinned.flats, high,
    ) : undefined
    // A thumb spread wide stands off the fitted hand as a sleeve does, but it is skin.
    const cloth = new Set<number>()
    old.faces.forEach((face, triangle) => {
      if (!flesh || looksAt.filter((share) => flesh.off(tone(paint!(...placed({ triangle, share })))) > 1).length > 4) for (const c of face) cloth.add(c)
    })
    const cut = mittens ? 0.012 : cuff(old.points.filter((_, i) => cloth.has(i) && one.shares[old.index[i]!]!.get(slot)! > 0.5), shape, high)

    // What stays of the old hand's skin, out of a long sleeve, takes the shape
    // of the new hand.
    const spot = new Vector3()
    if (flesh && cut > begin + 0.008) {
      const { places, normals } = spaces(one), edges = [...cloth].map((i) => old.points[i]!.clone())
      const moved = old.points.map((p, i) => {
        const y = high(p)
        if (y < 0.02 || y > cut + 0.02 || (one.shares[old.index[i]!]!.get(slot) ?? 0) < 0.5) return
        const to = shape.nearest(p, old.normals[i]!, 0.2, 0.012)
        const w = to && smoothstep(y, 0.02, 0.038) * smoothstep(Math.min(...edges.map((e) => e.distanceTo(p))), 0.001, 0.01)
        return w ? { ...rounded(shape, to.triangle, to.share), w } : undefined
      })
      moved.forEach((to, i) => {
        if (!to) return
        const at = old.index[i]! * 3
        old.points[i]!.lerp(to.at, to.w), old.normals[i]!.lerp(to.normal, to.w).normalize()
        spot.copy(old.points[i]!).applyMatrix4(back).toArray(places, at)
        spot.copy(old.normals[i]!).transformDirection(into.clone().transpose()).toArray(normals, at)
      })
      skinned = new Surface(old.points, old.faces, old.normals)
    }

    // 3. From the wrist on, the old hand goes.
    const slotOf = new Map(old.index.map((i, o) => [i, o]))
    const left = clip(one, upright, slot, cut, (p, i) => (flesh && slotOf.has(i) && !cloth.has(slotOf.get(i)!)) || shape.nearest(spot.copy(p).applyMatrix4(right), none, -2, mittens ? 0.12 : 0.02) !== undefined)

    // 4. The new hand, in the skin of the old one.
    const made = new Map<string, number>(), over = into.clone().transpose(), way = new Vector3()
    // Fine enough there to follow the corners of the old skin.
    const points = [...fit.points], looks = [...shape.normals], parts = pattern.weights.map((w) => new Map(Array.from({ length: w.length / 2 }, (_, k) => [w[k * 2]!, w[k * 2 + 1]!])))
    let faces: number[] = pattern.light
    for (const least of [0.014, 0.0085, 0.006])
      faces = split(faces, (i, j) => {
        const a = high(points[i]!), b = high(points[j]!)
        if (Math.max(a, b) < cut - 0.006 || Math.min(a, b) > cut + 0.008 || points[i]!.distanceTo(points[j]!) < least) return -1
        points.push(points[i]!.clone().add(points[j]!).multiplyScalar(0.5)), looks.push(looks[i]!.clone().add(looks[j]!).normalize())
        const both = new Map<number, number>()
        for (const from of [parts[i]!, parts[j]!]) for (const [bone, w] of from) both.set(bone, (both.get(bone) ?? 0) + w / 2)
        return parts.push(both) - 1
      }, (i, j) => points[i]!.distanceTo(points[j]!))
    const lies = (t: number) => { const [a, b, c] = old.faces[t]!; return old.finger[a] ?? old.finger[b] ?? old.finger[c] }
    // Whether a place in the picture is on this piece of it.
    const pieces = new Map<number, number[]>()
    old.faces.forEach(([a], t) => { const chart = charts[a]!; pieces.set(chart, [...(pieces.get(chart) ?? []), t]) })
    const painted = (chart: number, [u, v]: readonly [number, number]) => pieces.get(chart)!.some((t) => {
      const [a, b, c] = old.faces[t]!, [ax, ay, bx, by, cx, cy] = [corner(a, 0), corner(a, 1), corner(b, 0), corner(b, 1), corner(c, 0), corner(c, 1)]
      const whole = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (Math.abs(whole) < 1e-12) return false
      const q = ((u - ax) * (cy - ay) - (cx - ax) * (v - ay)) / whole, r = ((bx - ax) * (v - ay) - (u - ax) * (by - ay)) / whole
      return q > -0.03 && r > -0.03 && q + r < 1.03
    })
    const reach = mittens ? 0.06 : 0.04, fade = mittens ? 0.045 : 0.026, worn: [number, number][] = []
    for (let t = 0; t < faces.length; t += 3) {
      const face = faces.slice(t, t + 3)
      if (Math.max(...face.map((i) => high(points[i]!))) < cut - 0.006) continue
      const [finger] = face.map((i) => fingerOf(heavy[i] ?? 0)).filter(Boolean)
      const ours = (n: number) => { const f = finger && lies(n); return !f || f === finger }
      const middle = new Vector3(), flat = new Vector3()
      for (const i of face) middle.addScaledVector(points[i]!, 1 / 3), flat.add(looks[i]!)
      flat.normalize()
      const nearest = (allowed: (t: number) => boolean = () => true) =>
        skinned.nearest(middle, flat, 0.25, reach, (t) => ours(t) && allowed(t)) ?? skinned.nearest(middle, flat, -0.3, reach, allowed) ?? skinned.nearest(middle, flat, -2, Infinity, allowed)
      let hit = nearest()!
      // The corners of a triangle take their colours from one and the same
      // piece of the picture: between two pieces lies all the rest of it.
      const same = (t: number) => charts[old.faces[t]![0]] === charts[old.faces[hit.triangle]![0]]
      const from = (i: number) => skinned.nearest(points[i]!, looks[i]!, 0, 0.02, (t) => same(t) && ours(t)) ?? skinned.nearest(points[i]!, looks[i]!, -2, Infinity, same)!
      let name = ':' + charts[old.faces[hit.triangle]![0]]!
      let places: [number, number][] | undefined
      if (picture) {
        // Past the edge of a hollow piece as well: then all of the triangle
        // comes closer to its middle.
        const drawn = (centre: readonly number[], three: readonly (readonly number[])[], good: (at: [number, number]) => boolean) => {
          const at = (share: readonly number[], s: number) => [0, 1].map((k) => centre[k]! + (three.reduce((sum, c, q) => sum + c[k]! * share[q]!, 0) - centre[k]!) * s) as [number, number]
          let s = 1
          while (s > 0.02 && !looksAt.every((share) => good(at(share, s)))) s *= 0.6
          return { s, three: [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((share) => at(share, s)) }
        }
        const chart = charts[old.faces[hit.triangle]![0]]!, three = face.map((i) => placed(from(i)))
        const fair = (t: number) => (at: [number, number]) => !flesh || flesh.off(tone(paint!(...at)), t) < 1.25
        let patch = drawn(placed(hit), three, (at) => painted(chart, at))
        const shown = (three: readonly (readonly number[])[]) => looksAt.map((share) => [0, 1].map((k) => three.reduce((sum, c, q) => sum + c[k]! * share[q]!, 0)) as [number, number])
        // The same patch of skin, somewhere else.
        const move = (to: { triangle: number; share: readonly number[] }) => {
          const centre = placed(to), chart = charts[old.faces[to.triangle]![0]]!
          const moved = three.map((c) => c.map((x, k) => x - three.reduce((sum, o) => sum + o[k]!, 0) / 3 + centre[k]!))
          return { ...drawn(centre, moved, (at) => painted(chart, at) && fair(to.triangle)(at)), s: 0 }
        }
        if (flesh && !shown(patch.three).every(fair(hit.triangle))) {
          // Something that is not skin: the nearest place that shows nothing else.
          const clean = nearest((t) => flesh.clean[t]!)
          if (clean) patch = move({ ...clean, share: clean.share.map((x) => (x + 1 / 3) / 2) })
        }
        // Lighter or darker than the skin about it, as pieces of a picture can
        // be: it would stand out as a triangle.
        const about = flesh?.about(middle, flat)
        if (about) {
          const off = (three: readonly (readonly number[])[]) => unlike(blend(shown(three).map((at) => tone(paint!(...at)))), about)
          if (off(patch.three) > 1) {
            const like = flesh!.like(about, middle, flat, ours), other = like < 0 ? undefined : move({ triangle: like, share: [1 / 3, 1 / 3, 1 / 3] })
            if (other && off(other.three) < 0.7 * off(patch.three)) patch = other
          }
        }
        if (patch.s < 1) name += ':' + t, places = patch.three
      }
      const corners = face.map((i, c) => {
        const known = made.get(i + name)
        if (known !== undefined) return known
        const p = points[i]!, n = looks[i]!, own = from(i), three = old.faces[own.triangle]!.map((c) => old.index[c]!)

        // It bends as the old skin did at the wrist, and as a hand above it.
        const y = high(p), sure = smoothstep(y, cut + 0.004, cut + 0.03), shares = new Map<number, number>()
        const give = (joint: number, w: number) => { if (w > 0.002) shares.set(joint, (shares.get(joint) ?? 0) + w) }
        three.forEach((c, k) => { for (const [joint, w] of one.shares[c]!) give(joint, w * own.share[k]! * (1 - sure)) })
        for (const [bone, w] of parts[i]!) give(bone ? first + bone - 1 : slot, w * sure)

        // It grows out of the old skin, and goes on a little way under it.
        const grown = 1 - smoothstep(y, cut + 0.001, cut + fade), place = p.clone(), look = n.clone()
        // At the same height, on the same side.
        const wrist = grown > 0 && skinned.leaves(spot.copy(core).addScaledVector(axis, y), way.copy(p).sub(spot).normalize(), p.distanceTo(spot))
        if (wrist) {
          const round = rounded(skinned, wrist.triangle, wrist.share)
          round.at.addScaledVector(round.normal, -0.0003 - 0.0009 * smoothstep(cut - y, 0, 0.006))
          place.lerp(round.at, grown), look.lerp(round.normal, grown).normalize()
        }
        const slotOf = one.shares.length, was = new Vector3()
        old.faces[own.triangle]!.forEach((c, k) => was.addScaledVector(old.normals[c]!, own.share[k]!))
        const lean = new Quaternion().setFromUnitVectors(was.normalize(), look)
        one.lists.forEach(({ data, size }, l) => {
          const name = one.names[l]!, value = Array.from({ length: size }, (_, k) => three.reduce((sum, c, q) => sum + data[c * size + k]! * own.share[q]!, 0))
          if (name === 'POSITION') data.push(...place.clone().applyMatrix4(back).toArray())
          else if (name === 'NORMAL') data.push(...look.clone().transformDirection(over).toArray())
          else if (name === 'TANGENT') data.push(...new Vector3().fromArray(value).transformDirection(into).applyQuaternion(lean).transformDirection(back).toArray(), value[3]!)
          else if (name === 'TEXCOORD_0' && places) data.push(...places[c]!)
          else data.push(...value)
        })
        one.shares.push(shares)
        made.set(i + name, slotOf)
        return slotOf
      })
      if (picture) worn.push(...corners.map((i) => [picture[i * 2]!, picture[i * 2 + 1]!] as [number, number]))
      one.index.push(...(side === 'Left' ? corners.reverse() : corners))
    }
    reports.push({ side, error: fit.error, named: fit.named, roll: Math.atan2(own.elements[8]!, own.elements[10]!) * MathUtils.RAD2DEG, cut, left, worn })
  })

  for (const one of skins) tidy(one)
  makeRoom(skins, binds, node)
  for (const made of born) skin.addJoint(made)
  skin.setInverseBindMatrices(store(doc, inverses, binds.flatMap((m) => m.toArray()), false))
  for (const one of skins) write(doc, one)
  return reports
}

const round = (x: number) => Math.round(x * 1e5) / 1e5
/** A turn seen in the mirror, still a turn: x changes its side twice. */
function mirror(m: Matrix4) {
  const x = new Vector3(), y = new Vector3(), z = new Vector3()
  m.extractBasis(x, y, z)
  y.x *= -1, z.x *= -1
  return new Matrix4().makeBasis(y.clone().cross(z), y, z)
}

const heavy = pattern.weights.map((w) => {
  let bone = 0, most = 0
  for (let k = 0; k < w.length; k += 2) if (w[k + 1]! > most) most = w[k + 1]!, bone = w[k]!
  return bone
})

/** From the bones to the skin on the inside: of each part of each finger, and of the palm under the knuckles. */
function thickness(fit: Fit) {
  const depth = (bone: number, from: Vector3, to: Vector3, back: Vector3) => {
    const y = to.clone().sub(from), long = y.length(), q = new Vector3(), found: number[] = []
    y.divideScalar(long)
    fit.points.forEach((p, i) => {
      if (heavy[i] !== bone) return
      q.copy(p).sub(from)
      const t = q.dot(y) / long
      if (t > 0.3 && t < 0.8) found.push(-q.dot(back))
    })
    found.sort((a, b) => a - b)
    return found.length ? found[Math.floor(found.length * 0.92)]! : 0.008
  }
  const across = anatomy(fit), x = new Vector3(), y = new Vector3(), z = new Vector3()
  across.extractBasis(x, y, z)
  const knuckles = fit.joints[2]![0]!.clone().add(fit.joints[3]![0]!).multiplyScalar(0.5), q = new Vector3(), palm: number[] = []
  fit.points.forEach((p) => {
    q.copy(p).sub(knuckles)
    if (Math.abs(q.dot(x)) < 0.02 && q.dot(y) < 0 && q.dot(y) > -0.02) palm.push(-q.dot(z))
  })
  return {
    palm: Math.max(0.006, ...palm),
    fingers: fingers.map((_, f) => [0, 1, 2].map((k) => depth(1 + f * 3 + k, fit.joints[f]![k]!, fit.joints[f]![k + 1]!, fit.backs[f]![k]!)) as [number, number, number]),
  }
}

/** A place on the pattern, on the round surface its normals tell of. */
function rounded(surface: Surface, t: number, share: readonly [number, number, number]) {
  const corners = surface.triangles[t]!, flat = new Vector3(), at = new Vector3(), normal = new Vector3(), one = new Vector3()
  corners.forEach((i, c) => flat.addScaledVector(surface.points[i]!, share[c]!))
  corners.forEach((i, c) => {
    const n = surface.normals[i]!
    const off = one.copy(flat).sub(surface.points[i]!).dot(n)
    one.copy(flat).addScaledVector(n, -off)
    at.addScaledVector(one, share[c]!), normal.addScaledVector(n, share[c]!)
  })
  return { at: flat.lerp(at, 0.75), normal: normal.normalize() }
}

const none = new Vector3()
/** Points in one place have one name, whatever seams part them there (as in hand-mesh.ts). */
const key = (p: Vector3) => p.toArray().map((x) => Math.round(x * 2e4)).join()
const spaces = (one: Skin) => ({ places: one.lists[one.names.indexOf('POSITION')]!.data, normals: one.lists[one.names.indexOf('NORMAL')]!.data })

/** Which piece of the picture each point lies on: those that triangles join. */
function chartsOf(triangles: readonly (readonly [number, number, number])[], count: number) {
  const up = Array.from({ length: count }, (_, i) => i)
  const top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i }
  for (const [a, b, c] of triangles) up[top(b)] = top(a), up[top(c)] = top(a)
  return up.map((_, i) => top(i))
}

/** How far up the hand a sleeve reaches: what stands well out from the hand that was fitted. */
function cuff(points: readonly Vector3[], shape: Surface, high: (p: Vector3) => number) {
  let up = begin
  for (const p of points) {
    const y = high(p)
    if (y > up - 0.004 && y < 0.06 && !shape.nearest(p, none, -2, 0.0095)) up = y + 0.004
  }
  return up
}

/** The bag of a mitten begins to widen at the wrist: the leather is drawn in there, as a glove is. */
function tighten(one: Skin, slot: number, into: Matrix4, core: Vector3, axis: Vector3, high: (p: Vector3) => number) {
  const { places } = spaces(one), back = into.clone().invert(), p = new Vector3(), middle = new Vector3()
  one.shares.forEach((share, i) => {
    if ((share.get(slot) ?? 0) < 0.02) return
    p.fromArray(places, i * 3).applyMatrix4(into)
    const y = high(p), far = p.sub(middle.copy(core).addScaledVector(axis, y)).length(), most = lerp(0.15, 0.046, smoothstep(y, -0.03, 0.004))
    // A coat that hangs by the hand is no glove.
    if (far > most && far < 0.13 && y < 0.12) p.multiplyScalar(most / far).add(middle).applyMatrix4(back).toArray(places, i * 3)
  })
}

/** Cuts the old hand off in an even line at the height `cut`. Returns how many of its triangles are left above. */
function clip(one: Skin, into: Matrix4, slot: number, cut: number, hand: (p: Vector3, i: number) => boolean) {
  const { places } = spaces(one), at = new Vector3(), edges = new Map<string, number>(), next: number[] = [], known = new Map<number, boolean>()
  const high = (i: number) => at.fromArray(places, i * 3).applyMatrix4(into).y - cut
  const ours = (i: number) => {
    if (!known.has(i)) known.set(i, (one.shares[i]!.get(slot) ?? 0) > 0.3 && hand(at.fromArray(places, i * 3).applyMatrix4(into), i))
    return known.get(i)!
  }
  const between = (i: number, j: number) => {
    if (i > j) [i, j] = [j, i]
    const name = i + ',' + j, was = edges.get(name)
    if (was !== undefined) return was
    const a = high(i), t = a / (a - high(j)), made = one.shares.length, share = new Map<number, number>()
    for (const { data, size } of one.lists) for (let k = 0; k < size; k++) data.push(lerp(data[i * size + k]!, data[j * size + k]!, t))
    for (const [from, w] of [[i, 1 - t], [j, t]] as const) for (const [joint, v] of one.shares[from]!) share.set(joint, (share.get(joint) ?? 0) + v * w)
    one.shares.push(share), edges.set(name, made)
    return made
  }
  let left = 0
  for (let t = 0; t < one.index.length; t += 3) {
    const three = one.index.slice(t, t + 3)
    // Far from the hand, or not the hand's.
    if (!three.some((i) => (one.shares[i]!.get(slot) ?? 0) > 0.3)) { next.push(...three); continue }
    const over = three.map((i) => high(i) > 0)
    if (!over.some(Boolean)) { next.push(...three); continue }
    if (!three.every((i, k) => !over[k] || ours(i))) {
      if (three.every((i) => (one.shares[i]!.get(slot) ?? 0) > 0.5)) left++
      next.push(...three)
      continue
    }
    if (over.every(Boolean)) continue
    // What lies below the cut: three corners or four, in the order they had.
    const rest: number[] = []
    three.forEach((i, k) => {
      const j = three[(k + 1) % 3]!
      if (!over[k]) rest.push(i)
      if (over[k] !== over[(k + 1) % 3]) rest.push(between(i, j))
    })
    for (let k = 2; k < rest.length; k++) next.push(rest[0]!, rest[k - 1]!, rest[k]!)
  }
  one.index = next
  return left
}

/** Drops the points that no triangle uses any more. */
function tidy(one: Skin) {
  const slots = new Map<number, number>()
  for (const i of one.index) if (!slots.has(i)) slots.set(i, slots.size)
  const order = [...slots.keys()]
  for (const list of one.lists) list.data = order.flatMap((i) => list.data.slice(i * list.size, (i + 1) * list.size))
  one.shares = order.map((i) => one.shares[i]!)
  one.index = one.index.map((i) => slots.get(i)!)
}

/** Parts the triangles whose edges `middle` gives a new point, and leaves those alone where it gives -1. */
function split(index: readonly number[], middle: (i: number, j: number) => number, long: (i: number, j: number) => number) {
  const middles = new Map<string, number>(), next: number[] = []
  const between = (i: number, j: number) => {
    const name = i < j ? i + ',' + j : j + ',' + i
    if (!middles.has(name)) middles.set(name, middle(i, j))
    return middles.get(name)!
  }
  for (let t = 0; t < index.length; t += 3) {
    const c = [index[t]!, index[t + 1]!, index[t + 2]!] as const
    const m = [between(c[0], c[1]), between(c[1], c[2]), between(c[2], c[0])] as const
    const parted = m.filter((v) => v >= 0).length
    if (parted === 3) next.push(c[0], m[0], m[2], m[0], c[1], m[1], m[2], m[1], c[2], m[0], m[1], m[2])
    else if (!parted) next.push(...c)
    else for (let k = 0; k < 3; k++) {
      const [p, q, r] = [c[k]!, c[(k + 1) % 3]!, c[(k + 2) % 3]!], [pq, qr, rp] = [m[k]!, m[(k + 1) % 3]!, m[(k + 2) % 3]!]
      if (parted === 1 && pq >= 0) next.push(p, pq, r, pq, q, r)
      if (parted === 2 && rp < 0) {
        next.push(pq, q, qr)
        // Of the two ways to cut what is left, the shorter.
        if (long(p, qr) < long(pq, r)) next.push(p, pq, qr, p, qr, r)
        else next.push(p, pq, r, pq, qr, r)
      }
    }
  }
  return next
}

/** Splits the long edges at the wrist, the longest first. What an edge does depends on its own ends alone, so the skin stays closed. */
function refine(one: Skin, into: Matrix4, slot: number) {
  const place = one.lists[one.names.indexOf('POSITION')]!.data, normals = one.lists[one.names.indexOf('NORMAL')]!.data
  const a = new Vector3(), b = new Vector3(), m = new Vector3(), c = new Vector3(), back = into.clone().invert(), straight = back.clone().transpose()
  const spot = (out: Vector3, i: number) => out.fromArray(place, i * 3).applyMatrix4(into)
  // Which way the skin looks at each place, whatever seams part it there.
  const looks: Vector3[] = [], together = new Map<string, Vector3>()
  for (let i = 0; i < one.shares.length; i++) {
    if (!one.shares[i]!.has(slot)) continue
    const key = spot(a, i).toArray().map((x) => Math.round(x * 2e4)).join()
    if (!together.has(key)) together.set(key, new Vector3())
    looks[i] = together.get(key)!.add(b.fromArray(normals, i * 3).transformDirection(straight))
  }
  for (const n of together.values()) n.normalize()
  for (const least of [0.06, 0.036, 0.022, 0.015, 0]) {
    const middle = (i: number, j: number) => {
      let made = -1
      const held = Math.min(one.shares[i]!.get(slot) ?? 0, one.shares[j]!.get(slot) ?? 0)
      if (held > 0.3) {
        spot(a, i), spot(b, j)
        const y = Math.min(a.y, b.y)
        if (y < 0.06 && a.distanceTo(b) > Math.max(least, lerp(0.024, longest, smoothstep(y, -0.03, 0.01)))) {
          made = one.shares.length
          for (const { data, size } of one.lists) for (let k = 0; k < size; k++) data.push((data[i * size + k]! + data[j * size + k]!) / 2)
          const share = new Map<number, number>()
          for (const from of [one.shares[i]!, one.shares[j]!]) for (const [joint, w] of from) share.set(joint, (share.get(joint) ?? 0) + w / 2)
          one.shares.push(share)
          // Round between the two: on both their planes, as nearly as it can be.
          const [p, q] = [looks[i]!, looks[j]!], half = 0.75 / 2
          m.addVectors(a, b).multiplyScalar(0.5)
          const [over, under] = [c.copy(m).sub(a).dot(p), c.copy(m).sub(b).dot(q)]
          m.addScaledVector(p, -over * half).addScaledVector(q, -under * half)
          looks[made] = p.clone().add(q).normalize()
          m.applyMatrix4(back).toArray(place, made * 3)
        }
      }
      return made
    }
    one.index = split(one.index, middle, (i, j) => spot(a, i).distanceTo(spot(b, j)))
  }
}

/** Packed places are whole numbers from 0 up: where a rounder finger went below, the whole figure moves in its box. */
function makeRoom(skins: readonly Skin[], binds: readonly Matrix4[], node: Node) {
  const lists = skins.map((one) => one.lists[one.names.indexOf('POSITION')]!)
  if (lists.some(({ accessor }) => accessor.getArray() instanceof Float32Array)) return
  const low = [0, 0, 0]
  for (const { data } of lists) data.forEach((x, i) => { low[i % 3] = Math.min(low[i % 3]!, Math.floor(x)) })
  if (low.every((x) => !x)) return
  for (const { data } of lists) data.forEach((x, i) => { data[i] = x - low[i % 3]! })
  const back = new Matrix4().makeTranslation(low[0]!, low[1]!, low[2]!)
  for (const bind of binds) bind.multiply(back)
  const place = new Matrix4().fromArray(node.getMatrix()).multiply(back)
  node.setTranslation(new Vector3().setFromMatrixPosition(place).toArray())
}

function write(doc: Document, one: Skin) {
  const { primitive } = one
  one.names.forEach((name, n) => {
    const { accessor, data, size } = one.lists[n]!
    if (name === 'NORMAL' || name === 'TANGENT')
      for (let i = 0; i < data.length; i += size) {
        const long = Math.hypot(data[i]!, data[i + 1]!, data[i + 2]!) || 1
        for (let k = 0; k < 3; k++) data[i + k]! /= long
        if (size === 4) data[i + 3] = data[i + 3]! < 0 ? -1 : 1
      }
    primitive.setAttribute(name, store(doc, accessor, data, accessor.getNormalized()))
  })
  const weights = primitive.getAttribute('WEIGHTS_0')!, joints = primitive.getAttribute('JOINTS_0')!
  const whole = weights.getNormalized(), j: number[] = [], w: number[] = []
  for (const share of one.shares) {
    const four = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4)
    while (four.length < 4) four.push([0, 0])
    const sum = four.reduce((s, [, v]) => s + v, 0)
    const values = four.map(([, v]) => (whole ? Math.round((v / sum) * 255) : v / sum))
    // Whole steps add up as well.
    if (whole) values[0]! += 255 - values.reduce((s, v) => s + v, 0)
    four.forEach(([slot], k) => { j.push(values[k] ? slot : 0), w.push(whole ? values[k]! / 255 : values[k]!) })
  }
  primitive.setAttribute('JOINTS_0', store(doc, joints, j, false))
  primitive.setAttribute('WEIGHTS_0', store(doc, weights, w, whole))
  const old = primitive.getIndices()!, count = one.shares.length
  const array = count > 65535 ? new Uint32Array(one.index) : new Uint16Array(one.index)
  primitive.setIndices(doc.createAccessor(old.getName()).setType('SCALAR').setBuffer(old.getBuffer()).setArray(array))
}

/** Writes what is used and nothing else. */
export async function rigFile(from: string, to: string, mittens = false) {
  const io = await files(), doc = await io.read(from), fits = fitHands(doc, mittens)
  if (!fits) return
  const reports = rigHands(doc, fits, await paintOf(doc), mittens)
  await flattenBumps(doc, reports.flatMap((r) => r.worn))
  for (const accessor of doc.getRoot().listAccessors()) if (accessor.listParents().length < 2) accessor.dispose()
  await io.write(to, doc)
  return reports
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [from, to = from] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  if (!from) throw new Error('usage: node tools/rig-hands.ts figure.glb [out.glb] [--mittens]')
  const reports = await rigFile(from, to!, process.argv.includes('--mittens'))
  if (!reports) console.log(from, 'has fingers already')
  else for (const r of reports) console.log(from.split('/').at(-1), r.side, `${(r.error * 1000).toFixed(1)} mm off, palm turned ${r.roll.toFixed(0)}°, from ${(r.cut * 1000).toFixed(0)} mm above the wrist, ${r.left} triangles left over, told by ${r.named.join(', ') || 'its shape'}`)
}
