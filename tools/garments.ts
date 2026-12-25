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
import { Vector3 } from 'three'
import { colourOf, cut, neighbours, type Part } from './garment-cut.ts'
import { clip, Cloth, core, finer, longer, paint, piece, refit, refitLegs, slice, solid, under, type Body, type Fit } from './garment-fit.ts'
import { readSkin, type Skin } from './garment-mesh.ts'
import { swatch } from './garment-swatch.ts'
import { write as writeFile, type Part3D } from './garment-write.ts'
import { cutHead } from './head-cut.ts'
import { held, joined, lighted, over, own, ownParts, ownPieces, shorten } from './garment-own.ts'

const figures = 'public/assets/characters/'
const write = (name: string, meshes: Part3D[], textures?: Skin['textures']) => writeFile(figures + 'garment-' + name + '.glb', meshes, textures)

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
  /** Taken in where the figure is stouter than he is, or its clothes thicker. */
  fit?: Partial<Fit>
  /** Skin and hair that have come along, by place and colour: they go, or take plain cloth of a colour. */
  gone?: (at: Vector3, colour: readonly number[]) => boolean
  stray?: { tone: readonly number[]; takes: (at: Vector3, colour: readonly number[]) => boolean }
  /** Where the figure's hair and beard have left holes: what of its head, or how high a slit, takes plain cloth of this colour. */
  mend?: { tone: readonly number[]; nape?: (at: Vector3) => number; slit?: readonly [number, number] }
  /** It lies flat round the neck, and goes in under the edge of a cloak there. */
  flat?: boolean
  /** Its collar is of two layers, and the inner one has to go in with the outer. */
  lined?: boolean
  /** What lies outside a cloak, by its place and how far it stands out over that. */
  hood?: (at: Vector3, over: number) => boolean
}
const recipes: Record<string, Recipe> = {
  'work-tunic': { figure: 'npc-peasant', keeps: ['top', 'legs'], belt: 1.005, shoulder: 1.452, middle: -0.028, hem: 0.71, hangs: 0.7, legs: 0.685, fit: { deep: 0.94 },
    mend: { tone: [106, 73, 50], nape: ({ x, y, z }) => Math.min(-0.005 - z, 1.54 - x * x * 2 - y) } },
  jerkin: { figure: 'npc-settler-woodsman', keeps: ['top', 'legs'], gone: ({ x, y, z }, [r]) => (y > 1.48 && (r! > 84 || (y > 1.5535 && z > -0.08))) || (y > 1.4775 && z > 0.055 && Math.abs(x) < 0.024) || (y > 1.543 && Math.hypot(Math.abs(x) - 0.058, z + 0.055) < 0.01), belt: 1.11, shoulder: 1.5, middle: 0.002, hem: 0.74, hangs: 0.7, legs: 0.62 },
  mail: { figure: 'npc-guard', keeps: ['top'], gone: ({ x, y, z }, [r]) => y > 1.44 && y < 1.5 && Math.abs(x) < 0.025 && z > 0.04 && z < 0.08 && r! < 90, belt: 1.095, shoulder: 1.517, middle: 0.006, hem: 0.58, hangs: 0.585, lined: true },
  hunter: { figure: 'npc-hunter', keeps: ['top', 'legs'], belt: 1.135, shoulder: 1.565, middle: 0.022, hem: 0.74, hangs: 0.7, legs: 0.71, hood: ({ x, y }, over) => over > 0.045 && y > 1.3 + Math.abs(x) * 0.9, fit: { deep: 0.95 } },
  coat: { figure: 'npc-outlaw', keeps: ['top'], belt: 1.07, shoulder: 1.51, middle: -0.01, hem: 0.47, hangs: 0.49, fit: { wide: 0.96, deep: 0.82, sleeve: 0.8 }, gone: ({ x, y, z }, [r]) => y > 1.54 && r! < 62 && Math.hypot(x, z + 0.03) < 0.095 },
  feast: { figure: 'npc-chieftain', keeps: ['top', 'legs'], gone: ({ x, y, z }, [r, , b]) => y > 1.42 && (x < 0.075 || y > 1.6) && r! > 110 && b! > (z > 0 && Math.abs(x) < 0.045 ? 70 : 84) && !(z < -0.05 && r! - b! > 55), belt: 1.18, shoulder: 1.6, middle: 0, hem: 0.7, hangs: 0.63, legs: 0.67, flat: true, fit: { deep: 0.92, sleeve: 0.92 },
    mend: { tone: [116, 22, 22], slit: [1.19, 1.43] } },
  merchant: { figure: 'npc-merchant', keeps: ['cape', 'legs'], gone: ({ y }, [r, g]) => y > 1.585 && r! - g! > 28,
    stray: { tone: [78, 66, 52], takes: ({ y }, [r, g, b]) => y > 1.41 && (r! - g! > 28 || (g! > r! * 0.9 && b! < r! * 0.8)) }, belt: 1.075, shoulder: 1.55, middle: 0.005, hem: 0.64, hangs: 0.64, legs: 0.61 },
}

