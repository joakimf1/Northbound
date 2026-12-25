// Makes the traveller's quiver: an oval body of tooled leather with a ring
// chain in relief, a woven band like the hem of his tunic, and fittings of
// brass at the mouth, the middle and the foot.
//
//   node tools/quiver-model.mjs public/assets/items/quiver.glb [picture.png]
//
// It stands on its foot at the origin with the mouth up and its back to -z,
// and +z against his. The arrows in it are drawn by src/character/quiver.ts,
// and the strap is made to his clothes by src/character/baldric.ts.
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import sharp from 'sharp'
import { stat } from 'node:fs/promises'

const [, , file, picture] = process.argv

// --- Shape, in metres ------------------------------------------------------

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
/** The mouth and the foot rise to a soft point in the middle of its back. */
const point = (angle) => Math.max(0, Math.cos(Math.min(Math.PI / 2, Math.abs(angle) * 1.18))) ** 1.7
const mouth = (angle) => 0.5 + 0.03 * point(angle)
const chape = (angle) => 0.05 + 0.034 * point(angle)
const collar = 0.036, woven = 0.017, middle = [0.243, 0.265]
/** Across the back and through it, half of each. */
const wide = (y) => mix(0.047, 0.07, step(-0.1, 0.52, y)) + 0.0025 * step(0.44, 0.53, y)
const deep = (y) => mix(0.034, 0.046, step(-0.1, 0.52, y)) + 0.002 * step(0.44, 0.53, y)
/** A place on it: `angle` from the middle of its back, `out` from the leather. Flatter where it lies against him. */
function place(y, angle, out = 0) {
  const c = Math.cos(angle), s = Math.sin(angle), flat = c < 0
  const x = Math.sign(s) * Math.abs(s) ** (flat ? 0.86 : 1) * wide(y), z = flat ? 0.68 * Math.abs(c) ** 0.72 * deep(y) : -c * deep(y)
  // Outward is near enough the way to it from the middle.
  const l = Math.hypot(x / wide(y) ** 2, z / deep(y) ** 2) || 1
  return [x + (out * x) / wide(y) ** 2 / l, y, z + (out * z) / deep(y) ** 2 / l]
}
// Its picture goes once round, equally far for every part of it, from the seam
// against his back; and from the foot to over the mouth. Above that is a strip
// of leather for the strap (`picture` in src/character/baldric.ts).
const tall = 0.61, turns = 720
const rounds = new Map()
function round(y) {
  const key = Math.round(y * 1000)
  let known = rounds.get(key)
  if (!known) {
    const far = [0]
    let last = place(key / 1000, -Math.PI)
    for (let i = 1; i <= turns; i++) { const p = place(key / 1000, -Math.PI + (i / turns) * 2 * Math.PI); far.push(far[i - 1] + Math.hypot(p[0] - last[0], p[2] - last[2])); last = p }
    const about = far[turns], angles = []
    for (let i = 0, j = 0; i <= turns; i++) { while (j < turns - 1 && far[j + 1] < (i / turns) * about) j++; angles.push(-Math.PI + ((j + ((i / turns) * about - far[j]) / (far[j + 1] - far[j] || 1)) / turns) * 2 * Math.PI) }
    rounds.set(key, (known = { about, angles }))
  }
  return known
}
/** The angle a share `u` of the way round. */
const angleAt = (u, y) => { const { angles } = round(y), t = Math.min(turns - 1e-6, Math.max(0, u * turns)), i = Math.floor(t); return mix(angles[i], angles[i + 1], t - i) }

// --- Surface ---------------------------------------------------------------

