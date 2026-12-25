// The painted, bound and hairy sides of the shields. A picture shows the
// whole board: `u` runs along the planks (the shield's y, toward the fingers)
// and `v` across them (its z, along the grip), as on the round shield, so that
// the painted finishes of src/items/finishes.ts find their middle.
import { PI, abs, clamp, cos, ease, hypot, lerp, max, min, mix, random, range, sin, tau } from './mesh.mjs'
import { drawing, grain, light, scan, soft, surface } from './surface.mjs'

/** Which plank a place across the board belongs to, and how far it is from the nearest seam in metres. */
function planks(seams) {
  const edges = [-1, ...seams, 1]
  return (z) => {
    let i = 0
    while (edges[i + 1] < z) i++
    return { n: i, gap: min(z - edges[i], edges[i + 1] - z) }
  }
}

/** Cuts from blades: straight, thin at the ends. As an SVG, in a square 2 wide. */
const cuts = (seed, n, [short, long], within = 0.86) => {
  const roll = random(seed)
  return range(n, () => {
    const r = within * roll() ** 0.6, a = roll() * tau, x = r * cos(a), y = r * sin(a), t = roll() * PI, l = lerp(short, long, roll()) / 2, w = 0.004 + 0.009 * roll()
    const [dx, dy] = [cos(t) * l, sin(t) * l], [nx, ny] = [-sin(t) * w, cos(t) * w]
    return `<path d="M${x - dx} ${y - dy} Q${x + nx} ${y + ny} ${x + dx} ${y + dy} Q${x - nx} ${y - ny} ${x - dx} ${y - dy} z" fill="#fff"/>`
  }).join('')
}
const square = '-1 -1 2 2'

/**
 * Painted planks. `design(y, z, r, a)` picks a colour; `worn(r)` is how much of
 * the paint is gone; `wood(u, v)` is the bare wood and `tint` its colour.
 */
async function painted(name, { R, seams, wood, tint = [1, 1, 1], design, worn, marks, edge = [0.05, 0.62], gap = 0.0011, seed = 1, coat = 1, fresh = [172, 134, 88] }) {
  const size = 1024, at = planks(seams), hit = await drawing(marks, [size, size], square, 0.8), roll = random(seed)
  const shift = range(seams.length + 1, () => [roll(), roll(), 0.86 + 0.28 * roll()])
  const dirty = soft((u, v) => grain(u, v, 7, 7, seed + 40, 5)), fines = soft((u, v) => grain(u, v, 90, 90, seed + 50, 2), 512), streaks = soft((u, v) => grain(u, v, 9, 150, seed + 60, 2), 512), held = soft((u, v) => grain(u, v, 11, 26, seed + 70, 5), 512)
  return surface(name, { size: [size, size], metres: [2 * R, 2 * R], repeats: false, quality: 74, plain: true, fine: 2 }, (u, v) => {
    const y = (u * 2 - 1) * R, z = (v * 2 - 1) * R, r = hypot(y, z), a = Math.atan2(z, y), { n, gap: off } = at(z), [du, dv, tone] = shift[n]
    const bare = wood(z * 1.6 + dv * 7, y * 1.6 + du * 5).map((x, i) => x * 255 * tone * tint[i]), lit = light(bare) / 120
    const seam = 1 - ease(off, gap * 0.4, gap * 1.6), dirt = dirty(u, v), fine = fines(u, v), streak = streaks(u, v)
    // The paint goes first along the seams and the grain, at the rim and where it is struck.
    const holds = held(u, v) * 0.62 + streak * 0.38 + 0.1 * (dirt - 0.5) - 0.16 * ease(0.012 - off, 0, 0.012), cut = hit(u, v)
    const paint = ease(holds - worn(r / R), -0.012, 0.03) * (1 - ease(cut, 0.15, 0.6)) * (1 - seam)
    const c0 = design(y, z, r, a).map((x) => x * (0.72 + 0.28 * clamp(lit, 0.4, 1.5)) * (0.84 + 0.2 * dirt + 0.14 * (streak - 0.5)))
    let c = mix(mix(bare, bare.map((x) => x * 0.62), ease(dirt, 0.4, 0.75) * 0.7), c0, paint * coat)
    c = mix(c, fresh.map((x) => x * (0.8 + 0.4 * fine)), ease(cut, 0.35, 0.9) * 0.85)
    c = mix(c, [24, 18, 14], seam * 0.9)
    // Grime gathers round the boss and under the rim.
    const grime = max(ease(0.128 - r, 0, 0.03), ease(r, R - 0.03, R - 0.004)) * (0.5 + 0.4 * dirt)
    c = mix(c, c.map((x) => x * edge[1] * 0.6), grime)
    return { c, h: 0.00016 * lit + 0.0001 * paint + 0.00005 * fine - 0.0011 * seam - 0.0009 * cut, r: 0.86 - 0.12 * paint, m: 0 }
  })
}

