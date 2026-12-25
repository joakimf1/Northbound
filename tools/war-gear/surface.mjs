// Pictures for the war gear (build.mjs). A surface is told place by place:
// its colour, how high it stands in metres, how rough and how metallic it is.
// The relief becomes a normal map with true slopes, stored as steep as eight
// bits can use and made shallow again by the material's scale. CC0 scans from Poly Haven
// (wood and leather) are read from a temporary folder, as in
// tools/item-pictures.mjs, and only what is made of them is shipped.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { threadId } from 'node:worker_threads'
import sharp from 'sharp'
import { clamp } from './mesh.mjs'

const mod = (x, n) => ((x % n) + n) % n
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth noise that meets itself at the edges of the picture: `cx` by `cy` bumps. */
export function bumps(u, v, cx, cy = cx, seed = 1) {
  const x = u * cx, y = v * cy, i = Math.floor(x), j = Math.floor(y)
  const a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b)
  const at = (k, l) => hash(mod(i + k, cx), mod(j + l, cy), seed)
  return (at(0, 0) * (1 - p) + at(1, 0) * p) * (1 - q) + (at(0, 1) * (1 - p) + at(1, 1) * p) * q
}
export function grain(u, v, cx, cy = cx, seed = 1, octaves = 4) {
  let sum = 0, size = 0.5, total = 0
  for (let o = 0; o < octaves; o++) {
    sum += size * bumps(u, v, cx << o, cy << o, seed + o * 17)
    total += size
    size /= 2
  }
  return sum / total
}
/** `f(u, v)` worked out `n` times each way and drawn out between: much faster where it changes slowly. */
export function soft(f, n = 256) {
  const all = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) all[j * n + i] = f(i / n, j / n)
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, a = (j % n) * n, b = ((j + 1) % n) * n, c = i % n, d = (i + 1) % n
    return (all[a + c] * (1 - p) + all[a + d] * p) * (1 - q) + (all[b + c] * (1 - p) + all[b + d] * p) * q
  }
}
const cache = join(tmpdir(), 'northbound-polyhaven')
let count = 0
async function fetched(path, url) {
  const file = join(cache, path)
  if (!existsSync(file)) {
    const answer = await fetch(url)
    if (!answer.ok) throw new Error(url + ': ' + answer.status)
    mkdirSync(dirname(file), { recursive: true })
    // Whole or not at all: another thread may be waiting for the same file.
    const part = `${file}.${process.pid}-${threadId}-${count++}`
    writeFileSync(part, Buffer.from(await answer.arrayBuffer()))
    renameSync(part, file)
  }
  return file
}
/** A scan as a function of u and v, which repeats: red, green and blue, 0 to 1. */
export async function scan(asset, map = 'Diffuse', size = 1024) {
  const about = JSON.parse(readFileSync(await fetched(asset + '.json', 'https://api.polyhaven.com/files/' + asset), 'utf8'))
  const file = await fetched(`${asset}/${map}.jpg`, about[map]['1k'].jpg.url)
  const { data } = await sharp(file).resize(size, size).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return (u, v) => {
    const x = mod(u, 1) * size - 0.5, y = mod(v, 1) * size - 0.5, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j
    const at = (k, l, c) => data[(mod(j + l, size) * size + mod(i + k, size)) * 3 + c]
    return [0, 1, 2].map((c) => ((at(0, 0, c) * (1 - p) + at(1, 0, c) * p) * (1 - q) + (at(0, 1, c) * (1 - p) + at(1, 1, c) * p) * q) / 255)
  }
}
export const light = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11