const hash = (x, y, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth noise that meets itself after `wrap` units of x. */
function noise(x, y, z, wrap = 1e9) {
  const [i, j, k] = [x, y, z].map(Math.floor), [a, b, c] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)), on = (n) => ((n % wrap) + wrap) % wrap
  let sum = 0
  for (let n = 0; n < 8; n++) { const p = n & 1, q = (n >> 1) & 1, r = n >> 2; sum += hash(on(i + p), j + q, k + r) * (p ? a : 1 - a) * (q ? b : 1 - b) * (r ? c : 1 - c) }
  return sum
}
/** Clouds with `across` of them round the quiver, as tall as they are wide. */
function cloud(u, y, across, z, layers = 4) {
  let sum = 0, size = 0.5, all = 0, wrap = across
  for (let i = 0; i < layers; i++) { sum += size * noise(u * wrap, (y / 0.38) * wrap, z + i * 7, wrap); all += size; size /= 2; wrap *= 2 }
  return sum / all
}

const mm = 1000, chain = 41, reach = 17.5, ring = 12, strand = 3.5, gap = 1.3
/**
 * A ring chain: two bands that cross every `chain` mm with a ring round each
 * crossing, each going over and under in turn, and joined at the ends. How
 * high it stands at x, y (mm, of `links` crossings from 0), or below 0 for the ground.
 */
function knot(x, y, links, size) {
  x /= size; y /= size
  const top = (links - 0.5) * chain, foot = -0.5 * chain, n = Math.min(links - 1, Math.max(0, Math.round(y / chain))), even = n % 2 === 0
  let one, two
  if (y > top || y < foot) {
    const over = y > top ? y - top : foot - y, g = Math.hypot(x / reach, over / 13)
    one = two = Math.abs(g - 1) / (Math.hypot(x / reach ** 2, over / 13 ** 2) / (g || 1) || 1)
    if (over < 0.01) one = two = Math.abs(Math.abs(x) - reach)
  } else {
    const a = (Math.PI * y) / chain, along = reach * Math.sin(a), slope = Math.hypot(1, ((reach * Math.PI) / chain) * Math.cos(a))
    one = Math.abs(x - along) / slope
    two = Math.abs(x + along) / slope
  }
  const about = Math.abs(Math.hypot(x, y - n * chain) - ring), close = strand + gap
  // Whichever goes over cuts the one under it.
  const [first, second] = even ? [one, two] : [two, one]
  const seen = []
  if (first < strand && !(second < close && Math.hypot(x, y - n * chain) < ring * 0.62)) seen.push(first)
  if (second < strand && !(about < close)) seen.push(second)
  if (about < strand && !(first < close)) seen.push(about)
  if (!seen.length) {
    // A lozenge in every opening between the links.
    const open = Math.min(links - 1.5, Math.max(-0.5, Math.round(y / chain - 0.5) + 0.5)), far = Math.abs(x) / 5.2 + Math.abs(y - open * chain) / 8
    if (open > -0.5 && far < 1) return 0.55 * Math.min(1, (1 - far) * 3.2) - 0.35 * step(0.36, 0.22, far)
    return -1
  }
  const d = Math.min(...seen) / strand
  // Rounded, with a line down the middle.
  return Math.max(0.02, (1 - d ** 5) ** 0.5) - 0.42 * step(0.3, 0.06, d)
}
/** A twisted cord `half` mm wide each way: `along` it and `off` its middle. */
const cord = (along, off, half) => { const d = off / half; return Math.abs(d) >= 1 ? -1 : Math.sqrt(1 - d * d) * (0.5 + 0.5 * Math.abs(Math.sin(Math.PI * (along / 5.2 + d * 0.36))) ** 0.7) }
/** How far inside a field with round corners, mm. */
const inside = (x, low, high, half, r = 9) => { const dx = Math.abs(x) - half + r, dy = Math.max(r - low, r - high); return r - Math.hypot(Math.max(0, dx), Math.max(0, dy)) - Math.min(0, Math.max(dx, dy)) }

