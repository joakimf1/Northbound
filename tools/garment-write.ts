// Writes what tools/garments.ts and tools/hair.ts have made for the traveller:
// meshes in metres on his body at rest, weighted to his joints by number (the
// scene's extras have their names). There is no skeleton in the files;
// src/character/garments.ts hangs them on his own.
import { statSync } from 'node:fs'
import { Document, type Material } from '@gltf-transform/core'
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import type { Vector3 } from 'three'
import { joints, type Cloth } from './garment-fit.ts'
import { reader, type Skin } from './garment-mesh.ts'

/** Pictures of a mesh's own, as WebP. */
export interface Look { base: Uint8Array; normal?: Uint8Array; /** Read by the game, not shown. */ shade?: Uint8Array; rough?: number }
export interface Part3D {
  name: string
  cloth: Cloth
  only?: 'places'
  /** In his own skin, or in pictures of its own; else in those of the file. */
  own?: boolean
  look?: Look
  under?: Record<string, Vector3[]>
  normals?: Vector3[]
}

export async function write(file: string, meshes: Part3D[], textures: Skin['textures'] = {}) {
  const name = file.replace(/^.*\/|\.glb$/g, ''), doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(name)
  const picture = (kind: string, image: Uint8Array) => doc.createTexture(kind).setMimeType('image/webp').setImage(new Uint8Array(image))
  const material = doc.createMaterial(name).setRoughnessFactor(1).setMetallicFactor(textures.rough ? 1 : 0).setDoubleSided(true)
  if (textures.base || meshes.some((m) => m.look)) doc.createExtension(EXTTextureWebP).setRequired(true)
  if (textures.base) {
    const used = await usedTexels(meshes.filter((m) => !m.own).map((m) => m.cloth))
    const add = async (kind: string, image: Uint8Array | undefined, size: number, quality: number) => image && picture(kind, await trimmed(image, used, size, quality))
    material.setBaseColorTexture(await add('base', textures.base, 1536, 84) ?? null)
      .setNormalTexture(await add('normal', textures.normal, 1024, 84) ?? null)
      .setMetallicRoughnessTexture(await add('rough', textures.rough, 512, 80) ?? null)
  }
  const looks = (part: string, { base, normal, shade, rough = 1 }: Look): Material => doc.createMaterial(part).setRoughnessFactor(rough).setMetallicFactor(0).setDoubleSided(true)
    .setBaseColorTexture(picture(part + ' base', base)).setNormalTexture(normal ? picture(part + ' normal', normal) : null)
    .setEmissiveTexture(shade ? picture(part + ' shade', shade) : null)
  for (const { name: part, cloth, only, own: his = false, look, under: gives = {}, normals = cloth.normals() } of meshes) {
    const n = cloth.size, four = cloth.weights.map((w) => [...w.keys()].sort((a, b) => w[b]! - w[a]!).slice(0, 4))
    const array = (out: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Int16Array<ArrayBuffer>, type: 'VEC2' | 'VEC3' | 'VEC4', of: (i: number) => ArrayLike<number>, normalized = false) => {
      const wide = out.length / n
      for (let i = 0; i < n; i++) for (let k = 0; k < wide; k++) out[i * wide + k] = of(i)[k]!
      return doc.createAccessor().setType(type).setArray(out).setNormalized(normalized).setBuffer(buffer)
    }
    const primitive = doc.createPrimitive().setMaterial(look ? looks(part, look) : his ? null : material)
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
  scene.setExtras({ joints })
  await MeshoptEncoder.ready
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13, quantizeWeight: 8 }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await (await reader()).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(file, doc)
  console.log(`${name}: ${meshes.map((m) => `${m.name} ${m.cloth.index.length / 3}`).join(', ')} triangles, ${(statSync(file).size / 1024).toFixed(0)} KB`)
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
