// Clothes for the traveller, cut from the game's own figures:
//
//   node --experimental-strip-types tools/garments.ts [name ...]
//
// writes public/assets/characters/garment-<name>.glb. Each file holds one figure's
// clothes, moved to the traveller's body at rest: `top`, `legs` or `cape`,
// with how far a top gives way under each cloak. `traveller` is what his own
// model lacks where something is taken off him: shoulders for his tunic under
// the fur, neck and wrists, the trousers above the hem, and a cloth cape; its
// extras tell which vertex of his skin belongs to which part. There are no
// skeletons in the files: src/character/garments.ts hangs them on his own.
import { statSync } from 'node:fs'
import { Document } from '@gltf-transform/core'
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { Vector3 } from 'three'
import { colourOf, cut, neighbours, type Part } from './garment-cut.ts'
import { clip, Cloth, core, joints, longer, paint, piece, refit, refitLegs, slice, solid, under, type Body } from './garment-fit.ts'
import { reader, readSkin, type Skin } from './garment-mesh.ts'
import { swatch } from './garment-swatch.ts'
import { joined, over, own, ownParts, ownPieces } from './garment-own.ts'

const figures = 'public/assets/characters/', to = figures + 'garment-'

interface Recipe {
  figure: string
  keeps: readonly ('top' | 'legs' | 'cape')[]
  /** Heights on the figure, and the middle of its trunk front to back. */
  belt: number
  shoulder: number
  middle: number
  hem: number
  /** Where that hem comes on him. */
  hangs: number
  /** Where the trousers show in full, on the figure. */
  legs?: number
  wide?: number
  /** Skin and hair that have come along, by place and colour: they go, or take plain cloth of a colour. */
  gone?: (at: Vector3, colour: readonly number[]) => boolean
  stray?: { tone: readonly number[]; takes: (at: Vector3, colour: readonly number[]) => boolean }
  /** Where the figure's hair and beard have left holes: what of its head, or how high a slit, takes plain cloth of this colour. */
  mend?: { tone: readonly number[]; nape?: (at: Vector3) => number; slit?: readonly [number, number] }
}
const recipes: Record<string, Recipe> = {
  'work-tunic': { figure: 'npc-peasant', keeps: ['top', 'legs'], belt: 1.005, shoulder: 1.452, middle: -0.028, hem: 0.71, hangs: 0.7, legs: 0.685,
    mend: { tone: [106, 73, 50], nape: ({ x, y, z }) => Math.min(0.03 - z, 1.54 - x * x * 2 - y) } },
  jerkin: { figure: 'npc-settler-woodsman', keeps: ['top', 'legs'], belt: 1.11, shoulder: 1.5, middle: 0.002, hem: 0.74, hangs: 0.7, legs: 0.62 },
  mail: { figure: 'npc-guard', keeps: ['top'], belt: 1.095, shoulder: 1.517, middle: 0.006, hem: 0.58, hangs: 0.585 },
  hunter: { figure: 'npc-hunter', keeps: ['top', 'legs'], belt: 1.135, shoulder: 1.565, middle: 0.022, hem: 0.74, hangs: 0.7, legs: 0.71 },
  coat: { figure: 'npc-outlaw', keeps: ['top'], belt: 1.07, shoulder: 1.51, middle: -0.01, hem: 0.47, hangs: 0.49, gone: ({ y }, [r]) => y > 1.54 && r! < 62 },
  feast: { figure: 'npc-chieftain', keeps: ['top', 'legs'], belt: 1.18, shoulder: 1.6, middle: 0, hem: 0.7, hangs: 0.63, legs: 0.67,
    mend: { tone: [116, 22, 22], slit: [1.19, 1.43] } },
  merchant: { figure: 'npc-merchant', keeps: ['cape', 'legs'], gone: ({ y }, [r, g]) => y > 1.585 && r! - g! > 28,
    stray: { tone: [78, 66, 52], takes: ({ y }, [r, g, b]) => y > 1.41 && (r! - g! > 28 || (g! > r! * 0.9 && b! < r! * 0.8)) }, belt: 1.075, shoulder: 1.55, middle: 0.005, hem: 0.64, hangs: 0.64, legs: 0.61 },
}