const s = 1024, high = new Float32Array(s * s), base = new Float32Array(s * s * 3), metal = new Float32Array(s * s), rough = new Float32Array(s * s)
const tone = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255], blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t))
const tan = tone(0x68402a), worn = tone(0x9c6b45), deepBrown = tone(0x2f1b10), oxblood = tone(0x451512), gold = tone(0xc8954a), tarnish = tone(0x5a3a18), navy = tone(0x1f2a44), cream = tone(0xb9b3a4)
const plainBrass = [0.5, 0.254]
for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
  const u = (i + 0.5) / s, y = (1 - (j + 0.5) / s) * tall, at = j * s + i, { about } = round(Math.min(0.53, y)), angle = angleAt(u, Math.min(0.53, y))
  const x = (u - 0.5) * about * mm, yy = y * mm, lip = mouth(angle), foot = chape(angle)
  const fine = cloud(u, y, 96, 1, 3), broad = cloud(u, y, 5, 11, 4), streak = noise(u * 210, y * 60, 3, 210)
  let h, colour, shine = 0, dull = 0.74
  const brass = (below, above, cut) => {
    // `cut`: how deep it is engraved there, 0 to 1.
    const edge = Math.min(below, above), bead = Math.abs(edge - 1.5) < 1.5 ? Math.sqrt(1 - ((edge - 1.5) / 1.5) ** 2) : 0
    const dents = cloud(u, y, 30, 21, 3)
    h = 0.75 * bead - 0.45 * cut + 0.25 * dents + 0.05 * streak
    const grime = Math.min(1, 0.9 * cut + step(0.52, 0.72, broad) * 0.38 + (Math.abs(edge - 3.6) < 0.8 ? 0.5 : 0))
    colour = blend(gold.map((v) => v * (0.86 + 0.24 * dents)), tarnish, grime)
    shine = mix(0.6, 0.2, grime)
    dull = 0.34 + 0.3 * grime + 0.14 * dents
  }
  if (y > 0.556) {
    // The strap: a plait of two strands between two rows of stitches.
    const off = (y - (0.5605 + 0.6) / 2) * mm, along = u * 28, edge = 19.75 - Math.abs(off), a = Math.PI * along, slope = Math.hypot(1, ((5.6 * Math.PI) / (about * mm / 28)) * Math.cos(a))
    const strands = [1, -1].map((way) => Math.abs(off - way * 5.6 * Math.sin(a)) / slope / 2.1), over = Math.floor(along + 0.5) % 2 ? 1 : 0
    const seen = strands[over] < 1 ? strands[over] : strands[1 - over] < 1 && strands[over] > 1.5 ? strands[1 - over] : undefined
    const stitch = Math.abs(edge - 4.2) < 0.62 && ((u * 84) % 1) < 0.66
    h = 0.4 * fine
    let rubbed = 0.1 * streak + 0.35 * step(0.46, 0.8, broad)
    colour = blend(tan, deepBrown, 0.2)
    if (seen !== undefined) { h += 0.85 * Math.sqrt(1 - seen ** 4); rubbed += 0.5 * (1 - seen ** 2) }
    else if (Math.abs(off) < 9.4) { h -= 0.55; colour = blend(oxblood, deepBrown, 0.5); rubbed = 0 }
    else if (Math.abs(Math.abs(off) - 10.3) < 0.55) { h -= 0.4; colour = deepBrown }
    if (stitch) { h += 0.35; colour = cream; rubbed = 0.2 } else if (Math.abs(edge - 4.2) < 0.9) h -= 0.3
    rubbed += 0.5 * step(2.2, 0.4, edge)
    colour = blend(colour, worn, Math.min(1, rubbed)).map((v) => v * (0.8 + 0.36 * fine))
    dull = 0.78 - 0.16 * Math.min(1, rubbed)
  } else if (y > lip + 0.006) { h = 0; colour = deepBrown.map((v) => v * (0.5 + 0.3 * fine)); dull = 0.95 }
  else if (y > lip - collar) {
    // Lozenges between two beaded edges.
    const along = u * 28, across = (yy - (lip - collar / 2) * mm) / 9.5, zig = Math.abs(((along % 1) + 1) % 1 - 0.5) * 2, edge = Math.abs(Math.abs(across) - zig)
    const dot = Math.hypot((((along + 0.5) % 1) + 1) % 1 - 0.5, across * 0.72), cut = Math.abs(across) < 1.04 ? Math.max(step(0.2, 0.1, edge), step(0.15, 0.11, dot)) : 0
    brass((y - lip + collar) * mm, (lip - y) * mm + 0.4, cut)
  } else if (y > lip - collar - woven) {
    // Tablet weave: lozenges in wool, four threads to every tablet.
    const n = 34, along = u * n, across = (yy - (lip - collar - woven / 2) * mm) / (woven * mm / 2), far = Math.abs((((along % 1) + 1) % 1) - 0.5) * 2 + Math.abs(across) * 1.05
    const light = Math.abs(across) > 0.86 || (far > 0.72 && far < 1.02) || far < 0.3
    const thread = 0.5 + 0.5 * Math.sin(2 * Math.PI * (u * n * 7 + Math.sign(Math.sin(u * n * 7 * Math.PI)) * across * 1.4))
    h = 0.55 * thread + 0.2 * fine
    colour = (light ? cream : navy).map((v) => v * (0.66 + 0.4 * thread) * (0.86 + 0.24 * broad))
    dull = 0.96
  } else if (y > middle[0] && y < middle[1]) brass((y - middle[0]) * mm, (middle[1] - y) * mm, step(0.7, 0.35, Math.abs(Math.abs(yy - (middle[0] + middle[1]) * mm / 2) - 4.2)))
  else if (y < foot) {
    // Lines after its edge, and rays from the point.
    const below = (foot - y) * mm, lines = Math.max(step(0.75, 0.3, Math.abs(below - 6.4)), step(0.65, 0.25, Math.abs(below - 9)))
    const ray = ((((u * 44) % 1) + 1) % 1) - 0.5, wedge = below > 11.5 && yy > 9 ? step(0.1, 0.03, Math.abs(ray) - 0.13 * step(9, 34, yy)) : 0
    brass(yy + 0.4, below, Math.max(lines, 0.8 * wedge))
  } else {
    const upper = y > middle[1], low = (upper ? middle[1] : foot) * mm, ceiling = (upper ? lip - collar - woven : middle[0]) * mm, half = mix(36, 50, step(0.05, 0.5, y))
    const d = inside(x, yy - low - 3.5, ceiling - yy - 3.5, half)
    // Creases and pores.
    const crease = Math.max(0, 1 - Math.abs(cloud(u, y, 26, 31, 4) - 0.5) * 34) * step(0.45, 0.65, noise(u * 7, y * 18, 41, 7))
    h = 0.4 * fine - 0.16 * crease
    let rubbed = step(0.46, 0.8, broad) * 0.42 + 0.1 * streak
    colour = tan
    if (d > 0 && d < 5.4) { const c = cord(Math.abs(x) > half - 6 ? yy : x, d - 2.7, 2.5); if (c > 0) { h += 1.0 * c; rubbed += 0.5 * c } else { h -= 0.5; colour = deepBrown } }
    else if (d >= 5.4) {
      const size = upper ? 1.5 : 1.14, links = 2, span = (links - 1) * chain * size
      const k = knot(x, yy - (low + ceiling) / 2 + span / 2, links, size)
      if (k > 0) { h += 1.25 * k + 0.1; rubbed += 0.62 * k * k }
      else {
        // The ground is stamped down and dyed.
        const c = 2.1, p = Math.floor(x / c), q = Math.floor(yy / c), stamp = Math.hypot(x / c - p - 0.5 - 0.3 * (hash(p, q) - 0.5), yy / c - q - 0.5 - 0.3 * (hash(p, q, 5) - 0.5))
        h += -0.75 - 0.32 * step(0.42, 0.2, stamp)
        colour = blend(oxblood, deepBrown, 0.25 + 0.5 * step(0.4, 0.7, broad)).map((v) => v * (1 - 0.25 * step(0.42, 0.2, stamp)))
        rubbed = 0
      }
    } else if (d > -4.6 && d < -3.4) { h -= 0.35; colour = deepBrown }
    colour = blend(colour, worn, Math.min(1, rubbed)).map((v) => v * (0.78 + 0.36 * fine - 0.13 * crease))
    dull = 0.8 - 0.2 * Math.min(1, rubbed)
  }
  high[at] = h
  metal[at] = shine
  rough[at] = dull
  for (let k = 0; k < 3; k++) base[at * 3 + k] = colour[k]
}

