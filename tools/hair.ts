// Hair and beards for the traveller, taken off the game's own figures:
//
//   node --experimental-strip-types tools/hair.ts [name ...]
//
// writes public/assets/characters/hair-<name>.glb and beard-<name>.glb, each one
// style in shades of grey for the game to colour, with a small picture of where
// the skin under it is dark with it. `bare` is head-bare.glb, his own head without
// either: a scalp and a shaven jaw, with where hair grows on them.
// src/character/garments.ts puts them on him, and groom.ts colours them.
import sharp from 'sharp'
import { Vector3 } from 'three'
import { bare, fit, headParts, throat, type Painted } from './head-bare.ts'
import { blur, Sheet } from './head-bake.ts'
import { closed, Cloth, creased, fewer, joints, piece, rounder, single, solid } from './garment-fit.ts'
import { neighbours } from './garment-cut.ts'
import { readSkin, type Skin } from './garment-mesh.ts'
import { own, ownParts } from './garment-own.ts'
import { write } from './garment-write.ts'
import { draw, lay, mend, pictures, shadeOn, takeHair, tidy, type Hairy, type Within } from './hair-fit.ts'

const figures = 'public/assets/characters/'
const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)))
/** Hair is much less red than skin beside its green; `dark` where it is only darker. */
const greyer = (hair: number, skin: number): Hairy => ([r, g]) => 1 - ramp(r! - g!, hair, skin)
const darker = (hair: number, skin: number): Hairy => ([r]) => 1 - ramp(r!, hair, skin)
const lighter = (fur: number, hair: number): Hairy => ([r]) => ramp(r!, fur, hair)
/** Not dyed cloth. */
const undyed: Hairy = ([r, , b]) => ramp(r! - b!, -8, -2)
const both = (...all: Hairy[]): Hairy => (c) => Math.min(...all.map((one) => one(c)))

interface Recipe {
  part: 'hair' | 'beard'
  figure: string
  hairy: Hairy
  within: Within
  /** How far off his skin it lies at least, metres. */
  gap?: number
  /** Over the ears rather than round them. */
  ears?: boolean
  /** A fringe before their own brows and eyes, which are as dark as hair. */
  brows?: boolean
  /** How strong light and dark are in it. */
  contrast?: number
  size?: number
  /** How big light locks there can be in it, square metres. */
  light?: number
  /** How often it is rounded off, where their hair has few triangles. */
  round?: number
  /** Metres its shape may change to save triangles. */
  error?: number
  /** Where a plait or a tail runs out in a tuft: from what height, how long it is, and behind or before what it hangs. A tail cut off by their clothes is drawn out below `from`, so many times. */
  tuft?: { from: number; long: number; at: (p: Vector3) => boolean; out?: number }
  /** What is cut out of a bigger head of hair, and has to lie close where it is. */
  settles?: Within
  /** Where there is no hair but in specks. */
  specks?: Within
  /** How much higher their mouth is than his, on their longer chins. */
  chin?: number
  /** Of a head that is turned at rest: how far, and the tip of its nose. */
  looks?: [number, number]
  nose?: Vector3
}

