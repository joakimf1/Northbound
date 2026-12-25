// Puts other clothes on the traveller. His model is one skin with a tunic,
// trousers and a fur mantle modelled on; what is taken off him is left out of
// that skin, and the garment files (tools/garments.ts) have what goes there
// instead, already cut to his body at rest. They follow his own skeleton.
import {
  BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, FrontSide, Matrix3, MeshStandardMaterial, SkinnedMesh, Uint16BufferAttribute, Vector3,
  type InterleavedBufferAttribute, type Mesh, type Object3D,
} from 'three'
import { Models } from '../assets/models.ts'
import { characterUrl } from './character-files.ts'
import { drape, girth, yokeCloth, type Cloak } from './cloaks.ts'
import { garment, trousers, tunics, type Garment, type Trousers, type Tunic } from './clothes.ts'

/** Kept apart in his skin; `bib` is what shows in the opening of his tunic, `collar` where the fur has stained it. */
const parts = ['head', 'bib', 'hand', 'top', 'collar', 'legs', 'cape', 'clasp'] as const
type SkinPart = (typeof parts)[number]
/** What a tunic is tucked in under. */
type Cover = 'fur' | 'yoke' | 'hood'

export interface Dress { tunic: Tunic; trousers: Trousers; cloak: Cloak }
interface Piece { file: string; mesh: string; cover?: Cover; cloth?: 'own' | 'yoke' }
export interface Plan { keeps: ReadonlySet<SkinPart>; pieces: readonly Piece[]; drape: boolean }

/** What of his own he keeps, and what comes on, for a look. */
export function plan({ tunic, trousers: legs, cloak }: Dress): Plan {
  const keeps = new Set<SkinPart>(['head', 'hand']), pieces: Piece[] = []
  const cover = cloak === 'None' ? undefined : cloak === 'Fur' ? 'fur' : cloak === 'Wool' ? 'hood' : 'yoke'
  const top = garment('tunic', tunic).file, low = garment('trousers', legs).file
  if (top) pieces.push({ file: top, mesh: 'top', cover }, { file: top, mesh: 'skin', cloth: 'own' })
  else {
    keeps.add('top').add('bib')
    if (cover === 'fur') keeps.add('collar')
    else pieces.push({ file: 'traveller', mesh: 'top', cloth: 'own' }, { file: 'traveller', mesh: 'skin', cloth: 'own' })
  }
  if (low) pieces.push({ file: low, mesh: 'legs' })
  else {
    keeps.add('legs')
    // Shorter tunics than his own show more of them.
    if (top) pieces.push({ file: 'traveller', mesh: 'thighs', cloth: 'own' })
  }
  if (cover === 'fur') keeps.add('cape')
  if (cover === 'fur' || cover === 'yoke') keeps.add('clasp')
  if (cover === 'yoke') pieces.push({ file: 'traveller', mesh: 'yoke', cloth: 'yoke' })
  if (cover === 'hood') pieces.push({ file: 'merchant', mesh: 'cape' })
  return { keeps, pieces, drape: cover === 'yoke' && cloak !== 'Leather' }
}

const others: readonly Garment[] = [...Object.values(tunics), ...Object.values(trousers)]
const files = new Set(['traveller', 'merchant', ...others.flatMap(({ file }) => file ?? [])])
const models = new Models(new Map(Array.from(files, (file) => [file, {
  url: characterUrl(`garment-${file}.glb`), metersPerUnit: 1, attribution: 'Cut from Northbound’s own figures (docs/ASSET_INTAKE.md)',
}])))
const loaded = new Map<string, Promise<Object3D>>()
function load(file: string) {
  let root = loaded.get(file)
  if (!root) {
    root = models.instantiate(file).then((made) => {
      made.root.updateMatrixWorld(true)
      return made.root
    })
    // Another try next time.
    root.catch(() => loaded.delete(file))
    loaded.set(file, root)
  }
  return root
}

// --- His own skin ----------------------------------------------------------