// Hollows are dark: against how high it is about there.
const wrap = (i) => ((i % s) + s) % s, keep = (j) => Math.min(s - 1, Math.max(0, j))
function blurred(from, r) {
  const mid = new Float32Array(s * s), out = new Float32Array(s * s)
  for (let j = 0; j < s; j++) { let sum = 0; for (let i = -r; i <= r; i++) sum += from[j * s + wrap(i)]; for (let i = 0; i < s; i++) { mid[j * s + i] = sum / (2 * r + 1); sum += from[j * s + wrap(i + r + 1)] - from[j * s + wrap(i - r)] } }
  for (let i = 0; i < s; i++) { let sum = 0; for (let j = -r; j <= r; j++) sum += mid[keep(j) * s + i]; for (let j = 0; j < s; j++) { out[j * s + i] = sum / (2 * r + 1); sum += mid[keep(j + r + 1) * s + i] - mid[keep(j - r) * s + i] } }
  return out
}
const soft = blurred(blurred(high, 4), 4)
const colour = Buffer.alloc(s * s * 3), normal = Buffer.alloc(s * s * 3), orm = Buffer.alloc(s * s * 3), rise = (tall / s) * mm
for (let j = 0; j < s; j++) {
  const across = (round(Math.min(0.53, (1 - (j + 0.5) / s) * tall)).about / s) * mm
  for (let i = 0; i < s; i++) {
    const at = j * s + i, shade = Math.min(1, Math.max(0.35, 1 + 0.62 * Math.min(0, high[at] - soft[at])))
    const n = [(high[j * s + wrap(i - 1)] - high[j * s + wrap(i + 1)]) / (2 * across), (high[keep(j + 1) * s + i] - high[keep(j - 1) * s + i]) / (2 * rise), 1], l = Math.hypot(...n)
    for (let k = 0; k < 3; k++) { colour[at * 3 + k] = Math.min(255, base[at * 3 + k] * mix(1, shade, 0.8)); normal[at * 3 + k] = Math.round((n[k] / l) * 127 + 128) }
    orm[at * 3] = shade * 255; orm[at * 3 + 1] = Math.min(1, rough[at]) * 255; orm[at * 3 + 2] = metal[at] * 255
  }
}
const image = (data) => sharp(data, { raw: { width: s, height: s, channels: 3 } })
if (picture) await sharp({ create: { width: s * 3, height: s, channels: 3, background: '#000' } }).composite(await Promise.all([colour, normal, orm].map(async (d, i) => ({ input: await image(d).png().toBuffer(), left: i * s, top: 0 })))).png().toFile(picture)