const side = (p: Vector3) => Math.abs(p.x)
const skull = new Vector3(0, 1.69, 0.005)
/** Above his beard, and over the collar: how far down it may fall as a `fringe` before his face, behind at the `nape`, or in a `tail` clear of his neck, and how far forward as `locks` past the ears. */
const head = ({ fringe = 1.72, nape = 1.565, locks = -0.022, tail = nape, wide = 0.034, far = 0.16 }: { fringe?: number; nape?: number; locks?: number; tail?: number; wide?: number; far?: number } = {}): Within => (p) => {
  const cheek = p.z > locks ? Math.max(p.y - 1.65, locks - p.z) : 1, brow = p.z > 0.055 && side(p) < 0.078 ? p.y - fringe : 1
  const low = p.y - Math.max(nape, Math.min(1.65, nape + (p.z - locks) * 2)), behind = -0.075 - 0.8 * Math.max(0, 1.53 - p.y) - p.z, hangs = Math.min(p.y - tail, wide - side(p), behind)
  return Math.min(cheek, brow, Math.max(Math.min(low, 0.16 - p.distanceTo(skull)), hangs), far - p.distanceTo(skull))
}
/** Below his hair, round his mouth and nose, and before his neck and chest; `wide` is how wide it is at the chin and at `low`. */
const chin = ({ low = 1.5, wide = [0.095, 0.05] } = {}): Within => (p) => {
  const lips = Math.hypot(p.x / 0.0265, (p.y - 1.598) / 0.0068) - 1, nose = p.y > 1.621 && side(p) < 0.021 ? 1.621 - p.y : 1
  const down = Math.max(0, 1.56 - p.y), half = wide[0]! + (wide[1]! - wide[0]!) * Math.min(1, down / Math.max(0.01, 1.56 - low))
  const back = down ? 0.02 + Math.min(0.05, down * 0.7) : Math.max(-0.012, 0.02 - (p.y - 1.56) * 1.6)
  return Math.min(1.653 - p.y, p.z - back, p.y - low, half - side(p), p.z > 0.08 ? lips * 0.007 : 1, p.z > 0.09 ? nose : 1)
}
/** Combed close to his head all the way up to a tail. */
const gathered = (all: Within): Within => (p) => Math.min(all(p), p.y > 1.7 || p.z < -0.135 ? 1 : 0.02 - (grounds.around.nearest(p, 0.03)?.far ?? 0.03))
/** His forehead, brows and eyes. */
const brow: Within = (p) => Math.min(1.738 - p.y, p.y - 1.655, p.z - 0.06, 0.066 - side(p))
/** Only what grows on his lip. */
const lip: Within = (p) => Math.min(chin()(p), p.y - 1.6015 + Math.max(0, side(p) - 0.022) * 0.75, 0.047 - side(p), p.z - 0.07)
/** Round his mouth, and no further. */
const ring: Within = (p) => Math.min(chin()(p), 0.036 - side(p) - Math.max(0, 1.575 - p.y) * 0.4, p.z - 0.06 - Math.max(0, 1.565 - p.y))
/** Shaved below a line round his head; only the tail falls over it. */
const shaved = (p: Vector3) => p.z < -0.115 - 0.024 * ramp(1.765 - p.y, 0, 0.03) ? 1 : p.y - 1.706 - Math.max(0, -0.03 - p.z) * 0.12
/** Cut round his ears. */
const clear = (all: Within): Within => (p) => side(p) > 0.062 ? Math.min(all(p), 0.03 * (Math.hypot((p.z + 0.006) / 0.0275, (p.y - 1.664) / 0.039) - 1)) : all(p)
/** No further forward by his brows than his own. */
const temples = (all: Within): Within => (p) => p.y < 1.7 ? Math.min(all(p), 0.036 - p.z) : all(p)
/** Parted in the middle from `from` down. */
const forked = (from: number, all: Within): Within => (p) => Math.min(all(p), p.y > from ? 1 : side(p) - (from - p.y) * 0.3)
/** Where a style is for certain. */
const roots: Record<Recipe['part'], Within> = {
  hair: (p) => Math.max(p.y - 1.755, Math.min(-0.03 - p.z, p.y - 1.68)),
  beard: (p) => Math.min(p.z - 0.05, 0.045 - side(p), 1.62 - p.y, p.y - 1.5),
}