/** Metres; triangles lie further apart than this, and files round to less. */
const cell = 0.002, same = 0.0005
type Middle = readonly [number, number, number]
function* middles(geometry: BufferGeometry, at: BufferAttribute | InterleavedBufferAttribute, place: (p: Vector3) => Vector3 = (p) => p): Generator<Middle> {
  const index = geometry.index!, corners = Array.from({ length: at.count }, (_, i) => place(new Vector3().fromBufferAttribute(at, i)))
  for (let t = 0; t < index.count; t += 3) {
    const [a, b, c] = [corners[index.getX(t)]!, corners[index.getX(t + 1)]!, corners[index.getX(t + 2)]!]
    yield [(a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3]
  }
}

/**
 * Which part every triangle of his skin belongs to, by where it is at rest:
 * the order in his file can change, and so can his hands. What is not where
 * the map has something goes with the nearest at his wrists, or is his hand.
 */
export function partsOf(skin: BufferGeometry, rest: BufferAttribute | InterleavedBufferAttribute, map: Object3D): SkinPart[] {
  const cells = new Map<number, [Middle, SkinPart][]>()
  // He is well within a kilocell of the middle each way.
  const key = (x: number, y: number, z: number) => ((x + 1024) * 2048 + y + 1024) * 2048 + z + 1024
  const on = (v: number) => Math.floor(v / cell)
  const wrists: [Middle, SkinPart][] = [], wrist = 0.52
  for (const part of parts) {
    const mesh = map.getObjectByName('own-' + part) as Mesh | undefined
    if (!mesh) continue
    for (const m of middles(mesh.geometry, mesh.geometry.getAttribute('position'), (p) => p.applyMatrix4(mesh.matrixWorld))) {
      const k = key(on(m[0]), on(m[1]), on(m[2])), there = cells.get(k)
      if (there) there.push([m, part])
      else cells.set(k, [[m, part]])
      if (Math.abs(m[0]) > 0.36 && Math.abs(m[0]) < wrist) wrists.push([m, part])
    }
  }
  return Array.from(middles(skin, rest), (m) => {
    let best = same, found: SkinPart | undefined
    const [x, y, z] = m
    for (let i = on(x - same); i <= on(x + same); i++) for (let j = on(y - same); j <= on(y + same); j++)
      for (let k = on(z - same); k <= on(z + same); k++) for (const [o, part] of cells.get(key(i, j, k)) ?? []) {
        const far = Math.hypot(o[0] - x, o[1] - y, o[2] - z)
        if (far < best) { best = far; found = part }
      }
    if (found || Math.abs(x) > wrist) return found ?? 'hand'
    best = Infinity
    for (const [o, part] of wrists) {
      const far = Math.hypot(o[0] - x, o[1] - y, o[2] - z)
      if (far < best) { best = far; found = part }
    }
    return found ?? 'hand'
  })
}

// --- The garments ----------------------------------------------------------

interface Cut { at: Float32Array; normal: Float32Array }
const cuts = new WeakMap<BufferGeometry, Map<Cover | 'open', Cut>>()
/** Positions and normals in metres, tucked in under `cover`. */
function cutFor({ geometry, matrixWorld }: Mesh, cover: Cover | undefined): Cut {
  let made = cuts.get(geometry)
  if (!made) cuts.set(geometry, (made = new Map()))
  const moves = cover && geometry.getAttribute('_under_' + cover), id = moves ? cover : 'open', known = made.get(id)
  if (known) return known
  const at = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), turn = new Matrix3().getNormalMatrix(matrixWorld), v = new Vector3()
  const cut: Cut = { at: new Float32Array(at.count * 3), normal: new Float32Array(at.count * 3) }
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i).applyMatrix4(matrixWorld)
    // Tenths of a millimetre.
    if (moves) v.set(v.x + moves.getX(i) / 1e4, v.y + moves.getY(i) / 1e4, v.z + moves.getZ(i) / 1e4)
    v.toArray(cut.at, i * 3)
    v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(cut.normal, i * 3)
  }
  if (moves) relight(geometry.index!, cut, moves)
  made.set(id, cut)
  return cut
}

