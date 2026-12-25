// Reading a figure for tools/garments.ts: its skin as it stands at rest, in
// metres and facing +z, with weights by bone name and the colour under every
// vertex. Also what cutting and fitting cloth needs: welded corners, edges,
// and rays.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import { Matrix3, Matrix4, Vector3 } from 'three'

export type Triple = [number, number, number]

export async function reader() {
  await MeshoptDecoder.ready
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
}

export interface Picture { data: Uint8Array; width: number; height: number; channels: number }
export interface Skin {
  file: string
  count: number
  at: Float32Array
  normal: Float32Array
  uv: Float32Array
  /** Four bones and their shares for every vertex. */
  joints: Uint8Array
  weights: Float32Array
  /** Bone names without `mixamorig`, and where each stands. */
  bones: string[]
  rest: Map<string, Vector3>
  index: Uint32Array
  /** Vertices in one place share a number, whatever their seam. */
  weld: Uint32Array
  textures: { base?: Uint8Array; normal?: Uint8Array; rough?: Uint8Array }
  picture: Picture
}

const plain = (name: string) => name.replace(/^mixamorig[:_]?/, '')

export async function readSkin(file: string): Promise<Skin> {
  const doc = await (await reader()).read(file), root = doc.getRoot()
  const node = root.listNodes().find((n) => n.getMesh() && n.getSkin())
  if (!node) throw new Error('No skin in ' + file)
  const skin = node.getSkin()!, joints = skin.listJoints(), inverse = skin.getInverseBindMatrices()!
  const bones = joints.map((j) => plain(j.getName()))
  const rest = new Map(joints.map((j) => [plain(j.getName()), new Vector3(...j.getWorldTranslation())]))
  const pose = joints.map((j, i) => new Matrix4().fromArray(j.getWorldMatrix()).multiply(new Matrix4().fromArray(inverse.getElement(i, []))))
  const [part, ...more] = node.getMesh()!.listPrimitives()
  if (!part || more.length) throw new Error('One skin expected in ' + file)
  const read = (name: string) => part.getAttribute(name)!
  const count = read('POSITION').getCount()
  const out: Skin = {
    file, count, bones, rest,
    at: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2),
    joints: new Uint8Array(count * 4), weights: new Float32Array(count * 4),
    index: Uint32Array.from(part.getIndices()!.getArray()!), weld: new Uint32Array(count),
    textures: {}, picture: undefined as unknown as Picture,
  }
  const p = new Vector3(), n = new Vector3(), m = new Matrix4(), turn = new Matrix3()
  const seen = new Map<string, number>()
  for (let i = 0; i < count; i++) {
    const j = read('JOINTS_0').getElement(i, []), w = read('WEIGHTS_0').getElement(i, []), all = w.reduce((a, b) => a + b, 0)
    m.elements.fill(0)
    for (let k = 0; k < 4; k++) {
      out.joints[i * 4 + k] = j[k]!
      out.weights[i * 4 + k] = w[k]! / all
      for (let e = 0; e < 16; e++) m.elements[e]! += pose[j[k]!]!.elements[e]! * w[k]! / all
    }
    p.fromArray(read('POSITION').getElement(i, [])).applyMatrix4(m).toArray(out.at, i * 3)
    n.fromArray(read('NORMAL').getElement(i, [])).applyMatrix3(turn.getNormalMatrix(m)).normalize().toArray(out.normal, i * 3)
    out.uv.set(read('TEXCOORD_0').getElement(i, []), i * 2)
    const key = [p.x, p.y, p.z].map((v) => v.toFixed(5)).join()
    if (!seen.has(key)) seen.set(key, i)
    out.weld[i] = seen.get(key)!
  }
  const material = part.getMaterial()!
  const transform = material.getExtension('KHR_materials_unlit')
  if (transform) throw new Error('Unexpected material')
  const { offset, scale } = uvPlace(material.getBaseColorTextureInfo())
  for (let i = 0; i < count; i++) {
    out.uv[i * 2] = out.uv[i * 2]! * scale[0] + offset[0]
    out.uv[i * 2 + 1] = out.uv[i * 2 + 1]! * scale[1] + offset[1]
  }
  out.textures = {
    base: material.getBaseColorTexture()?.getImage() ?? undefined,
    normal: material.getNormalTexture()?.getImage() ?? undefined,
    rough: material.getMetallicRoughnessTexture()?.getImage() ?? undefined,
  }
  const { data, info } = await sharp(out.textures.base!).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  out.picture = { data, width: info.width, height: info.height, channels: info.channels }
  return out
}

/** One mesh of a file tools/garments.ts has written: its places, in metres, what each follows of which joint, and its triangles. */
export async function readPlaces(file: string, name: string) {
  const root = (await (await reader()).read(file)).getRoot(), node = root.listNodes().find((n) => n.getName() === name)
  const part = node?.getMesh()?.listPrimitives()[0], names = root.listScenes()[0]!.getExtras().joints as string[]
  if (!node || !part) throw new Error(`No ${name} in ${file}`)
  const stands = new Matrix4().fromArray(node.getWorldMatrix()), at = part.getAttribute('POSITION')!, joint = part.getAttribute('JOINTS_0')!, weight = part.getAttribute('WEIGHTS_0')!
  const each = <T>(make: (i: number) => T) => Array.from({ length: at.getCount() }, (_, i) => make(i))
  return {
    at: each((i) => new Vector3().fromArray(at.getElement(i, [])).applyMatrix4(stands)),
    follows: each((i) => { const shares = weight.getElement(i, []); return joint.getElement(i, []).map((j, k) => [names[j]!, shares[k]!] as const) }),
    index: [...part.getIndices()!.getArray()!],
  }
}

/** gltfpack writes quantized texture coordinates with a transform of their own. */
function uvPlace(info: unknown): { offset: [number, number]; scale: [number, number] } {
  const transform = (info as { getExtension(name: string): { getOffset(): [number, number]; getScale(): [number, number] } | null } | null)
    ?.getExtension('KHR_texture_transform')
  return transform ? { offset: transform.getOffset(), scale: transform.getScale() } : { offset: [0, 0], scale: [1, 1] }
}

/** The colour at (u, v), 0 to 255 in sRGB, averaged over a few texels. */
export function colourAt({ data, width, height, channels }: Picture, u: number, v: number, soft = 1): Triple {
  const sum: Triple = [0, 0, 0]
  let n = 0
  for (let dy = -soft; dy <= soft; dy++) for (let dx = -soft; dx <= soft; dx++) {
    const x = Math.min(width - 1, Math.max(0, Math.floor(u * width) + dx)), y = Math.min(height - 1, Math.max(0, Math.floor(v * height) + dy))
    for (let k = 0; k < 3; k++) sum[k]! += data[(y * width + x) * channels + k]!
    n++
  }
  return [sum[0] / n, sum[1] / n, sum[2] / n]
}