const snug: Fit = { wide: 1, deep: 1, sleeve: 1 }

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
function bodyOf(skin: Skin, of: readonly Part[], heights: Pick<Body, 'hem' | 'belt' | 'shoulder' | 'middle'>, like?: Body, { wide, deep }: Fit = snug): Body {
  const wrists = cuffs(skin, of), at = (name: string) => skin.rest.get(name)!.clone()
  const arm = (side: 'Left' | 'Right') => {
    const shoulder = at(side + 'Arm')
    if (like) {
      const own = like.arms[side].shoulder, share = (own.y - like.belt) / (like.shoulder - like.belt)
      shoulder.set(own.x / wide, heights.belt + share * (heights.shoulder - heights.belt), (own.z - like.middle) / deep + heights.middle)
    }
    return { shoulder, elbow: at(side + 'ForeArm'), wrist: wrists[side] }
  }
  const leg = (side: 'Left' | 'Right') => ({ knee: at(side + 'Leg'), foot: at(side + 'Foot') })
  return { ...heights, arms: { Left: arm('Left'), Right: arm('Right') }, legs: { Left: leg('Left'), Right: leg('Right') } }
}

// --- The pieces -------------------------------------------------------------

const heights = { hem: 0.585, belt: 1.075, shoulder: 1.505, middle: 0.008 }
const body = bodyOf(own, ownParts, heights)
// Now that it is known where his sleeves end: teeth along the edge of his hands would come out through others.
shorten(0.01)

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
  const { figure, keeps, legs, hangs, fit: taken, mend, flat, gone, stray, ...levels } = recipes[name]!, fit = { ...snug, ...taken }
  const skin = await readSkin(figures + figure + '.glb'), of = cut(skin, figure)
  const from = bodyOf(skin, of, levels, body, fit), meshes: Part3D[] = []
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
    if (part === 'legs') cloth = refitLegs(longer(cloth, legs!, 0.17).all, from, body)
    else {
      const onHim = (c: Cloth) => refit(c, from, { ...body, hem: hangs }, fit)
      cloth = onHim(cloth)
      if (part === 'top' && mend) cloth.append(await mended(skin, mend, cloth, onHim(piece(skin, (t) => of[t] === 'head'))))
      if (part === 'top' && flat) cloth = finer(cloth, 0.018, ({ x, y, z }) => y > 1.47 && y < 1.57 && Math.hypot(x, z) < 0.15)
    }
    meshes.push({ name: part, cloth })
  }
  return { meshes, skin }
}

const inside = core(body), tunic = (await garment('work-tunic')).meshes[0]!.cloth, his = ownPieces(tunic, body)
const hood = over((await garment('merchant')).meshes.find((m) => m.name === 'cape')!.cloth, his.tunic, body, 0.007)
/** The top of what hangs from that mantle: straight down behind his back, and out to the sides over his arms. */
function fall() {
  const cloth = new Cloth(), rows = 14, line = his.fall.at.filter((_, i) => his.fall.uv[i]![1] === 0), cols = line.length - 1, side = Math.abs(line[0]!.x)
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const { x, y, z } = line[i]!, down = (0.28 * j) / rows, out = (x / side) ** 4
    cloth.add(new Vector3(x + Math.sign(x) * out * 0.06 * Math.min(1, down / 0.14), y - down, z - out * 0.36 * down), [0, 0], tunic.weights[0]!.slice())
    if (i && j) { const v = cloth.size - 1; cloth.index.push(v - cols - 2, v - cols - 1, v, v - cols - 2, v, v - 1) }
  }
  return cloth
}
/** What can lie over a top, by the name the game has for it. */
const covers = { fur: his.fur, yoke: his.mantle.copy().append(fall()), hood }
/** That cover going on up at the neck, so that what comes up out of it there does not go out over its edge. */
function higher(cover: Cloth) {
  const all = cover.copy()
  for (const by of [0.008, 0.016]) { const up = cover.copy(); up.at = up.at.map((p) => p.clone().setY(p.y + by)); all.append(up) }
  return all
}