/** Rows of seams across a board, `n` planks of uneven width. */
const seamed = (R, n, seed) => { const roll = random(seed); return range(n - 1, (i) => (-1 + (2 * (i + 1)) / n) * R * 0.99 + (roll() - 0.5) * (R / n) * 0.5) }

export const ship = { R: 0.45, seams: seamed(0.45, 7, 3), paints: [[196, 146, 50], [44, 40, 38], [208, 198, 174]] }
/** Black and yellow, the colours of the shields along the Gokstad ship, parted by a wave with a line of chalk. */
export async function ship_face() {
  const { R, seams, paints: [yellow, black] } = ship, oak = await scan('oak_veneer_01'), chalk = [208, 198, 174]
  return painted('ship_face', {
    R, seams, seed: 5, wood: oak, tint: [0.82, 0.72, 0.6], marks: cuts(21, 14, [0.05, 0.2]),
    design: (y, z, r, a) => {
      // Two half circles that meet in the middle, drawn by hand.
      const h = 0.0022 * sin(a * 7 + 1) + 0.0012 * sin(a * 17), p = y * 0.82 + z * 0.57, q = z * 0.82 - y * 0.57, s = q > 0 ? 1 : -1
      const bow = hypot(p, abs(q) - R / 2) - R / 2 + h, inside = bow < 0
      const off = p * s < 0 ? abs(bow) : min(r, hypot(p, abs(q) - R)), first = s > 0 ? p > 0 || inside : p > 0 && !inside
      return mix(first ? yellow : black, chalk, clamp(0.5 + (0.0056 - off) * 500) * 0.9)
    },
    worn: (t) => 0.29 + 0.15 * t ** 9,
  })
}

export const battered = { R: 0.41, seams: seamed(0.41, 6, 8), paints: [[62, 92, 112], [190, 184, 166], [118, 112, 104]] }
/** Quartered in blue and white, long ago. */
export async function battered_face() {
  const { R, seams, paints: [blue, white] } = battered, old = await scan('rough_wood')
  return painted('battered_face', {
    R, seams, seed: 9, wood: old, tint: [1.02, 0.95, 0.86], gap: 0.0019, coat: 0.86,
    marks: cuts(4, 20, [0.06, 0.36], 0.95), fresh: [134, 116, 92],
    design: (y, z, r, a) => {
      const b = a + 0.3 + 0.012 * sin(a * 19), q = sin(2 * b), ring = abs(r - 0.3) < 0.009 ? 1 : 0
      return mix(white, blue, ring ? clamp(0.5 - q * 60) : clamp(0.5 + q * r * 420))
    },
    worn: (t) => 0.475 + 0.1 * t ** 4,
  })
}

export const oaken = { R: 0.43, seams: seamed(0.43, 6, 14), paints: [[74, 50, 34]] }
/** Dark oiled oak with a knot burnt round it. */
export async function oaken_face() {
  const { R, seams } = oaken, size = 1024, oak = await scan('rough_wood'), at = planks(seams), roll = random(31), shift = range(seams.length + 1, () => [roll(), roll(), 0.85 + 0.3 * roll()])
  const knot = (k, w, tone) => `<path d="${range(241, (i) => { const a = (i / 240) * tau, r = 0.735 + 0.062 * cos(a * 12 + k * PI); return `${i ? 'L' : 'M'}${r * cos(a)} ${r * sin(a)}` }).join(' ')} z" fill="none" stroke="${tone}" stroke-width="${w}"/>`
  const cross = range(24, (i) => { const a = ((i + 0.5) / 24) * tau; return `<circle cx="${0.735 * cos(a)}" cy="${0.735 * sin(a)}" r="0.0001"/>` }).join('')
  const lines = await drawing(`${knot(0, 0.04, '#fff')}${knot(0, 0.022, '#000')}${knot(1, 0.05, '#000')}${knot(1, 0.04, '#fff')}${knot(1, 0.022, '#000')}${cross}${[0.655, 0.815].map((r) => `<circle r="${r}" fill="none" stroke="#fff" stroke-width="0.009"/>`).join('')}${range(12, (i) => `<circle cx="${0.735 * cos((i / 12) * tau)}" cy="${0.735 * sin((i / 12) * tau)}" r="0.013" fill="#fff"/>`).join('')}`, [size, size], square, 0.9)
  const hit = await drawing(cuts(12, 16, [0.05, 0.22]), [size, size], square, 0.8)
  const dirty = soft((u, v) => grain(u, v, 7, 7, 80, 5)), fines = soft((u, v) => grain(u, v, 80, 80, 81, 2), 512)
  return surface('oaken_face', { size: [size, size], metres: [2 * R, 2 * R], repeats: false, quality: 74, plain: true, fine: 2 }, (u, v) => {
    const y = (u * 2 - 1) * R, z = (v * 2 - 1) * R, r = hypot(y, z), { n, gap } = at(z), [du, dv, tone] = shift[n]
    const s = light(oak(z * 1.5 + dv * 7, y * 1.5 + du * 5)) / 0.36, seam = 1 - ease(gap, 0.0006, 0.002), dirt = dirty(u, v), fine = fines(u, v), burnt = lines(u, v), cut = hit(u, v)
    let c = mix([44, 28, 18], [112, 76, 50], clamp(s * 0.52 * tone + 0.12 * (dirt - 0.5)))
    c = mix(c, [20, 13, 9], burnt * 0.82)
    c = mix(c, [142, 102, 66], ease(cut, 0.35, 0.9) * 0.7)
    c = mix(c, [13, 9, 7], seam * 0.9)
    c = mix(c, c.map((x) => x * 0.45), max(ease(0.135 - r, 0, 0.03), ease(r, R - 0.035, R - 0.006)) * 0.8)
    return { c: c.map((x) => x * (0.92 + 0.16 * fine)), h: 0.0003 * s - 0.0008 * burnt - 0.0012 * seam - 0.0009 * cut, r: 0.68 + 0.14 * dirt, m: 0 }
  })
}