/** New normals where the cloth has moved, smooth over the seams of its picture. */
function relight(index: BufferAttribute, { at, normal }: Cut, moves: BufferAttribute | InterleavedBufferAttribute) {
  const sums = new Map<string, Vector3>(), [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  const ids = Array.from({ length: at.length / 3 }, (_, i) => [0, 1, 2].map((k) => Math.round(at[i * 3 + k]! * 5000)).join())
  for (let t = 0; t < index.count; t += 3) {
    const v = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
    a.fromArray(at, v[0]! * 3)
    b.fromArray(at, v[1]! * 3).sub(a)
    c.fromArray(at, v[2]! * 3).sub(a)
    b.cross(c)
    for (const i of v) {
      const sum = sums.get(ids[i]!)
      if (sum) sum.add(b)
      else sums.set(ids[i]!, b.clone())
    }
  }
  ids.forEach((id, i) => {
    const far = Math.hypot(moves.getX(i), moves.getY(i), moves.getZ(i)) / 1e4, sum = sums.get(id)
    if (far > 0.0005 && sum?.lengthSq()) a.fromArray(normal, i * 3).lerp(sum.normalize(), Math.min(1, far / 0.004)).normalize().toArray(normal, i * 3)
  })
}

export interface Wearing extends Dress { breadth: number }
/**
 * Dresses the traveller whose skin is `body`. `rest` is that skin at rest,
 * `soil` lets rain, mud and blood show on a cloth, and `changed` is told when
 * clothes that had to be fetched are on him.
 */
export function dresser(body: SkinnedMesh, rest: BufferAttribute | InterleavedBufferAttribute, soil: (material: MeshStandardMaterial) => void, changed?: () => void) {
  const whole = body.geometry.index
  const cloths = new Map<string, MeshStandardMaterial>()
  let on: (SkinnedMesh | undefined)[] = [], order: SkinPart[] | undefined, last = '', turn = 0

  function hang(mesh: Mesh, joints: readonly string[], { cover, cloth }: Piece, file: string, style: Cloak, breadth: number) {
    const { at, normal } = cutFor(mesh, cover), source = mesh.geometry, geometry = new BufferGeometry()
    const place = at.slice()
    if (breadth) for (let i = 0; i < place.length; i += 3) {
      const wider = girth(breadth, place[i]!, place[i + 1]!)
      place[i]! *= 1 + wider
      place[i + 2]! *= 1 + wider * 0.78
    }
    const bones = joints.map((name) => Math.max(0, body.skeleton.bones.findIndex((b) => b.name.replace(/^mixamorig[:_]?/, '') === name)))
    const from = source.getAttribute('skinIndex'), to = new Uint16Array(from.count * 4)
    for (let i = 0; i < to.length; i++) to[i] = bones[from.getComponent(i >> 2, i & 3)]!
    geometry.setIndex(source.index)
    geometry.setAttribute('position', new Float32BufferAttribute(place, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
    geometry.setAttribute('uv', source.getAttribute('uv'))
    geometry.setAttribute('skinWeight', source.getAttribute('skinWeight'))
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(to, 4))
    let material = body.material as MeshStandardMaterial
    if (cloth !== 'own') {
      const id = cloth ? cloth + style : file
      if (!cloths.has(id)) {
        const made = cloth ? yokeCloth(style) : (mesh.material as MeshStandardMaterial).clone()
        if (!cloth) soil(made)
        cloths.set(id, made)
      }
      material = cloths.get(id)!
    }
    const worn = new SkinnedMesh(geometry, material)
    worn.name = 'worn:' + mesh.name
    worn.bind(body.skeleton, body.bindMatrix)
    worn.castShadow = worn.receiveShadow = true
    // Skinned bounds follow the bind pose, not the animation.
    worn.frustumCulled = false
    worn.layers.mask = body.layers.mask
    body.add(worn)
    return worn
  }

  function strip() {
    for (const mesh of on) {
      mesh?.removeFromParent()
      mesh?.geometry.dispose()
      // The cloak that hangs has a cloth of its own; the others are kept.
      if (mesh?.name === 'traveller:cloak') (mesh.material as MeshStandardMaterial).dispose()
    }
    on = []
  }

  /** With parts of him away, one can see into what is left. */
  function open(on: boolean) {
    const skin = body.material as MeshStandardMaterial, side = on ? DoubleSide : FrontSide
    if (skin.side !== side) { skin.side = side; skin.needsUpdate = true }
  }

  /** Back in what his model has on. */
  function original() {
    strip()
    open(false)
    body.geometry.setIndex(whole)
  }

  return async function wear(look: Wearing) {
    const id = [look.tunic, look.trousers, look.cloak, look.breadth].join()
    if (id === last || !whole) return
    last = id
    const mine = ++turn, { keeps, pieces, drape: hangs } = plan(look)
    if (!pieces.length) return original()
    try {
      const names = [...new Set(['traveller', ...pieces.map((p) => p.file)])]
      const roots = new Map(await Promise.all(names.map(async (file) => [file, await load(file)] as const)))
      if (mine !== turn) return
      order ??= partsOf(new BufferGeometry().setIndex(whole), rest, roots.get('traveller')!)
      const left: number[] = []
      order.forEach((part, t) => { if (keeps.has(part)) left.push(whole.getX(t * 3), whole.getX(t * 3 + 1), whole.getX(t * 3 + 2)) })
      strip()
      body.geometry.setIndex(left)
      open(true)
      on = pieces.map((piece) => {
        const root = roots.get(piece.file)!, mesh = root.getObjectByName(piece.mesh) as Mesh
        return hang(mesh, root.userData.joints as string[], piece, piece.file, look.cloak, look.breadth)
      })
      if (hangs) on.push(drape(body, look.cloak, look.breadth))
    } catch (error) {
      if (mine !== turn) return
      // Without the files he goes in his own, and it is tried again next time.
      console.warn('Clothes not available', error)
      last = ''
      original()
    }
    changed?.()
  }
}