const recipes: Record<string, Recipe> = {
  short: { part: 'hair', figure: 'shipwright', hairy: darker(135, 170), within: temples(clear(head({ fringe: 1.7, nape: 1.572 }))) },
  fringe: { part: 'hair', figure: 'hunter', hairy: both(greyer(34, 46), darker(105, 135)), within: clear(head({ fringe: 1.69, nape: 1.6 })) },
  undercut: { part: 'hair', figure: 'smith', hairy: both(greyer(48, 66), darker(72, 92)), within: head({ nape: 1.7 }) },
  parted: { part: 'hair', figure: 'merchant', hairy: both(greyer(34, 55), darker(150, 185)), within: clear(head({ fringe: 1.7, nape: 1.575 })) },
  tousled: { part: 'hair', figure: 'settler-hand', hairy: greyer(26, 40), within: head({ fringe: 1.675, nape: 1.572, locks: 0.05 }) },
  bobbed: { part: 'hair', figure: 'settler-smith', hairy: greyer(26, 38), within: head({ fringe: 1.665, nape: 1.54, locks: 0.018 }), ears: true, brows: true, error: 0.0008 },
  wavy: { part: 'hair', figure: 'settler-elder', hairy: greyer(16, 28), within: head({ fringe: 1.69, nape: 1.585, locks: 0 }), ears: true, error: 0.0008 },
  shaggy: { part: 'hair', figure: 'peasant', hairy: greyer(18, 32), within: head({ fringe: 1.665, nape: 1.56, locks: 0.004 }), ears: true },
  tied: { part: 'hair', figure: 'settler-widow', hairy: greyer(20, 34), within: head({ fringe: 1.7, nape: 1.585, locks: -0.012, tail: 1.49, far: 0.26 }), ears: true, error: 0.0008 },
  combed: { part: 'hair', figure: 'wise-woman', hairy: greyer(12, 24), within: head({ fringe: 1.7, nape: 1.592, locks: 0.05 }), ears: true, error: 0.0008 },
  tail: { part: 'hair', figure: 'frostfang-raider', hairy: darker(88, 112), within: (p) => Math.min(shaved(p), gathered(head({ fringe: 1.7, nape: 1.648, tail: 1.695, wide: 0.05, far: 0.32 }))(p)), settles: shaved, specks: (p) => 1.74 - p.y, light: 0.003, round: 2, error: 0.0005, tuft: { from: 1.75, long: 0.06, at: (p) => p.z < -0.115, out: 2.5 }, looks: [-0.4, 0], nose: new Vector3(-0.033, 1.667, 0.306) },
  braided: { part: 'beard', figure: 'chieftain', hairy: both(greyer(14, 30), undyed), within: chin({ low: 1.312, wide: [0.095, 0.028] }), tuft: { from: 1.352, long: 0.04, at: () => true } },
  great: { part: 'beard', figure: 'raider-chief', hairy: both(greyer(20, 32), lighter(95, 125)), within: chin({ low: 1.36, wide: [0.095, 0.06] }) },
  curly: { part: 'beard', figure: 'settler-elder', hairy: greyer(16, 28), within: chin({ low: 1.478, wide: [0.095, 0.035] }) },
  boxed: { part: 'beard', figure: 'smith', hairy: both(greyer(48, 66), darker(95, 130)), within: chin() },
  pointed: { part: 'beard', figure: 'frostfang-raider', hairy: darker(88, 112), within: chin({ low: 1.43, wide: [0.095, 0.05] }), chin: 0.011, looks: [-0.4, 0], nose: new Vector3(-0.033, 1.667, 0.306) },
  forked: { part: 'beard', figure: 'raider-chief', hairy: both(greyer(20, 32), lighter(95, 125)), within: forked(1.485, chin({ low: 1.375, wide: [0.095, 0.06] })) },
  goatee: { part: 'beard', figure: 'smith', hairy: both(greyer(48, 66), darker(95, 130)), within: ring, size: 256 },
  moustache: { part: 'beard', figure: 'chieftain', hairy: greyer(14, 30), within: lip, size: 256 },
}

const [scalp, jaw] = await Promise.all([bare('scalp'), bare('jaw')])
const ear = (p: Vector3) => side(p) > 0.0735 && p.z > -0.045 && p.z < 0.035 && p.y > 1.615 && p.y < 1.705
const middle = (t: number) => [0, 1, 2].reduce((sum, k) => sum.add(new Vector3().fromArray(own.at, own.index[t * 3 + k]! * 3).divideScalar(3)), new Vector3())
const face = piece(own, (t) => ownParts[t] === 'head' && (headParts.get(t) ?? 'face') === 'face' && !ear(middle(t)))
const bald = scalp.cloth.copy().append(jaw.cloth).append(face).append(throat), withEars = bald.copy().append(piece(own, (t) => headParts.get(t) === 'face'))
const grounds = { around: solid(bald, 0.02), over: solid(withEars, 0.02) }

/** From inside his skull, or his neck, to a place on or off it. */
const core = (p: Vector3) => new Vector3(0, Math.min(1.7, Math.max(1.45, p.y > 1.7 ? 1.7 : p.y)), p.y > 1.6 ? 0.012 : 0.012)
/** Broken up, as strands end. */
const ragged = (p: Vector3) => {
  const n = Math.floor(Math.atan2(p.x, p.z - 0.01) * 95) , f = Math.sin(n * 127.1) * 43758.5453
  return (f - Math.floor(f) - 0.5) * 0.007
}