export const gilded = { R: 0.42, paints: [[122, 24, 20]] }
/** Red leather over the board, with tooled rings and a whirl of beasts' lines. */
export async function gilded_face() {
  const { R } = gilded, size = 1024, [skin, deep] = await Promise.all([scan('brown_leather'), scan('brown_leather', 'Displacement')])
  const ring = (r, w = 0.007) => `<circle r="${r}" fill="none" stroke="#fff" stroke-width="${w}"/>`
  const dots = (r, n, w) => range(n, (i) => `<circle cx="${r * cos((i / n) * tau)}" cy="${r * sin((i / n) * tau)}" r="${w}" fill="#fff"/>`).join('')
  // Two lines on both sides of each beast that is laid over them (shields.mjs).
  const spiral = range(4, (k) => [0, 1].map((j) => `<path d="${range(41, (i) => { const t = i / 40, a = (k / 4) * tau + 0.37 + j * 0.11 + t * 1.15, r = lerp(0.36, 0.83, t); return `${i ? 'L' : 'M'}${r * cos(a)} ${r * sin(a)}` }).join(' ')}" fill="none" stroke="#fff" stroke-width="0.006"/>`).join('')).join('')
  const waves = [0, 1].map((k) => `<path d="${range(289, (i) => { const a = (i / 288) * tau, r = 0.885 + 0.022 * cos(a * 24 + k * PI); return `${i ? 'L' : 'M'}${r * cos(a)} ${r * sin(a)}` }).join(' ')} z" fill="none" stroke="#fff" stroke-width="0.007"/>`).join('')
  const tool = await drawing(`${ring(0.32)}${ring(0.338, 0.004)}${dots(0.3, 60, 0.005)}${spiral}${ring(0.848)}${ring(0.922)}${waves}${dots(0.885, 24, 0.007)}`, [size, size], square, 1)
  const clouds = soft((u, v) => grain(u, v, 6, 6, 90, 5)), fines = soft((u, v) => grain(u, v, 70, 70, 91, 2), 512), scuffs = soft((u, v) => grain(u, v, 10, 10, 92, 5), 512)
  return surface('gilded_face', { size: [size, size], metres: [2 * R, 2 * R], repeats: false, quality: 74, plain: true, fine: 2 }, (u, v) => {
    const y = (u * 2 - 1) * R, z = (v * 2 - 1) * R, r = hypot(y, z), k = light(skin(y * 3.2, z * 3.2)) / 0.2, d = light(deep(y * 3.2, z * 3.2)), cloudy = clouds(u, v), fine = fines(u, v), scuff = ease(scuffs(u, v), 0.58, 0.76), pressed = tool(u, v)
    let c = [122, 24, 20].map((x) => x * (0.5 + 0.5 * k) * (0.76 + 0.46 * cloudy))
    c = mix(c, [158, 66, 48].map((x) => x * (0.7 + 0.4 * fine)), scuff * 0.4 * (1 - pressed))
    c = mix(c, [42, 9, 9], pressed * 0.8)
    c = mix(c, c.map((x) => x * 0.42), max(ease(0.14 - r, 0, 0.035), ease(r, R - 0.03, R - 0.004)) * 0.8)
    return { c, h: 0.0006 * d - 0.0009 * pressed + 0.0003 * cloudy, r: 0.62 + 0.16 * scuff, m: 0 }
  })
}