function moved(cloth: Cloth, by: readonly Vector3[]) {
  cloth.at = cloth.at.map((p, i) => p.clone().add(by[i]!))
  return cloth
}
/** Takes what lies within the cloth itself along where that moves `by`, or it would come out through it. */
function lined(cloth: Cloth, by: readonly Vector3[]) {
  const before = solid(cloth), after = solid(moved(cloth.copy(), by)), way = new Vector3()
  /** How far over a place the cloth goes on outside it. */
  const over = (shape: typeof before, p: Vector3) => {
    const from = inside(p), far = way.subVectors(p, from).length()
    return (shape.hits(from, way.divideScalar(far), far + 0.06).filter((hit) => Math.abs(hit - far) > 0.0003).at(-1) ?? far) - far
  }
  return by.map((to, i) => {
    const p = cloth.at[i]!, deep = p.y < 1.2 ? 0 : over(before, p)
    if (deep <= 0) return to
    const at = p.clone().add(to), less = Math.min(deep, 0.003) - over(after, at)
    return less > 0 ? to.clone().addScaledVector(way, -less) : to
  })
}
/** How a top gives way under each of the covers; its own hood lies outside a cloak. */
function tuckedIn(top: Cloth, { flat, hood: outside, lined: double }: Recipe) {
  const by = {
    fur: under(top, covers.fur, inside, 0.006),
    yoke: under(top, flat ? higher(covers.yoke) : covers.yoke, inside, 0.01, 0.9, 6, outside),
    hood: under(top, covers.hood, inside, 0.006),
  }
  return double ? Object.fromEntries(Object.entries(by).map(([cover, way]) => [cover, lined(top, way)])) : by
}
/** Trousers, in under every tunic there is. */
const skirts = [tunic, his.tunic, ...await Promise.all(Object.keys(recipes).filter((name) => name !== 'work-tunic' && recipes[name]!.keeps.includes('top'))
  .map(async (name) => (await garment(name, 'top')).meshes[0]!.cloth))]
function tucked(legs: Cloth) {
  const middle = (p: Vector3) => new Vector3(Math.sign(p.x) * (0.06 + 0.06 * Math.min(1, Math.max(0, (0.85 - p.y) / 0.35))), p.y, 0.012)
  for (const skirt of skirts) moved(legs, under(legs, skirt, middle, 0.008, 0.6))
  return legs
}

/** His own model again by its parts, so that the game can tell them apart: his head without hair and beard, those, and his clothes. */
const heads = cutHead(own, (t) => his.parts[t] === 'head')
const partOf = (t: number) => { const cut = heads.get(t); return cut && cut !== 'face' ? cut : his.parts[t] }
const map = ['head', 'crown', 'jaw', 'bib', 'hand', 'top', 'collar', 'legs', 'cape', 'clasp'].map((name): Part3D =>
  ({ name: 'own-' + name, cloth: piece(own, (t) => partOf(t) === name).welded(), only: 'places' }))

/** His wrists as the sleeves over them bend, from where his hands end on up, so that they stay inside. */
function sleeved(skin: Cloth, top: Cloth) {
  const sleeve = top.at.flatMap((p, i) => (Math.abs(p.x) > 0.3 && p.y < 1.2 ? i : []))
  skin.at.forEach((p, i) => {
    if (Math.abs(p.x) < 0.3 || p.y > 1.2) return
    const { elbow, wrist } = body.arms[p.x > 0 ? 'Left' : 'Right'], up = p.clone().sub(wrist).dot(elbow.clone().sub(wrist).normalize()), share = Math.min(1, Math.max(0, (up + 0.01) / 0.025))
    const over = sleeve.reduce((a, b) => (top.at[b]!.distanceToSquared(p) < top.at[a]!.distanceToSquared(p) ? b : a), sleeve[0]!)
    if (share) skin.weights[i] = skin.weights[i]!.map((w, k) => w * (1 - share) + top.weights[over]![k]! * share)
  })
  return skin
}

const wanted = process.argv.slice(2), all = [...Object.keys(recipes), 'traveller']
for (const name of wanted.length ? wanted : all) {
  if (name === 'traveller') {
    await write(name, [
      { name: 'top', cloth: his.top, normals: joined(his.top) }, { name: 'skin', cloth: his.skin.inOwn, normals: joined(his.skin.inOwn) },
      { name: 'thighs', cloth: tucked(his.thighs) }, { name: 'yoke', cloth: his.mantle }, { name: 'fall', cloth: his.fall, normals: his.lit }, ...map,
    ])
    continue
  }
  const { meshes, skin } = await garment(name)
  for (const mesh of meshes) {
    if (mesh.name === 'top') mesh.under = tuckedIn(mesh.cloth, recipes[name]!)
    if (mesh.name === 'cape') mesh.cloth = hood
    if (mesh.name === 'legs') mesh.cloth = tucked(mesh.cloth)
  }
  const top = meshes.find((m) => m.name === 'top')
  // His own neck and wrists, as this leaves them.
  if (top) {
    const skin = his.skin.inOthers, gap = 0.004, out = new Vector3()
    // Over his own neck it stays but where cloth lies close, or that would come out through it.
    const shirt = solid(top.cloth), open = (p: Vector3) => { const from = inside(p), far = out.subVectors(p, from).length(); return !shirt.hits(from, out.divideScalar(far), far + gap).length }
    const way = under(skin, top.cloth, inside, gap, 0.9, 24).map((by, i) => (open(skin.at[i]!) ? by.multiplyScalar(1 - held(skin.at[i]!)) : by))
    const cloth = sleeved(moved(skin.copy(), way), top.cloth)
    const gives = Object.entries(top.under!).map(([cover, by]) => [cover, under(cloth, moved(top.cloth.copy(), by), inside, gap / 2, 0.9, 2)])
    meshes.push({ name: 'skin', cloth, normals: lighted(cloth), own: true, under: Object.fromEntries(gives) })
  }
  await write(name, meshes, skin.textures)
}