async function make(name: string) {
  const { part, figure, hairy, within, gap = 0.003, ears = false, brows = false, contrast = 0.55, size = 512, light, round = 0, error, tuft, settles = part === 'beard' && within !== lip ? within : undefined, specks = brows ? brow : () => -1, chin: chinUp = 0, looks, nose } = recipes[name]!
  const { skin, far, scale } = fit(await readSkin(figures + 'npc-' + figure + '.glb'), looks, nose?.clone())
  if (chinUp) for (let i = 1; i < skin.at.length; i += 3) skin.at[i]! -= chinUp * ramp(1.662 - skin.at[i]!, 0, 0.03)
  // Weights are his own in the end; some of theirs have joints of their own for hair.
  skin.bones.forEach((bone, i) => { if (!joints.some((joint) => joint === bone)) skin.bones[i] = 'Head' })
  const takes = takeHair(skin, hairy, within, roots[part])
  const painted = (t: number) => [0, 1, 2].every((k) => {
    const p = new Vector3().fromArray(skin.at, skin.index[t * 3 + k]! * 3)
    return brow(p) > 0 && p.y < 1.715 && grounds.over.nearest(p, 0.0036)
  })
  // A lock that lies on their skin comes with what is round it.
  const near = neighbours(skin.index, skin.weld), theirs = new Set(brows ? [...takes].filter(painted) : [])
  for (const t of theirs) if (near[t]!.filter((o) => takes.has(o) && !theirs.has(o)).length > 1) { theirs.delete(t); for (const o of near[t]!) if (theirs.delete(o)) theirs.add(o) }
  let cloth = closed(single(piece(skin, (t) => takes.has(t) && !theirs.has(t)), skull))
  for (let i = 0; i < round; i++) cloth = rounder(cloth)
  const hairs = growth(cloth, skin, hairy, within)
  lay(cloth, hairs, ears ? grounds.over : grounds.around, gap, core)
  if (settles) settle(cloth, settles)
  if (tuft) taper(cloth.at.filter(tuft.at), tuft.from, tuft.long)
  if (error) cloth = fewer(cloth, error)
  weigh(cloth, part)
  const drawn = await draw(cloth, skin, size, hairy, (at, hair) => Math.min(hair, ramp(within(at) + ragged(at), -0.0025, 0.0025)))
  // The edge is smooth between one texel and the next.
  const edge = new Sheet(size, 1)
  for (let i = 0; i < size * size; i++) edge.data[i] = drawn.base.data[i * 4 + 3]!
  const soft = blur(edge, drawn.on, 1.2)
  tidy(soft, drawn, specks)
  cloth = mend(cloth, soft, within, light)
  for (let i = 0; i < size * size; i++) drawn.base.data[i * 4 + 3] = soft.data[i]!
  const { base, normal, mean, wide } = await pictures(drawn, contrast)
  const shade = shaded(part, cloth, drawn.base)
  if (tuft?.out) for (const p of cloth.at) if (tuft.at(p) && p.y < tuft.from) p.y = tuft.from - (tuft.from - p.y) * tuft.out
  await write(figures + part + '-' + name + '.glb', [{ name: part, ...creased(cloth), look: { base, normal, shade: await grey(shade), rough: 0.72 } }])
  console.log(`  ${figure}: ${(far * 1000).toFixed(1)} mm, scale ${scale.toFixed(3)}, light ${mean.toFixed(3)} ± ${wide.toFixed(2)}`)
}

/** Draws a plait or a tail together towards its end. */
function taper(places: Vector3[], from: number, long: number) {
  const low = places.filter((p) => p.y < from && p.y > from - long), mid = low.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(low.length)
  for (const p of places) {
    const by = 1 - 0.8 * ramp(from - p.y, 0, long) ** 1.5
    p.x = mid.x + (p.x - mid.x) * by
    p.z = mid.z + (p.z - mid.z) * by
  }
}

/** How much hair there is at every corner. */
function growth(cloth: Cloth, skin: Skin, hairy: Hairy, within: Within) {
  const out = new Float32Array(cloth.size), weld = cloth.weld(), sum = new Float32Array(cloth.size), all = new Float32Array(cloth.size), { data, width, height, channels } = skin.picture
  cloth.at.forEach((p, i) => {
    const [u, v] = cloth.uv[i]!, x = Math.min(width - 1, Math.floor(u * width)), y = Math.min(height - 1, Math.floor(v * height)), at = (y * width + x) * channels
    sum[weld[i]!]! += Math.min(hairy([data[at]!, data[at + 1]!, data[at + 2]!]), ramp(within(p), -0.003, 0.003))
    all[weld[i]!]!++
  })
  for (let i = 0; i < out.length; i++) out[i] = sum[weld[i]!]! / all[weld[i]!]!
  return out
}