export const hide = { R: 0.31, paints: [[116, 62, 34], [204, 188, 164]] }
/** A cow's hide with the hair on, brown and white, the hair lying one way. */
export function hide_face() {
  const { R } = hide, size = 1024, roll = random(61), strands = new Float32Array(size * size).fill(0.5), high = new Float32Array(size * size)
  // The hair runs down the back and out over the rim.
  const stray = soft((u, v) => grain(u, v, 6, 6, 71, 3))
  const flow = (x, y) => { const p = x / size - 0.5, q = y / size - 0.5; return Math.atan2(q * 1.5 + 0.12 * sin(p * 9), 0.62 + p * 0.9) + (stray(((x / size) % 1 + 1) % 1, ((y / size) % 1 + 1) % 1) - 0.5) * 1.1 }
  for (let n = 0; n < 60000; n++) {
    let x = roll() * size, y = roll() * size
    const l = 12 + 26 * roll(), tone = roll(), up = roll(), wide = 0.7 + 0.7 * roll()
    for (let s = 0; s < l; s++) {
      const a = flow(x, y), t = s / l, w = wide * (1 - t * t)
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const px = Math.round(x) + i, py = Math.round(y) + j
        if (px < 0 || py < 0 || px >= size || py >= size) continue
        const cover = clamp(w + 0.5 - hypot(px - x, py - y)) * 0.8, k = py * size + px
        strands[k] = lerp(strands[k], tone, cover)
        high[k] = lerp(high[k], up * (1 - 0.6 * t), cover)
      }
      x += cos(a); y += sin(a)
    }
  }
  const patches = soft((u, v) => grain(u, v, 3, 4, 74, 5)), ragged = soft((u, v) => grain(u, v, 20, 40, 75, 3), 512), darks = soft((u, v) => grain(u, v, 5, 5, 76, 4)), tones = soft((u, v) => grain(u, v, 9, 9, 77, 3)), swell = soft((u, v) => grain(u, v, 5, 5, 78, 3))
  return surface('hide_face', { size: [size, size], metres: [2 * R, 2 * R], repeats: false, quality: 70, plain: true, fine: 2 }, (u, v) => {
    const y = (u * 2 - 1) * R, z = (v * 2 - 1) * R, r = hypot(y, z), k = Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size)), t = strands[k]
    // White patches with ragged edges, as the hair falls.
    const patch = patches(u, v) + 0.07 * (t - 0.5) + 0.05 * (ragged(u, v) - 0.5), white = ease(patch, 0.545, 0.58), dark = darks(u, v)
    let c = mix(mix([66, 34, 20], [138, 78, 44], dark), [214, 199, 176], white).map((x) => x * (0.6 + 0.62 * t) * (0.9 + 0.2 * tones(u, v)))
    c = mix(c, c.map((x) => x * 0.5), max(ease(0.125 - r, 0, 0.03), ease(r, R - 0.02, R)) * 0.7)
    return { c, h: 0.0007 * high[k] + 0.0012 * swell(u, v), r: 0.8, m: 0 }
  })
}

/** Bare planks for the backs, four in a picture. */
export async function planking() {
  const oak = await scan('oak_veneer_01'), metres = 0.46
  return surface('planking', { size: [512, 512], metres: [metres, metres], quality: 76, plain: true }, (u, v) => {
    const row = Math.floor(v * 4), off = min(v * 4 - row, row + 1 - v * 4) / 4 * metres, seam = 1 - ease(off, 0.0005, 0.0017), dirt = grain(u, v, 6, 6, 82, 5), streak = grain(u, v, 6, 128, 83, 3), fine = grain(u, v, 90, 90, 84, 2)
    const s = light(oak(v * 0.5 + row * 0.37, u * 0.5 + row * 0.19)) / 0.56, tone = [0.94, 1.05, 0.88, 1.02][row]
    let c = [158, 116, 76].map((x) => x * (0.42 + 0.58 * s) * tone * (0.76 + 0.36 * dirt + 0.2 * (streak - 0.5)))
    c = mix(c, [30, 20, 14], seam * 0.9)
    return { c: c.map((x) => x * (0.94 + 0.12 * fine)), h: 0.00016 * s + 0.0001 * streak - 0.001 * seam, r: 0.86, m: 0 }
  })
}