// --- Body ------------------------------------------------------------------

const position = [], uv = [], index = [], sides = 60
/** Rings of [height at an angle, out from the leather], up the outside and down the inside, all the way round. `v`: a height of the picture to take instead of its own. */
function turned(rings) {
  const first = position.length / 3
  for (const { y, out, v } of rings) for (let k = 0; k <= sides; k++) {
    const u = k / sides, angle = angleAt(u, 0.3), h = y(angle)
    position.push(...place(h, k === sides ? -Math.PI : angle, out))
    uv.push(u, 1 - (v ?? h) / tall)
  }
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k, b = a + sides + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
}
const at = (y, out = 0, v) => ({ y: typeof y === 'function' ? y : () => y, out, v })
/** Rings a share of the way between two lines. */
const between = (low, high, n, out = 0) => Array.from({ length: n - 1 }, (_, i) => at((a) => mix(low(a), high(a), (i + 1) / n), out))
/** Over a band with rolled edges, from the leather below it to that above. */
const band = (low, high, thick, n) => [
  at((a) => low(a) + 0.0002, 0.0003), at((a) => low(a) + 0.0003, thick * 0.8), at((a) => low(a) + 0.0012, thick + 0.0006), at((a) => low(a) + 0.0028, thick),
  ...between((a) => low(a) + 0.0028, (a) => high(a) - 0.0028, n, thick),
  at((a) => high(a) - 0.0028, thick), at((a) => high(a) - 0.0012, thick + 0.0006), at((a) => high(a) - 0.0003, thick * 0.8), at((a) => high(a) - 0.0002, 0.0003),
]
const [m0, m1] = middle.map((y) => () => y), rim = (a) => mouth(a) - collar, cloth = (a) => rim(a) - woven
turned([
  // Its foot, drawn in to the middle.
  at(0.003, -0.034, 0.012), at(0.0015, -0.02, 0.012), at(0.0004, -0.006, 0.008), at(0.0002, -0.001, 0.006), at(0.0012, 0.0014), at(0.003, 0.0022), at(0.0055, 0.0018),
  ...between(() => 0.0055, (a) => chape(a) - 0.0028, 5, 0.0018),
  at((a) => chape(a) - 0.0028, 0.0018), at((a) => chape(a) - 0.0012, 0.0024), at((a) => chape(a) - 0.0003, 0.0014), at((a) => chape(a) - 0.0001, 0.0002),
  ...between(chape, m0, 8),
  ...band(m0, m1, 0.0021, 2),
  ...between(m1, cloth, 9),
  // The wool lies on the leather, and the brass over its edge.
  at((a) => cloth(a) - 0.0001), at((a) => cloth(a) + 0.0002, 0.0009), at((a) => cloth(a) + 0.0016, 0.0013), at((a) => rim(a) - 0.0004, 0.0013),
  at((a) => rim(a) + 0.0003, 0.0022), at((a) => rim(a) + 0.0012, 0.0031), at((a) => rim(a) + 0.0028, 0.0025),
  ...between((a) => rim(a) + 0.0028, (a) => mouth(a) - 0.0035, 5, 0.0025),
  // A roll at the mouth, and down inside.
  at((a) => mouth(a) - 0.0035, 0.0026), at((a) => mouth(a) - 0.001, 0.0036), at((a) => mouth(a) + 0.0012, 0.0034), at((a) => mouth(a) + 0.0026, 0.0016),
  at((a) => mouth(a) + 0.0026, -0.0008), at((a) => mouth(a) + 0.0008, -0.0028), at((a) => mouth(a) - 0.003, -0.0034),
  at((a) => mouth(a) - 0.0034, -0.0042, 0.54), at((a) => mouth(a) - 0.05, -0.0055, 0.544), at((a) => mouth(a) - 0.12, -0.0062, 0.548), at(0.33, -0.03, 0.551),
])