/** A drawing (SVG without its outer element) as light and dark, 0 to 1, as a function of u and v. */
export async function drawing(svg, [w, h] = [1024, 1024], box = `0 0 ${w} ${h}`, blur = 0) {
  let image = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}"><rect x="-9999" y="-9999" width="99999" height="99999" fill="#000"/>${svg}</svg>`)).removeAlpha().greyscale()
  if (blur) image = image.blur(blur)
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true }), step = info.channels
  return (u, v) => {
    const x = clamp(u * w - 0.5, 0, w - 1.001), y = clamp(v * h - 0.5, 0, h - 1.001), i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j
    const at = (k, l) => data[((j + l) * w + i + k) * step]
    return ((at(0, 0) * (1 - p) + at(1, 0) * p) * (1 - q) + (at(0, 1) * (1 - p) + at(1, 1) * p) * q) / 255
  }
}

/**
 * Draws a surface. `metres` is how large the picture is on the model. `at(u, v)`
 * gives { c: [r, g, b] 0–255, h: metres, r: rough, m: metal, a: 0–1 }.
 * Pictures that repeat take their slopes across the edge. `relief` makes the
 * slopes steeper or softer than they are, `shrink` draws the picture larger
 * than it is kept, `fine` keeps the relief so much smaller than the colour, and
 * `plain` leaves out the picture of rough and metal.
 */
export async function surface(name, { size: [w, h], metres: [mw, mh], repeats = true, relief = 1, quality = 82, shrink = 1, fine = 1, plain = false }, at) {
  const colour = Buffer.alloc(w * h * 4), high = new Float32Array(w * h), orm = Buffer.alloc(w * h * 3)
  let clear = false, metal = 0, rough = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, s = at((x + 0.5) / w, (y + 0.5) / h)
    for (let c = 0; c < 3; c++) colour[i * 4 + c] = clamp(s.c[c], 0, 255)
    colour[i * 4 + 3] = clamp((s.a ?? 1) * 255, 0, 255)
    clear ||= s.a !== undefined && s.a < 1
    high[i] = s.h ?? 0
    orm[i * 3] = 255
    orm[i * 3 + 1] = clamp((s.r ?? 0.8) * 255, 0, 255)
    orm[i * 3 + 2] = clamp((s.m ?? 0) * 255, 0, 255)
    rough += s.r ?? 0.8
    metal += s.m ?? 0
  }
  const slopes = Buffer.alloc(w * h * 3), px = mw / w, py = mh / h, steep = new Float32Array(w * h * 2)
  const height = (x, y) => repeats ? high[mod(y, h) * w + mod(x, w)] : high[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    steep[(y * w + x) * 2] = -(height(x + 1, y) - height(x - 1, y)) / (2 * px)
    steep[(y * w + x) * 2 + 1] = (height(x, y + 1) - height(x, y - 1)) / (2 * py)
  }
  const most = Float32Array.from(steep, Math.abs).sort()[Math.floor(steep.length * 0.998)] || 1, more = clamp(1.1 / most, 0.5, 12)
  for (let j = 0; j < w * h; j++) {
    const nx = steep[j * 2] * more, ny = steep[j * 2 + 1] * more, l = 1 / Math.hypot(nx, ny, 1), i = j * 3
    slopes[i] = (nx * l * 0.5 + 0.5) * 255
    slopes[i + 1] = (ny * l * 0.5 + 0.5) * 255
    slopes[i + 2] = (l * 0.5 + 0.5) * 255
  }
  const raw = (data, channels) => sharp(data, { raw: { width: w, height: h, channels } })
  const kept = (image, by) => by === 1 ? image : image.resize(Math.round(w / by), Math.round(h / by))
  const flat = clear ? raw(colour, 4) : raw(colour, 4).removeAlpha()
  return {
    name, clear, rough: rough / (w * h), metal: metal / (w * h), deep: relief / more,
    colour: await kept(flat, shrink).webp({ quality, effort: 6, alphaQuality: 90 }).toBuffer(),
    normal: await kept(raw(slopes, 3), shrink * fine).webp({ quality: quality + 6, effort: 6, smartSubsample: true }).toBuffer(),
    orm: plain ? undefined : await kept(raw(orm, 3), shrink * 2).webp({ quality: 76, effort: 6 }).toBuffer(),
  }
}