/** Hair goes with the skin it lies on. A beard goes with the chin, and the more it hangs the more with the chest. */
function weigh(cloth: Cloth, part: Recipe['part']) {
  cloth.at.forEach((p, i) => {
    const out = cloth.weights[i]!.fill(0)
    if (part === 'beard') {
      const down = 0.7 * ramp(1.545 - p.y, 0, 0.25)
      out[joints.indexOf('Head')] = 1 - down
      out[joints.indexOf('Spine2')] = down
      return
    }
    const near = grounds.around.nearest(p, 0.09)
    if (!near) out[joints.indexOf('Head')] = 1
    else for (const k of [0, 1, 2]) bald.weights[bald.index[near.triangle + k]!]!.forEach((w, j) => { out[j]! += w / 3 })
    if (Math.abs(out.reduce((sum, w) => sum + w, 0) - 1) > 0.02) throw new Error('Hair that follows nothing')
  })
}

/** No skin shines through small holes in his hair, and his beard thins out over the skin beside it. */
function shaded(part: Recipe['part'], cloth: Cloth, picture: Sheet, size = 256) {
  const { over, on } = shadeOn(part === 'hair' ? scalp : jaw, cloth, picture, size), sheet = new Sheet(size, 1)
  sheet.data.set(over)
  const out = blur(sheet, on, 1.6), wide = blur(sheet, on, part === 'hair' ? 6 : 2.8)
  out.data.forEach((v, i) => { out.data[i] = Math.max(v, part === 'hair' ? ramp(wide.data[i]!, 0.45, 0.65) : Math.min(1, wide.data[i]! * 1.4)) })
  return out
}
/** Where it is cut out of a bigger one, its edges lie close to his skin. */
function settle(cloth: Cloth, within: Within) {
  for (const p of cloth.at) {
    if (p.z > 0.085 && side(p) < 0.04 && p.y > 1.58 && p.y < 1.63) continue
    const by = 1 - ramp(within(p), 0, 0.008), near = by && grounds.around.nearest(p, 0.022)
    if (near) p.lerp(near.at.clone().add(p.clone().sub(near.at).normalize().multiplyScalar(0.0008)), 0.85 * by)
  }
}
const grey = (sheet: Sheet) => sharp(Buffer.from(Array.from(sheet.data, (v) => Math.round(255 * Math.min(1, Math.max(0, v))))), { raw: { width: sheet.size, height: sheet.size, channels: 1 } })
  .toColourspace('srgb').webp({ quality: 80, effort: 6 }).toBuffer()

/** His own skin, with at what growth a hair shows on it. */
async function skinned({ size, skin, grows }: Painted) {
  const rgba = Buffer.alloc(size * size * 4), natural = new Sheet(size, 1)
  for (let i = 0; i < size * size; i++) {
    for (let k = 0; k < 3; k++) rgba[i * 4 + k] = Math.round(Math.min(255, Math.max(0, skin.data[i * 4 + k]!)))
    // Never nothing: some browsers drop the colour where a picture is clear.
    rgba[i * 4 + 3] = Math.round(255 * (0.06 + 0.94 * skin.data[i * 4 + 3]!))
  }
  natural.data.set(grows)
  const small = new Sheet(size / 2, 1)
  for (let y = 0; y < small.size; y++) for (let x = 0; x < small.size; x++) small.data[y * small.size + x] = natural.read((x + 0.5) / small.size, (y + 0.5) / small.size, 0)
  return {
    base: await sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 86, alphaQuality: 90, exact: true, effort: 6 }).toBuffer(),
    shade: await grey(blur(small, new Float32Array(small.data.length).fill(1), 1.5)), rough: 0.8,
  }
}

const wanted = process.argv.slice(2)
for (const name of wanted.length ? wanted : ['bare', ...Object.keys(recipes)]) {
  if (name !== 'bare') { await make(name); continue }
  await write(figures + 'head-bare.glb', await Promise.all(Object.entries({ scalp, jaw }).map(async ([part, { cloth, normals, paint }]) => ({ name: part, cloth, normals, look: await skinned(paint()) }))))
}