/** A solid of rings of points, each `n` long, taking its colour from round `u`, `y` on the brass. */
function solid(rings, n, u, y, shut = true) {
  const first = position.length / 3
  for (const [i, points] of rings.entries()) for (const [k, p] of points.entries()) { position.push(...p); uv.push(u + 0.0022 * Math.cos((k / n) * 2 * Math.PI) * ((i % 5) / 5), 1 - (y + 0.0008 * Math.sin((k / n) * 2 * Math.PI)) / tall) }
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < (shut ? n : n - 1); k++) { const a = first + i * n + k, b = first + i * n + ((k + 1) % n); index.push(a, b, a + n, b, b + n, a + n) }
}
/** The way out at a place, and the two ways along it. */
function facing(y, angle) {
  const p = place(y, angle), out = place(y, angle, 0.01).map((v, i) => (v - p[i]) * 100), l = Math.hypot(...out)
  const n = out.map((v) => v / l)
  return { p, n, side: [-n[2], 0, n[0]] }
}
function rivet(y, angle, r, lift, round = 1, around = 12) {
  const { p, n, side } = facing(y, angle)
  solid([[1, 0], [0.96, 0.3], [0.78, 0.58], [0.45, 0.76], [0.06, 0.82]].map(([w, up]) => Array.from({ length: around }, (_, k) => { const a = (k / around) * 2 * Math.PI; return p.map((v, i) => v + n[i] * (lift + up * r * round) + r * w * (Math.cos(a) * side[i] * -1 + Math.sin(a) * (i === 1 ? 1 : 0))) })), around, ...plainBrass)
}
for (const angle of [-1.32, -0.88, -0.44, 0, 0.44, 0.88, 1.32]) rivet((middle[0] + middle[1]) / 2, angle, 0.0036, 0.0017)
for (const angle of [-1.5, 1.5]) for (const y of [0.012, 0.036]) rivet(y, angle, 0.003, 0.0015)
/** An eye at the edge that is up when it is on his back, for the strap. */
function eye(y, angle) {
  const { p, n, side } = facing(y, angle), r = 0.0098, wire = 0.0019, round = 26, thin = 8
  const centre = p.map((v, i) => v + n[i] * (r + 0.0012))
  rivet(y, angle, 0.011, -0.001, 0.32, 20)
  console.log('ring', centre.map((v) => +v.toFixed(4)).join(', '))
  solid(Array.from({ length: round + 1 }, (_, j) => { const a = (j / round) * 2 * Math.PI, way = n.map((v, i) => v * Math.cos(a) + (i === 1 ? 1 : 0) * Math.sin(a)); return Array.from({ length: thin }, (_, k) => { const b = (k / thin) * 2 * Math.PI; return centre.map((v, i) => v + way[i] * (r + wire * Math.cos(b)) + side[i] * wire * Math.sin(b)) }) }), thin, ...plainBrass)
}
eye(0.392, 1.9)
eye(0.04, 1.9)