/** Where the hand comes out of the sleeve. */
function cuffs(skin: Skin, of: readonly Part[]) {
  const near = neighbours(skin.index, skin.weld), out = { Left: new Vector3(), Right: new Vector3() }, count = { Left: 0, Right: 0 }
  of.forEach((part, t) => {
    if (part !== 'hand' || !near[t]!.some((o) => of[o] === 'top')) return
    const side = skin.at[skin.index[t * 3]! * 3]! > 0 ? 'Left' : 'Right'
    for (let k = 0; k < 3; k++) out[side].add(new Vector3().fromArray(skin.at, skin.index[t * 3 + k]! * 3))
    count[side] += 3
  })
  for (const side of ['Left', 'Right'] as const) out[side].divideScalar(count[side])
  return out
}
function bodyOf(skin: Skin, of: readonly Part[], heights: Pick<Body, 'hem' | 'belt' | 'shoulder' | 'middle'>, like?: Body, wide = 1): Body {
  const wrists = cuffs(skin, of), at = (name: string) => skin.rest.get(name)!.clone()
  const arm = (side: 'Left' | 'Right') => {
    const shoulder = at(side + 'Arm')
    if (like) {
      const own = like.arms[side].shoulder, share = (own.y - like.belt) / (like.shoulder - like.belt)
      shoulder.set(own.x / wide, heights.belt + share * (heights.shoulder - heights.belt), (own.z - like.middle) / wide + heights.middle)
    }
    return { shoulder, elbow: at(side + 'ForeArm'), wrist: wrists[side] }
  }
  const leg = (side: 'Left' | 'Right') => ({ knee: at(side + 'Leg'), foot: at(side + 'Foot') })
  return { ...heights, arms: { Left: arm('Left'), Right: arm('Right') }, legs: { Left: leg('Left'), Right: leg('Right') } }
}

// --- Writing ----------------------------------------------------------------

interface Part3D { name: string; cloth: Cloth; only?: 'places'; own?: boolean; under?: Record<string, Vector3[]>; normals?: Vector3[] }

async function write(name: string, meshes: Part3D[], textures: Skin['textures'] = {}, extras: Record<string, unknown> = {}) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(name)
  const material = doc.createMaterial(name).setRoughnessFactor(1).setMetallicFactor(textures.rough ? 1 : 0).setDoubleSided(true)
  if (textures.base) {
    doc.createExtension(EXTTextureWebP).setRequired(true)
    const used = await usedTexels(meshes.filter((m) => !m.own).map((m) => m.cloth))
    const add = async (kind: string, image: Uint8Array | undefined, size: number, quality: number) => image &&
      doc.createTexture(kind).setMimeType('image/webp').setImage(new Uint8Array(await trimmed(image, used, size, quality)))
    material.setBaseColorTexture(await add('base', textures.base, 1536, 84) ?? null)
      .setNormalTexture(await add('normal', textures.normal, 1024, 84) ?? null)
      .setMetallicRoughnessTexture(await add('rough', textures.rough, 512, 80) ?? null)
  }
  for (const { name: part, cloth, only, own: his = false, under: gives = {}, normals = cloth.normals() } of meshes) {
    const n = cloth.size, four = cloth.weights.map((w) => [...w.keys()].sort((a, b) => w[b]! - w[a]!).slice(0, 4))
    const array = (out: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Int16Array<ArrayBuffer>, type: 'VEC2' | 'VEC3' | 'VEC4', of: (i: number) => ArrayLike<number>, normalized = false) => {
      const wide = out.length / n
      for (let i = 0; i < n; i++) for (let k = 0; k < wide; k++) out[i * wide + k] = of(i)[k]!
      return doc.createAccessor().setType(type).setArray(out).setNormalized(normalized).setBuffer(buffer)
    }
    const primitive = doc.createPrimitive().setMaterial(his ? null : material)
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(n < 65535 ? Uint16Array.from(cloth.index) : Uint32Array.from(cloth.index)).setBuffer(buffer))
      .setAttribute('POSITION', array(new Float32Array(n * 3), 'VEC3', (i) => cloth.at[i]!.toArray()))
      .setAttribute('NORMAL', array(new Float32Array(n * 3), 'VEC3', (i) => normals[i]!.toArray()))
      .setAttribute('JOINTS_0', array(new Uint8Array(n * 4), 'VEC4', (i) => four[i]!))
      .setAttribute('WEIGHTS_0', array(new Float32Array(n * 4), 'VEC4', (i) => {
        const w = four[i]!.map((k) => cloth.weights[i]![k]!), all = w.reduce((a, b) => a + b, 0)
        return w.map((v) => v / all)
      }))
    if (only) for (const kind of ['NORMAL', 'JOINTS_0', 'WEIGHTS_0']) primitive.setAttribute(kind, null)
    else primitive.setAttribute('TEXCOORD_0', array(new Float32Array(n * 2), 'VEC2', (i) => cloth.uv[i]!))
    // Tenths of a millimetre.
    for (const [cover, moves] of Object.entries(gives)) primitive.setAttribute('_UNDER_' + cover.toUpperCase(),
      array(new Int16Array(n * 4), 'VEC4', (i) => [...moves[i]!.toArray().map((v) => Math.round(v * 1e4)), 0]))
    scene.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(primitive)))
  }
  scene.setExtras({ joints, ...extras })
  await MeshoptEncoder.ready
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13, quantizeWeight: 8 }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await (await reader()).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(to + name + '.glb', doc)
  console.log(`${name}: ${meshes.map((m) => `${m.name} ${m.cloth.index.length / 3}`).join(', ')} triangles, ${(statSync(to + name + '.glb').size / 1024).toFixed(0)} KB`)
}