// --- File ------------------------------------------------------------------

// Smooth over the seams of its picture.
const normals = new Float32Array(position.length), sums = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(position[i * 3 + k] * 2e5)).join()
for (let t = 0; t < index.length; t += 3) {
  const [a, b, c] = [0, 1, 2].map((k) => position.slice(index[t + k] * 3, index[t + k] * 3 + 3)), [p, q] = [b, c].map((v) => v.map((w, i) => w - a[i]))
  const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
  for (let k = 0; k < 3; k++) { const id = key(index[t + k]), sum = sums.get(id) ?? [0, 0, 0]; n.forEach((v, i) => { sum[i] += v }); sums.set(id, sum) }
}
for (let i = 0; i < position.length / 3; i++) { const n = sums.get(key(i)) ?? [0, 1, 0], l = Math.hypot(...n) || 1; n.forEach((v, k) => { normals[i * 3 + k] = v / l }) }

const doc = new Document(), buffer = doc.createBuffer()
doc.createExtension(EXTTextureWebP).setRequired(true)
const webp = async (name, data, options) => doc.createTexture(name).setMimeType('image/webp').setImage(await image(data).webp({ effort: 6, ...options }).toBuffer())
const surfaces = await webp('quiver_surfaces', orm, { quality: 78 })
const material = doc.createMaterial('quiver').setDoubleSided(false).setMetallicFactor(1).setRoughnessFactor(1)
  .setBaseColorTexture(await webp('quiver', colour, { quality: 82 })).setNormalTexture(await webp('quiver_normal', normal, { quality: 86 }))
  .setMetallicRoughnessTexture(surfaces).setOcclusionTexture(surfaces)
const add = (array, type) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
const primitive = doc.createPrimitive().setMaterial(material).setIndices(add(Uint16Array.from(index), 'SCALAR'))
  .setAttribute('POSITION', add(Float32Array.from(position), 'VEC3')).setAttribute('NORMAL', add(normals, 'VEC3')).setAttribute('TEXCOORD_0', add(Float32Array.from(uv), 'VEC2'))
const body = doc.createNode('quiver_body').setMesh(doc.createMesh('quiver_body').addPrimitive(primitive))
doc.createScene().addChild(doc.createNode('quiver').addChild(body))
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(file, doc)
console.log(file, index.length / 3, 'triangles', Math.round((await stat(file)).size / 1024), 'KB')