/** What of a picture the pieces use, with a margin, 512 across. */
async function usedTexels(cloths: Cloth[]) {
  const n = 512, on = Buffer.alloc(n * n)
  for (const { uv, index } of cloths) for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => uv[index[t + k]!]!.map((v) => v * n)) as [number[], number[], number[]]
    const area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!), steps = Math.max(2, Math.ceil(Math.sqrt(Math.abs(area)) * 1.6))
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
      const [p, q] = [i / steps, j / steps], at = (k: 0 | 1) => Math.min(n - 1, Math.max(0, Math.floor(a[k]! + (b[k]! - a[k]!) * p + (c[k]! - a[k]!) * q)))
      on[at(1) * n + at(0)] = 255
    }
  }
  return sharp(on, { raw: { width: n, height: n, channels: 1 } }).blur(1.6).threshold(12).png().toBuffer()
}
async function trimmed(image: Uint8Array, used: Buffer, largest: number, quality: number) {
  const { width } = await sharp(image).metadata(), size = Math.min(width!, largest)
  const mask = await sharp(used).resize(size, size, { kernel: 'nearest' }).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true })
  const { data } = await sharp(image).removeAlpha().resize(size, size).raw().toBuffer({ resolveWithObject: true })
  const wide = mask.info.channels, mean = [0, 0, 0]
  let n = 0
  for (let i = 0; i < size * size; i++) if (mask.data[i * wide]) { n++; for (let k = 0; k < 3; k++) mean[k]! += data[i * 3 + k]! }
  for (let i = 0; i < size * size; i++) if (!mask.data[i * wide]) for (let k = 0; k < 3; k++) data[i * 3 + k] = mean[k]! / n
  return sharp(data, { raw: { width: size, height: size, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer()
}

// --- The pieces -------------------------------------------------------------

const heights = { hem: 0.585, belt: 1.075, shoulder: 1.505, middle: 0.008 }
const body = bodyOf(own, ownParts, heights)

/** Plain cloth where the figure's own hair or beard was. */
async function mended(skin: Skin, { tone, nape, slit }: NonNullable<Recipe['mend']>, top: Cloth, head: Cloth) {
  const like = await swatch(skin, tone, 0.05), out = new Cloth()
  if (nape) {
    out.append(clip(head, nape))
  }
  if (slit) {
    top.index = top.index.filter((_, n) => {
      const [x, y, z] = [0, 1, 2].map((axis) => [0, 1, 2].reduce((sum, k) => sum + top.at[top.index[n - (n % 3) + k]!]!.getComponent(axis) / 3, 0)) as [number, number, number]
      return !(z > 0 && Math.abs(x + 0.008) < 0.021 && y > slit[0] && y < slit[1])
    })
    // A little behind the cloth on either side of it.
    const front = solid(top), side = 0.036, rows = 24, cols = 6
    const ends = [0.1, 0.1] as [number, number]
    const depth = (k: 0 | 1, y: number) => {
      const hit = front.hits(new Vector3(k ? side : -side, y, 0.3), new Vector3(0, 0, -1), 0.26)[0]
      // Above the neckline there is none; then as it was below.
      return hit === undefined ? ends[k] : (ends[k] = 0.3 - hit)
    }
    for (let j = 0; j <= rows; j++) {
      const y = slit[0] + ((slit[1] - slit[0]) * j) / rows, [a, b] = [depth(0, y), depth(1, y)]
      for (let i = 0; i <= cols; i++) {
        const x = side * ((2 * i) / cols - 1), at = new Vector3(x, y, a + ((b - a) * i) / cols - 0.006)
        out.add(at, [0, 0], top.weights[top.index[front.nearest(at, 0.2)!.triangle]!]!.slice())
        if (i && j) { const v = out.size - 1; out.index.push(v - cols - 2, v - cols - 1, v, v - cols - 2, v, v - 1) }
      }
    }
  }
  return paint(slice(slice(out, (p) => p.x, like.step), (p) => p.y, like.step), (p) => like(p.x, p.y))
}
async function garment(name: string, only?: 'top') {
  const { figure, keeps, legs, hangs, wide = 1, mend, gone, stray, ...levels } = recipes[name]!
  const skin = await readSkin(figures + figure + '.glb'), of = cut(skin, figure)
  const from = bodyOf(skin, of, levels, body, wide), meshes: Part3D[] = []
  for (const part of keeps) {
    if (only && part !== only) continue
    const about = (t: number) => {
      const at = new Vector3()
      for (let k = 0; k < 3; k++) at.add(new Vector3().fromArray(skin.at, skin.index[t * 3 + k]! * 3).divideScalar(3))
      return [at, colourOf(skin, t)] as const
    }
    const mine = (t: number) => of[t] === part && !(part !== 'legs' && gone?.(...about(t)))
    const odd = (t: number) => part !== 'legs' && !!stray?.takes(...about(t))
    let cloth = piece(skin, (t) => mine(t) && !odd(t))
    if (stray && part !== 'legs') {
      const like = await swatch(skin, stray.tone, 0.05)
      cloth.append(paint(piece(skin, (t) => mine(t) && odd(t)), (p) => like(like.step / 2 + (p.x % 0.02), like.step / 2 + (p.y % 0.02))))
    }
    if (part === 'legs') cloth = refitLegs(longer(cloth, legs!, 0.17).all, from, body, wide)
    else {
      const onHim = (c: Cloth) => refit(c, from, { ...body, hem: hangs }, wide)
      cloth = onHim(cloth)
      if (part === 'top' && mend) cloth.append(await mended(skin, mend, cloth, onHim(piece(skin, (t) => of[t] === 'head'))))
    }
    meshes.push({ name: part, cloth })
  }
  return { meshes, skin }
}

const inside = core(body), tunic = (await garment('work-tunic')).meshes[0]!.cloth, his = ownPieces(tunic, body)
const hood = over((await garment('merchant')).meshes.find((m) => m.name === 'cape')!.cloth, his.tunic, body, 0.007)
/** The top of the long cloaks, where they come out from under that mantle (src/character/cloaks.ts). */
function fall() {
  const cloth = new Cloth(), cols = 16, rows = 12
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = 0.2 * ((2 * i) / cols - 1), y = 1.335 - (0.2 * j) / rows, hem = 1.29 + 0.72 * Math.max(0, Math.abs(x) - 0.14)
    cloth.add(new Vector3(x, y, -0.11 - 0.07 * Math.min(1, Math.max(0, (hem - y) / 0.055))), [0, 0], tunic.weights[0]!.slice())
    if (i && j) { const v = cloth.size - 1; cloth.index.push(v - cols - 2, v - cols - 1, v, v - cols - 2, v, v - 1) }
  }
  return cloth
}
/** What can lie over a top, by the name the game has for it. */
const covers = { fur: his.fur, yoke: his.mantle.copy().append(fall()), hood }

function moved(cloth: Cloth, by: readonly Vector3[]) {
  cloth.at = cloth.at.map((p, i) => p.clone().add(by[i]!))
  return cloth
}
/** Trousers, in under every tunic there is. */
const skirts = [tunic, his.tunic, ...await Promise.all(Object.keys(recipes).filter((name) => name !== 'work-tunic' && recipes[name]!.keeps.includes('top'))
  .map(async (name) => (await garment(name, 'top')).meshes[0]!.cloth))]
function tucked(legs: Cloth) {
  const middle = (p: Vector3) => new Vector3(Math.sign(p.x) * (0.06 + 0.06 * Math.min(1, Math.max(0, (0.85 - p.y) / 0.35))), p.y, 0.012)
  for (const skirt of skirts) moved(legs, under(legs, skirt, middle, 0.008, 0.6))
  return legs
}

/** His own model again by its parts, so that the game can tell them apart. */
const map = ['head', 'bib', 'hand', 'top', 'collar', 'legs', 'cape', 'clasp'].map((name): Part3D =>
  ({ name: 'own-' + name, cloth: piece(own, (t) => his.parts[t] === name).welded(), only: 'places' }))

const wanted = process.argv.slice(2), all = [...Object.keys(recipes), 'traveller']
for (const name of wanted.length ? wanted : all) {
  if (name === 'traveller') {
    await write(name, [
      { name: 'top', cloth: his.top, normals: joined(his.top) }, { name: 'skin', cloth: his.skin.inOwn, normals: joined(his.skin.inOwn) },
      { name: 'thighs', cloth: tucked(his.thighs) }, { name: 'yoke', cloth: his.mantle }, ...map,
    ])
    continue
  }
  const { meshes, skin } = await garment(name)
  for (const mesh of meshes) {
    if (mesh.name === 'top') mesh.under = Object.fromEntries(Object.entries(covers).map(([cover, cloth]) => [cover, under(mesh.cloth, cloth, inside, 0.006)]))
    if (mesh.name === 'cape') mesh.cloth = hood
    if (mesh.name === 'legs') mesh.cloth = tucked(mesh.cloth)
  }
  const top = meshes.find((m) => m.name === 'top')
  // His own neck and wrists, as this leaves them.
  if (top) meshes.push({ name: 'skin', cloth: moved(his.skin.inOthers.copy(), under(his.skin.inOthers, top.cloth, inside, 0.004)), own: true })
  await write(name, meshes, skin.textures)
}
