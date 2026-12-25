// Helmets, in the frame of the head bone as src/character/sockets.ts holds
// it: metres, y up, the face toward +z, and the brow about 0.125 up.
import { Model, PI, abs, add, clamp, cos, cross, dot, ease, exp, half, hypot, lerp, max, min, mul, noise, random, range, round, sin, sqrt, strip, sub, tau, unit } from './mesh.mjs'
import { beast, stitches } from './parts.mjs'

const centre = -0.018

/**
 * A skull: `wide`, `front` and `back` are its half sizes at the rim, `brow`,
 * `ear` and `nape` how high the rim is there and `tall` how far it goes above
 * the brow. `shape(h)` is what is left of the width at the height `h`, 0–1.
 * `at(angle, h, out)` is a place on it, 0 to the front and round by the left
 * ear, `out` metres off the surface.
 */
export function skull({ wide = 0.1, front = 0.106, back = 0.123, brow = 0.13, ear = 0.124, nape = 0.104, tall = 0.135, shape, swell = () => 0 }) {
  const rim = (a) => { const c = cos(a); return c > 0 ? lerp(ear, brow, c * c * (3 - 2 * c)) : lerp(ear, nape, c * c * (3 + 2 * c)) }
  const top = brow + tall
  const bare = (a, h) => {
    const r = shape(clamp(h)) , c = cos(a), y0 = rim(a), k = swell(a, h)
    // Below the rim it goes straight down.
    return [sin(a) * (wide * r + k), h < 0 ? y0 + h * tall : lerp(y0, top, h), centre + c * ((c > 0 ? front : back) * r + k)]
  }
  const normal = (a, h) => {
    const e = 0.004, g = clamp(h, e, 1 - e)
    return unit(cross(sub(bare(a + e, g), bare(a - e, g)), sub(bare(a, g + e), bare(a, g - e))))
  }
  // A picture laid from the top with the same scale both ways everywhere, so
  // there is no seam and nothing is drawn out: its distance from the middle.
  const steps = 240, spread = [0.0001]
  for (let i = steps - 1; i >= 0; i--) {
    const h = i / steps, g = (i + 1) / steps, r = max(0.004, (wide * (shape(h) + shape(g))) / 2)
    const s = hypot(wide * (shape(h) - shape(g)), tall / steps)
    spread.push(spread.at(-1) * exp(s / r))
  }
  spread.reverse()
  const wideAt = (h) => { const x = clamp(h) * steps, i = min(steps - 1, Math.floor(x)); return lerp(spread[i], spread[i + 1], x - i) }
  const scale = wide / wideAt(0.12)
  return {
    top, rim, of: { wide, front, back, tall, brow },
    at: (a, h, out = 0) => (out ? add(bare(a, h), normal(a, h), out) : bare(a, h)),
    normal,
    uv: (tile) => (a, h) => { const r = (wideAt(h) * scale) / tile; return [0.5 + sin(a) * r, 0.5 + cos(a) * r] },
  }
}

/** The bowl itself, from the rim up. `dents` are the marks of the hammer, in metres. */
export function bowl(model, material, s, { tile = 0.2, dents = 0, cols = 88, rows = 28, low = 0, tone } = {}) {
  const uv = s.uv(tile)
  return model.sheet(material, cols, rows, (u, v) => {
    // Closer together toward the top, where it bends most.
    const h = lerp(low, 1, 1 - (1 - v) ** 1.35), a = u * tau, p = s.at(a, h)
    return dents ? add(p, s.normal(a, h), (noise(p[0] * 95 + 40, p[1] * 95, p[2] * 95) - 0.5) * 2 * dents * ease(1 - h, 0.02, 0.2)) : p
  }, (u, v) => uv(u * tau, lerp(low, 1, 1 - (1 - v) ** 1.35)), { tone: tone && ((u, v, p) => tone(p, u * tau, v)) })
}

/** A band round the rim from `low` to `high` metres above it, `out` metres thick. */
export function brow(model, material, s, { low = -0.004, wide = 0.026, thick = 0.0022, n = 104, crown = 0.0004, uv = [6, 6], tone } = {}) {
  const tall = s.top - s.rim(0), mid = (low + wide / 2) / tall
  const line = range(n, (i) => s.at((i / n) * tau, mid, 0.0004)), out = range(n, (i) => s.normal((i / n) * tau, max(0, mid)))
  model.sweep(material, line, out, strip(wide, thick, { crown }), { closed: true, uv, tone })
  return (a, up = 0, off = 0) => {
    const h = mid + (up * wide) / tall
    return { at: s.at(a, h, thick + off), out: s.normal(a, max(0, h)) }
  }
}

/** A band over the bowl along the angle `a`, from `from` to `to` up it. */
export function rib(model, material, s, a, { from = 0.05, to = 1, wide = 0.016, thick = 0.0018, n = 30, uv = [6, 6], narrow = 1, crown = 0.0003 } = {}) {
  const hs = range(n, (i) => lerp(from, to, i / (n - 1)))
  model.sweep(material, hs.map((h) => s.at(a, h, 0.0004)), hs.map((h) => s.normal(a, h)), strip(wide, thick, { crown }), { uv, scale: (t) => [lerp(1, narrow, t), 1] })
  return (h, side = 0, off = 0) => ({ at: add(s.at(a, h, thick + off), unit([cos(a), 0, -sin(a)]), side), out: s.normal(a, h) })
}

/**
 * Where the hair of whoever wears it goes (src/character/tuck.ts): well inside
 * the skull `s`, from a little above the rim.
 */
function hair(s, { room = 0.01, up = 0.84, ...more } = {}) {
  const { wide, front, back, tall, brow } = s.of
  return { centre: [0, brow, centre], radii: { x: wide - room, up: tall * up, front: front - room - 0.003, back: back - room - 0.003 }, above: brow - 0.006, drop: brow - s.rim(PI) + 0.004, dropAt: back - 0.004, ...more }
}

/** Leather inside the rim and round its lower edge, `out` metres to the outer side. */
function lining(model, s, { deep = 0.034, low = -0.005, out = 0.0022 } = {}) {
  const tall = s.top - s.rim(0), rows = [[low, out], [low - 0.0016, out * 0.4], [low - 0.0012, -0.002], [low + 0.004, -0.0038], [low + deep * 0.5, -0.0052], [low + deep, -0.0072]]
  model.sheet('leather_dark', 72, rows.length - 1, (u, v) => { const [up, off] = rows[Math.round(v * (rows.length - 1))]; return s.at(u * tau, up / tall, off) }, (u, v) => [u * 2, v * 0.14], { flip: true })
}

/** The way out of a line that bends in the plane across `side`. */
const outward = (line, side) => line.map((_, i) => unit(cross(side, sub(line[min(line.length - 1, i + 1)], line[max(0, i - 1)]))))

/** Mail hung from the rim, `from` the front round by the back, down to `bottom(a)`. */
function curtain(m, s, { from = 0.95, bottom, flare = 0.02, folds = 22 }) {
  const place = (u, y, v) => {
    const a = lerp(from, tau - from, u), c = cos(a), wave = sin(a * folds) * 0.0028 * v + (noise(a * 9, y * 40) - 0.5) * 0.006 * v
    const { wide, front, back } = s.of, r = v * flare * (0.35 + 0.65 * max(0, -c)) - 0.0015 + wave
    return [sin(a) * (wide + r * (1 - 0.7 * max(0, c))), y, centre + c * ((c > 0 ? front : back) + r)]
  }
  const top = (u) => s.rim(lerp(from, tau - from, u)) + 0.003, low = (u) => { const a = lerp(from, tau - from, u); return bottom(a) - 0.0035 * sin(a * folds) + (noise(a * 5, 3) - 0.5) * 0.006 }
  const around = 0.0624, uv = (y0) => (u, v, p) => [(u * (tau - 2 * from) * 0.112) / around, (y0(u) - p[1]) / around]
  // The last rows are cut out link by link.
  const last = 0.0117, rows = 14
  m.sheet('mail', 132, rows, (u, v) => { const y0 = top(u), y1 = low(u) + last, y = lerp(y0, y1, v); return place(u, y, (y0 - y) / (y0 - low(u))) }, uv(top), { flip: true, tone: (u, v) => 1 - 0.12 * v })
  m.sheet('mail_edge', 132, 3, (u, v) => { const y0 = top(u), y1 = low(u), y = lerp(y1 + last, y1, v); return place(u, y, (y0 - y) / (y0 - y1)) }, uv(top), { flip: true, tone: 0.88 })
}

/**
 * The plain helmet of the late Viking Age: one piece of iron drawn up to a
 * point, a riveted brow band and a nose guard that widens downward.
 */
export function nasal() {
  const m = new Model('nasal-helmet')
  const s = skull({ tall: 0.162, brow: 0.131, ear: 0.123, nape: 0.106, wide: 0.1005, front: 0.1065, back: 0.1235, shape: (h) => max(0, cos((h * PI) / 2)) ** 0.8,
    // A soft ridge from the brow over the top to the nape.
    swell: (a, h) => 0.0042 * exp(-((((a + PI / 2) % PI) - PI / 2) ** 2) / 0.012) * ease(h, -0.05, 0.25) * ease(1 - h, 0, 0.12) })
  bowl(m, 'iron', s, { dents: 0.0005 })
  const band = brow(m, 'iron', s, { wide: 0.027, thick: 0.0021, tone: 0.86 })
  for (let i = 0; i < 26; i++) {
    const a = ((i + 0.5) / 26) * tau
    if (abs(((a + PI) % tau) - PI) < 0.2) continue
    const { at, out } = band(a, 0)
    m.rivet('iron', at, out, 0.0036)
  }
  // The nose guard, one with a plate riveted over the band.
  const front = band(0, 0, 0.0002).at, wide = (v) => 0.0108 + 0.0052 * ease(v, 0.55, 1) + 0.0075 * ease(0.3 - v, 0, 0.3)
  const nose = (u, v) => {
    const y = front[1] + 0.0155 - v * 0.096, w = (u * 2 - 1) * wide(v) * (v > 0.95 ? sqrt(max(0, 1 - ((v - 0.95) / 0.05) ** 2)) * 0.45 + 0.55 : 1)
    const down = max(0, front[1] - 0.012 - y)
    return [w, y - 0.002 * ease(v, 0.9, 1) * (1 - abs(u * 2 - 1)), front[2] + 0.0016 + down * 0.1 + down * down * 0.85 - w * w * 5.2 + 0.0024 * (1 - abs(u * 2 - 1) ** 1.5)]
  }
  m.sheet('iron', 14, 44, (u, v) => nose(u, v), (u, v) => [u * 0.18, v * 0.6], { flip: true, tone: 0.94 })
  m.sheet('iron', 14, 44, (u, v) => add(nose(u, v), [0, 0, -0.0026 - 0.0012 * (1 - abs(u * 2 - 1))]), (u, v) => [u * 0.18, v * 0.6], { tone: 0.8 })
  const edge = [...range(45, (i) => nose(0, i / 44)), ...range(13, (i) => nose((i + 1) / 14, 1)), ...range(45, (i) => nose(1, 1 - i / 44))]
  m.sweep('iron', edge.map((p) => add(p, [0, 0, -0.0013])), edge.map(() => [0, 0, 1]), round(0.0017, 7), { uv: [6, 6] })
  for (const [u, v] of [[0.2, 0.07], [0.8, 0.07], [0.5, 0.2]]) m.rivet('iron', add(nose(u, v), [0, 0, 0.0002]), unit([0, 0.1, 1]), 0.0034)
  lining(m, s)
  return { model: m, extras: { hairShell: hair(s, { up: 0.72 }) } }
}

/**
 * After the helmet from Gjermundbu: four plates under riveted bands, a guard
 * round the eyes and the nose, and mail from the temples round the neck.
 */
export function spectacle() {
  const m = new Model('spectacle-helmet')
  const s = skull({ tall: 0.128, brow: 0.133, ear: 0.124, nape: 0.108, wide: 0.1005, front: 0.107, back: 0.1235, shape: (h) => sqrt(max(0, 1 - h ** 2.15)),
    // Each plate bulges a little between the bands.
    swell: (a, h) => 0.0026 * abs(sin(2 * a)) ** 0.7 * ease(h, 0.05, 0.4) * ease(1 - h, 0, 0.2) })
  bowl(m, 'iron', s, { dents: 0.0005 })
  const band = brow(m, 'iron', s, { wide: 0.029, thick: 0.0024, tone: 0.88, low: -0.005 })
  for (let i = 0; i < 28; i++) {
    const a = ((i + 0.5) / 28) * tau, { at, out } = band(a, 0)
    m.rivet('iron', at, out, 0.0036)
  }
  for (const [n, a] of [0, PI / 2, PI, -PI / 2].entries()) {
    const on = rib(m, 'iron', s, a, { from: 0.13, to: 0.995, wide: 0.022, thick: 0.0019 + 0.0003 * (n % 2), narrow: 0.7, tone: 0.9 })
    for (const h of [0.27, 0.42, 0.57, 0.71, 0.83]) for (const side of [-1, 1]) { const { at, out } = on(h, side * 0.0068 * lerp(1, 0.75, h)); m.rivet('iron', at, out, 0.0027) }
  }
  // The plate that ties the bands, with a short knob.
  m.turned('iron', [0, s.top - 0.0006, centre], [0, 1, 0], [[0.0215, -0.0042], [0.0212, 0.0002], [0.019, 0.0028], [0.0125, 0.0046], [0.0088, 0.0066], [0.0074, 0.0105], [0.0066, 0.0175], [0.0042, 0.0222], [0, 0.0238]], 26, { tone: 0.95 })
  for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; m.rivet('iron', [sin(a) * 0.0165, s.top + 0.0026, centre + cos(a) * 0.0165], [sin(a) * 0.2, 1, cos(a) * 0.2], 0.0022) }

  // The guard of the eyes lies a finger's breadth before the face.
  const guard = (x, y, off = 0) => {
    const down = max(0, 0.12 - y), out = unit([12 * x, 0.1 + down * 1.6, 1])
    return { at: add([x, y, 0.0925 + down * 0.1 + down * down * 0.8 - x * x * 6 - abs(x) ** 3 * 18], out, off), out }
  }
  const [cx, cy, rx, ry] = [0.0332, 0.0915, 0.0312, 0.0243]
  // The plate from the band down to the rings.
  for (const flip of [false, true]) m.sheet('iron', 56, 4, (u, v) => {
    const x = lerp(-0.0655, 0.0655, u), e = (abs(x) - cx) / rx, low = abs(e) < 1 ? cy + ry * sqrt(1 - e * e) : cy
    return guard(x, lerp(0.1335, max(low, cy + 0.004), v), flip ? -0.0022 : 0.0003).at
  }, (u, v, p) => [p[0] * 5, p[1] * 5], { flip: !flip, tone: 0.92 })
  for (const side of [-1, 1]) {
    const ring = range(48, (i) => { const a = (i / 48) * tau; return guard(side * (cx + cos(a) * rx), cy + sin(a) * ry, 0) })
    m.sweep('iron', ring.map((p) => p.at), ring.map((p) => p.out), strip(0.0105, 0.0024, { crown: 0.0007, deep: 0.0028 }), { closed: true, uv: [5, 5], tone: 0.98, scale: (t) => [1 + 0.16 * max(0, sin(t * tau)), 1] })
    // Brows of bronze, notched like twisted wire.
    const arc = range(40, (i) => { const a = lerp(0.12, 2.92, i / 39); return guard(side * (cx + cos(a) * (rx + 0.0022)), cy + sin(a) * (ry + 0.0062), 0.0016) })
    m.sweep('brass', arc.map((p) => p.at), arc.map((p) => p.out), half(0.0036, 0.0036), { uv: [12, 12], scale: (t) => { const k = 0.35 + 0.65 * ease(sin(t * PI), 0, 0.5); return [k, k * (1 + 0.16 * sin(t * 190))] }, tone: (t) => 0.86 + 0.2 * sin(t * 190) })
    for (const a of [-0.25, 0.75, 2.35]) { const p = guard(side * (cx + cos(a) * rx), cy + sin(a) * ry, 0.0028); m.rivet('iron', p.at, p.out, 0.0021) }
  }
  const nose = (u, v, off) => { const y = lerp(0.1185, 0.0465, v), w = (u * 2 - 1) * (0.0088 - 0.002 * sin(v * PI) + 0.0052 * ease(v, 0.62, 1)) * (v > 0.93 ? 0.6 + 0.4 * sqrt(max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1); return guard(w, y, off + 0.0036 * (1 - abs(u * 2 - 1) ** 1.4)).at }
  m.sheet('iron', 12, 36, (u, v) => nose(u, v, 0.0018), (u, v, p) => [p[0] * 5, p[1] * 5], { flip: true })
  m.sheet('iron', 12, 36, (u, v) => nose(u, v, -0.0022), (u, v, p) => [p[0] * 5, p[1] * 5], { tone: 0.8 })
  const edge = [...range(37, (i) => nose(0, i / 36, 0)), ...range(11, (i) => nose((i + 1) / 12, 1, 0)), ...range(37, (i) => nose(1, 1 - i / 36, 0))]
  m.sweep('iron', edge, edge.map(() => [0, 0, 1]), round(0.0021, 7), { uv: [5, 5] })
  lining(m, s, { low: -0.006 })
  curtain(m, s, { from: 0.98, bottom: (a) => lerp(0.026, 0.034, max(0, -cos(a))) })
  return { model: m, extras: { hairShell: hair(s, { up: 0.86 }) } }
}

/**
 * A chieftain's heirloom, freely after the Swedish helmets from before the
 * Viking Age: a skull covered with pressed bronze, a crest that ends in
 * beasts, gilded brows, cheek guards and iron splints down the neck.
 */
export function crested() {
  const m = new Model('crested-helmet')
  const s = skull({ tall: 0.124, brow: 0.133, ear: 0.124, nape: 0.106, wide: 0.1005, front: 0.107, back: 0.1235, shape: (h) => sqrt(max(0, 1 - h ** 2.3)) })
  bowl(m, 'iron', s, { rows: 12, cols: 48 })
  const tall = s.top - s.rim(0)
  // Rows of foil between bronze strips, each with whole pictures round the head.
  const rows = [[0.19, 0.475, 4, 0.002, 0.498], [0.5, 0.735, 3, 0.502, 0.998]]
  for (const [h0, h1, times, v0, v1] of rows) m.sheet('foil', 80, 5, (u, v) => s.at(u * tau, lerp(h0, h1, v), 0.0012), (u, v) => [u * times + 0.12, lerp(v1, v0, v)])
  m.sheet('foil', 56, 4, (u, v) => s.at(u * tau, lerp(0.755, 0.95, v), 0.0012), (u, v) => [u * 2, lerp(0.998, 0.502, v)])
  const band = brow(m, 'brass', s, { wide: 0.03, thick: 0.0024, low: -0.005, crown: 0.0006, tone: 0.94 })
  for (const h of [0.487, 0.745]) {
    const line = range(64, (i) => s.at((i / 64) * tau, h, 0.0008)), out = range(64, (i) => s.normal((i / 64) * tau, h))
    m.sweep('brass', line, out, strip(0.0085, 0.0019, { crown: 0.0004 }), { closed: true, uv: [12, 12] })
    for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * tau; if (abs(sin(a)) > 0.12) m.rivet('brass', s.at(a, h, 0.0026), s.normal(a, h), 0.0021, 0.0013, { sides: 6 }) }
  }
  for (const a of [0.9, 1.72, 2.5]) for (const side of [-1, 1]) {
    const on = rib(m, 'brass', s, a * side, { from: 0.16, to: 0.97, wide: 0.0098, thick: 0.0022, narrow: 0.62, n: 18, uv: [12, 12] })
    for (const h of [0.27, 0.34, 0.41, 0.56, 0.62, 0.68, 0.82]) { const { at, out } = on(h); m.rivet('brass', at, out, 0.002, 0.0012, { sides: 6 }) }
  }
  // Two cords along the brow band.
  for (const up of [-0.4, 0.4]) {
    const line = range(200, (i) => band((i / 200) * tau, up, -0.0002).at), out = range(200, (i) => band((i / 200) * tau, up).out)
    m.sweep('brass', line, out, half(0.0017, 0.0017, 4), { closed: true, uv: [12, 12], scale: (t) => [1, 1 + 0.35 * sin(t * tau * 100)], tone: (t) => 0.85 + 0.25 * sin(t * tau * 100) })
  }
  // The crest, from the brow over the top to the nape.
  const arc = range(72, (i) => { const t = (i / 71) * 2 - 1; return s.at(t < 0 ? 0 : PI, cos(abs(t) * 1.499) ** (2 / 2.3), 0.0008) })
  const up = outward(arc, [1, 0, 0])
  m.sweep('brass', arc, up, [[-0.0112, -0.001], [-0.0112, 0.0014], [-0.0084, 0.0024], [-0.0074, 0.0078], [-0.0052, 0.0122], [-0.002, 0.0146], [0.002, 0.0146], [0.0052, 0.0122], [0.0074, 0.0078], [0.0084, 0.0024], [0.0112, 0.0014], [0.0112, -0.001]], { uv: [10, 10], scale: (t) => { const k = lerp(0.78, 1, ease(min(t, 1 - t), 0, 0.12)); return [k, k * (1 + 0.035 * sin(t * 360))] }, tone: (t, w) => 0.93 + 0.13 * sin(t * 360) * (w > 0.2 && w < 0.8 ? 1 : 0) })
  const brow0 = band(0, 0.1, 0.001), nape = band(PI, 0.35, 0.001)
  beast(m, add(brow0.at, [0, 0.006, 0.0005]), [0, -1, 0.12], brow0.out, 0.0118)
  beast(m, nape.at, [0, -1, 0], nape.out, 0.0098)

  // Gilded brows from the nose to the temples, each ending in a beast.
  const face = (a, y) => { const c = cos(a); return { at: [sin(a) * 0.1052, y, centre + c * 0.1118], out: unit([sin(a) / 0.1052, 0.05, c / 0.1118]) } }
  for (const side of [-1, 1]) {
    const line = range(44, (i) => { const t = i / 43; return face(side * lerp(0.085, 1.12, t), 0.1235 + 0.0115 * sin(min(1, t * 1.28) * PI * 0.92) - 0.006 * ease(t, 0.6, 1)) })
    m.sweep('brass', line.map((p) => p.at), line.map((p) => p.out), half(0.0062, 0.0056, 9), { uv: [12, 12], scale: (t) => [lerp(0.72, 1, sin(min(1, t * 1.4) * PI * 0.6)), 1 + 0.1 * sin(t * 170)], tone: (t) => 0.92 + 0.14 * sin(t * 170) })
    // Red stones along the lower edge.
    for (let i = 4; i < 38; i += 3) { const p = line[i]; m.turned('garnet', add(add(p.at, [0, -0.0052, 0]), p.out, 0.0006), p.out, [[0.0016, -0.0004], [0.0015, 0.0008], [0.0008, 0.0015], [0, 0.0016]], 9) }
    const tip = line[43]; beast(m, tip.at, sub(tip.at, line[38].at), tip.out, 0.0072, { ears: false })
  }
  // A short nose guard with a ridge.
  const nose = (u, v, off = 0) => {
    const y = lerp(0.124, 0.062, v), down = 0.124 - y, w = (u * 2 - 1) * (0.0066 + 0.0056 * ease(v, 0.35, 1)) * (v > 0.9 ? 0.55 + 0.45 * sqrt(max(0, 1 - ((v - 0.9) / 0.1) ** 2)) : 1)
    return [w, y, 0.0945 + down * 0.12 + down * down * 0.9 - w * w * 6 + off + 0.0034 * (1 - abs(u * 2 - 1) ** 1.4)]
  }
  m.sheet('brass', 12, 28, (u, v) => nose(u, v), (u, v) => [u * 0.3, v * 0.8], { flip: true })
  m.sheet('brass', 12, 28, (u, v) => nose(u, v, -0.003), (u, v) => [u * 0.3, v * 0.8], { tone: 0.7 })
  const edge = [...range(29, (i) => nose(0, i / 28, -0.0014)), ...range(11, (i) => nose((i + 1) / 12, 1, -0.0014)), ...range(29, (i) => nose(1, 1 - i / 28, -0.0014))]
  m.sweep('brass', edge, edge.map(() => [0, 0, 1]), round(0.0018, 7), { uv: [12, 12] })

  // Cheek guards: iron, edged and hinged with bronze.
  for (const side of [-1, 1]) {
    const cheek = (u, v, off = 0) => {
      const y = lerp(0.1205, -0.002, v), a = lerp(lerp(0.72, 0.6, ease(v, 0.1, 0.6)) + 0.42 * ease(v, 0.72, 1), lerp(1.36, 1.16, v) - 0.12 * ease(v, 0.7, 1), u)
      const wide = lerp(0.1015, 0.0865, ease(v, 0.05, 0.9)) + off, front = lerp(0.108, 0.104, v) + off
      return [side * sin(a) * wide, y + 0.006 * (u - 0.5) * v, centre + cos(a) * front]
    }
    for (const inside of [false, true]) m.sheet('iron', 12, 22, (u, v) => cheek(u, v, inside ? -0.0018 : 0), (u, v) => [u * 0.28 + 0.3, v * 0.62], { flip: (side > 0) !== inside, tone: inside ? 0.7 : 0.96 })
    const rim = [...range(23, (i) => cheek(0, i / 22, -0.0008)), ...range(11, (i) => cheek((i + 1) / 12, 1, -0.0008)), ...range(23, (i) => cheek(1, 1 - i / 22, -0.0008))]
    m.sweep('brass', rim, rim.map(([x, , z]) => unit([x, 0, z - centre])), strip(0.0062, 0.0022, { crown: 0.0006, deep: 0.0024 }), { uv: [12, 12] })
    // A panel of foil in the middle and the hinge above.
    m.sheet('foil', 12, 12, (u, v) => cheek(lerp(0.2, 0.8, u), lerp(0.22, 0.72, v), 0.0011), (u, v) => [0.063 + v * 0.375, lerp(0.545, 0.955, u)], { flip: side > 0 })
    for (const u of [0.28, 0.72]) {
      const p = cheek(u, 0.005, 0.0028), q = cheek(u + 0.2, 0.005, 0.0028), along = unit(sub(q, p)), pin = range(5, (i) => add(p, along, (i / 4 - 0.5) * 0.017))
      m.sweep('brass', pin, pin.map(([x, , z]) => unit([x, 0, z - centre])), round(0.0027, 9), { uv: [12, 12], caps: true })
    }
    for (const [u, v] of [[0.12, 0.1], [0.88, 0.1], [0.12, 0.85], [0.86, 0.85]]) { const p = cheek(u, v, 0.0006); m.rivet('brass', p, unit([p[0], 0, p[2] - centre]), 0.0026) }
  }
  // Splints down the neck, sewn to leather.
  const neck = (a, v, off = 0) => { const c = cos(a), out = 0.013 * v * v + off; return [sin(a) * (0.099 + out * 0.8), lerp(s.rim(a) + 0.002, lerp(0.034, 0.03, abs(c)), v), centre + c * (0.1225 + out)] }
  m.sheet('leather_dark', 40, 8, (u, v) => neck(lerp(PI - 1.42, PI + 1.42, u), lerp(0, 0.94, v), -0.0022), (u, v) => [u * 1.6, v * 0.5])
  for (let i = -4; i <= 4; i++) {
    const a = PI + i * 0.315, line = range(12, (j) => neck(a, j / 11, 0.0004 + 0.0006 * (i & 1))), out = line.map(() => [sin(a), 0.1, cos(a)])
    m.sweep('iron', line, out, strip(0.0272, 0.0017, { crown: 0.0016 }), { uv: [5, 5], caps: true, flip: false, scale: (t) => [t > 0.93 ? 0.86 : 1, 1], tone: (t) => 0.86 + 0.1 * noise(i * 7.3, t * 3) })
    for (const j of [1.6, 9.6]) for (const k of [-1, 1]) { const p = neck(a + k * 0.072, j / 11, 0.0026); m.rivet('brass', p, out[0], 0.0021, 0.0013, { sides: 6 }) }
  }
  lining(m, s, { low: -0.006 })
  return { model: m, extras: { hairShell: hair(s, { up: 0.86 }) } }
}

/** A hunter's cap: four pieces of leather sewn together, with flaps over the ears and laces to tie them. */
export function cap() {
  const m = new Model('leather-cap')
  const s = skull({ tall: 0.115, brow: 0.126, ear: 0.118, nape: 0.097, wide: 0.0985, front: 0.1035, back: 0.1215, shape: (h) => sqrt(max(0, 1 - h ** 2.2)),
    // The pieces fill out between the seams, and the leather sags a little.
    swell: (a, h) => 0.0034 * abs(sin(2 * a)) ** 0.55 * ease(h, 0, 0.3) * ease(1 - h, 0, 0.25) + (noise(sin(a) * 3 + 5, h * 5, cos(a) * 3 + 5) - 0.5) * 0.005 * ease(1 - h, 0, 0.2) })
  bowl(m, 'leather', s, { tile: 0.3 })
  // Seams: a raised strip with a line of stitches on both sides.
  for (const a of [0, PI / 2, PI, -PI / 2]) {
    const hs = range(26, (i) => lerp(0.12, 0.985, i / 25)), at = (side, off) => hs.map((h) => add(s.at(a, h, off), unit([cos(a), 0, -sin(a)]), side * lerp(1, 0.55, h)))
    m.sweep('leather', at(0, 0.0004), hs.map((h) => s.normal(a, h)), strip(0.0135, 0.0019, { crown: 0.0008 }), { uv: [4, 4], scale: (t) => [lerp(1, 0.6, t), 1], tone: 0.8 })
    for (const side of [-1, 1]) stitches(m, 'thread', at(side * 0.0042, 0.0021), hs.map((h) => s.normal(a, h)))
  }
  m.turned('leather', [0, s.top - 0.0008, centre], [0, 1, 0], [[0.0128, -0.001], [0.0126, 0.0022], [0.0098, 0.0042], [0.005, 0.0052], [0, 0.0054]], 20, { uv: 4, tone: 0.72 })
  const band = brow(m, 'leather', s, { wide: 0.031, thick: 0.0031, low: -0.006, crown: 0.0007, uv: [4, 4], tone: 0.74 })
  for (const up of [-0.34, 0.34]) stitches(m, 'thread', range(181, (i) => band((i / 180) * tau, up, 0.0001).at), range(181, (i) => band((i / 180) * tau, up).out))
  // Flaps over the ears.
  for (const side of [-1, 1]) {
    const shape = (v) => 0.42 * (v < 0.55 ? 1 - 0.18 * v : (1 - 0.18 * 0.55) * sqrt(max(0.012, 1 - ((v - 0.55) / 0.452) ** 2)))
    const flap = (u, v, off = 0) => {
      const a = 1.62 + (u - 0.5) * 2 * shape(v) + 0.05 * v, y = lerp(0.122, 0.034, v), out = 0.0036 - 0.013 * ease(v, 0.5, 1.05) + 0.002 * sin(v * PI) + (noise(u * 3 + 9, v * 4) - 0.5) * 0.004 + off
      return [side * sin(a) * (0.0985 + out), y, centre + cos(a) * (0.108 + out)]
    }
    for (const inside of [false, true]) m.sheet(inside ? 'leather_dark' : 'leather', 18, 20, (u, v) => flap(u, v, inside ? -0.0026 : 0), (u, v) => [u * 0.4 + 0.1, v * 0.36 + 0.2], { flip: (side > 0) !== inside, tone: inside ? 1 : 0.92 })
    const rim = [...range(21, (i) => flap(0, i / 20, -0.0011)), ...range(17, (i) => flap((i + 1) / 18, 1, -0.0011)), ...range(21, (i) => flap(1, 1 - i / 20, -0.0011))], way = rim.map(([x, , z]) => unit([x, 0, z - centre]))
    m.sweep('leather', rim, way, round(0.0022, 7), { uv: [4, 4], tone: 0.7 })
    stitches(m, 'thread', range(41, (i) => flap(0.1 + 0.8 * (0.5 - 0.5 * cos((i / 40) * PI)), 0.12 + 0.76 * sin((i / 40) * PI), 0.0003)), range(41, () => [side, 0, 0]))
    // A lace from its tip.
    const lace = range(22, (i) => { const t = i / 21, tip = flap(0.5, 0.95, 0.001); return add(tip, [side * (0.004 * sin(t * 3) - 0.02 * t), -0.058 * t, 0.012 * t + 0.004 * sin(t * 5)]) })
    m.sweep('leather', lace, lace.map(() => [side, 0, 0.2]), round(0.0017, 6), { uv: [4, 4], tone: 0.62, caps: true })
    m.turned('leather', flap(0.5, 0.93, 0.0004), [side, 0, 0.1], [[0.0034, 0], [0.0032, 0.0016], [0.0012, 0.0024], [0, 0.0025]], 10, { tone: 0.6 })
  }
  lining(m, s, { low: -0.0075, out: 0.003, deep: 0.03 })
  return { model: m, extras: { hairShell: hair(s, { room: 0.009, up: 0.9 }) }, grime: { all: [0.22, 0.17, 0.13] } }
}

/** A hood of mail, open round the face, that goes down inside the collar. */
export function coif() {
  const m = new Model('mail-coif')
  // How far the hood is from the middle of the head at each height: to the
  // sides, forward and back.
  const cut = [[-0.11, 0.06, 0.05, 0.088], [-0.085, 0.0605, 0.053, 0.088], [-0.06, 0.063, 0.061, 0.0885], [-0.038, 0.068, 0.0765, 0.0895], [-0.016, 0.0745, 0.0995, 0.0925], [0.008, 0.0805, 0.108, 0.0985], [0.035, 0.0865, 0.1085, 0.1065], [0.06, 0.092, 0.109, 0.116], [0.09, 0.0965, 0.1065, 0.124], [0.12, 0.0985, 0.1035, 0.1275], [0.15, 0.0975, 0.101, 0.1255], [0.18, 0.0925, 0.0935, 0.115], [0.205, 0.08, 0.079, 0.0965], [0.225, 0.059, 0.057, 0.069], [0.238, 0.034, 0.032, 0.038], [0.2435, 0.001, 0.001, 0.001]]
  const smooth = (k, y) => {
    let i = 1
    while (i < cut.length - 1 && cut[i][0] < y) i++
    const a = cut[max(0, i - 2)], b = cut[i - 1], c = cut[i], d = cut[min(cut.length - 1, i + 1)], t = clamp((y - b[0]) / (c[0] - b[0])), w = c[0] - b[0]
    const p = i > 1 ? ((c[k] - a[k]) / (c[0] - a[0])) * w : c[k] - b[k], q = i < cut.length - 1 ? ((d[k] - b[k]) / (d[0] - b[0])) * w : c[k] - b[k]
    return (2 * t ** 3 - 3 * t * t + 1) * b[k] + (t ** 3 - 2 * t * t + t) * p + (3 * t * t - 2 * t ** 3) * c[k] + (t ** 3 - t * t) * q
  }
  const place = (a, y, off = 0) => {
    const c = cos(a), low = ease(0.075 - y, 0, 0.09)
    // It sags in soft folds from the jaw to the neck.
    const fold = (noise(sin(a) * 3.4 + 7, y * 30 + 3 + 1.4 * abs(sin(a / 2)), c * 3.4 + 7) - 0.5) * 0.013 * low + 0.0024 * sin(a * 13 + y * 46) * low + (noise(sin(a) * 2 + 3, y * 14, c * 2 + 3) - 0.5) * 0.004 + off
    return [sin(a) * (smooth(1, y) + fold), y, centre + c * (smooth(c > 0 ? 2 : 3, y) + fold)]
  }
  // Below the brow it opens to both sides of the face and closes under the chin.
  const [middle, tall] = [0.058, 0.069], opens = (y) => { const e = (y - middle) / tall; return abs(e) >= 1 ? 0 : (0.7 - 0.05 * e) * (1 - abs(e) ** 2.7) ** 0.5 }
  const tile = 0.0624
  // Fewer links go round the crown, so that they stay as large as below.
  for (const [y0, y1, rows, cols, times] of [[0.2435, 0.224, 4, 40, 3], [0.224, 0.196, 5, 64, 6], [0.196, -0.11, 46, 104, 10]]) {
    const at = (v) => lerp(y0, y1, v)
    m.sheet('mail', cols, rows, (u, v) => { const y = at(v), o = opens(y); return place(lerp(o, tau - o, u), y) },
      (u, v) => { const y = at(v), o = opens(y); return [(lerp(o, tau - o, u) / tau) * times, (y0 > 0.2 ? smooth(1, y) : (0.196 - y) + 0.03) / tile] }, { flip: true, tone: (u, v, p) => lerp(0.8, 1, ease(p[1], -0.06, 0.02)) })
  }
  m.sheet('mail', 64, 26, (u, v) => { const y = lerp(0.23, -0.1, v), o = opens(y); return place(lerp(o, tau - o, u), y, -0.0026) }, (u, v) => [u * 10, (v * 0.33) / tile], { tone: 0.55 })
  // The edge round the face is bound in leather.
  const hole = range(64, (i) => { const t = (i / 64) * tau, y = middle + tall * 0.995 * cos(t), o = opens(y); return place(sin(t) < 0 ? -o : o, y, -0.001) })
  m.sweep('leather', hole, hole.map(([x, , z]) => unit([x, 0, z - centre])), round(0.0029, 7), { closed: true, uv: [4, 4], tone: 0.62 })
  return { model: m, extras: { hairShell: { centre: [0, 0.112, centre], radii: { x: 0.086, up: 0.12, front: 0.09, back: 0.113 }, above: 0.12, low: -0.02, behind: -0.005 } } }
}

/** A warm hat: a crown of red wool, a woven band and a brim of thick fur. */
export function furHat() {
  const m = new Model('fur-hat')
  const s = skull({ tall: 0.128, brow: 0.128, ear: 0.121, nape: 0.099, wide: 0.0995, front: 0.1045, back: 0.1225, shape: (h) => max(0, 1 - h ** 2.35) ** 0.52,
    swell: (a, h) => 0.003 * abs(sin(2 * a + 0.78)) ** 0.5 * ease(h, 0.1, 0.4) * ease(1 - h, 0, 0.3) + ((noise(sin(a) * 2.6 + 3, h * 4, cos(a) * 2.6 + 3) - 0.5) * 0.013 + (noise(sin(a) * 6 + 3, h * 9, cos(a) * 6 + 3) - 0.5) * 0.004) * ease(1 - h, 0, 0.25) * ease(h, 0, 0.3) })
  bowl(m, 'wool', s, { tile: 0.05, cols: 80, rows: 26 })
  for (const a of [PI / 4, (3 * PI) / 4, -PI / 4, (-3 * PI) / 4]) {
    const hs = range(26, (i) => lerp(0.2, 0.985, i / 25))
    m.sweep('wool', hs.map((h) => s.at(a, h, -0.0002)), hs.map((h) => s.normal(a, h)), half(0.0026, 0.0017, 6), { uv: [20, 20], tone: 0.72 })
    stitches(m, 'thread', hs.map((h) => add(s.at(a, h, 0.0004), unit([cos(a), 0, -sin(a)]), 0.0042)), hs.map((h) => s.normal(a, h)), { every: 0.006 })
  }
  m.turned('brass', [0, s.top - 0.001, centre], [0, 1, 0], [[0.0062, 0], [0.0064, 0.0022], [0.0052, 0.0054], [0.0028, 0.0074], [0, 0.008]], 16)
  // A woven band shows above the fur.
  const line = range(96, (i) => s.at((i / 96) * tau, 0.42, 0.0004)), way = range(96, (i) => s.normal((i / 96) * tau, 0.42))
  m.sweep('braid', line, way, strip(0.0165, 0.0016), { closed: true, uv: (t, w) => [t * 13, w] })
  // The fur is modelled lock by lock, as on the traveller's collar: rows of
  // thin curved points, each row over the roots of the next.
  const roll = random(12)
  m.sheet('fur', 72, 6, (u, v) => s.at(u * tau, lerp(-0.03, 0.37, v), 0.002 + 0.0125 * sin(v * PI) ** 0.6), (u, v) => [u * 12, 0.2 + 0.4 * v], { tone: 0.8 })
  const lock = (root, out, down, side, l, wide, lift, bend, tone, pick) => m.sheet('fur', 2, 4, (u, v) => {
    const w = (u * 2 - 1) * wide * (1 - v ** 2.2) * (0.8 + 0.9 * v * (1 - v)), ridge = wide * 0.7 * (1 - abs(u * 2 - 1)) * (1 - v)
    return add(add(add(root, down, l * v * (1 - 0.2 * lift * v)), side, w + bend * l * v * v), out, ridge + lift * l * (0.9 * v - 0.55 * v * v))
  }, (u, v) => [pick + (u - 0.5) * 0.1, lerp(0.14, 0.97, v)], { flip: true, tone: (u, v) => tone * lerp(0.74, 1.08, v ** 0.7) })
  const rows = 8
  for (let row = 0; row < rows; row++) for (let i = 0, n = 66; i < n; i++) {
    const t = row / (rows - 1), h = lerp(0.075, 0.34, t), size = lerp(0.022, 0.029, sin(t * PI)), lift = lerp(0.4, 0.72, t)
    const a = ((i + (row % 2) / 2 + (roll() - 0.5) * 0.9) / n) * tau, out = s.normal(a, h), side = unit([cos(a), 0, -sin(a)]), turn = (roll() - 0.5) * 1.2
    const down = unit(add(add([0, -1, 0], out, -dot([0, -1, 0], out)), side, turn))
    lock(s.at(a, h + (roll() - 0.5) * 0.045, 0.0115), out, down, side, size * (0.65 + 0.7 * roll()), 0.0034 + 0.0024 * roll(), lift * (0.6 + 0.8 * roll()), (roll() - 0.5) * 0.7, 0.8 + 0.3 * roll(), roll())
  }
  // The topmost stand up against the band.
  for (let i = 0; i < 80; i++) {
    const a = ((i + roll() * 0.8) / 80) * tau, out = s.normal(a, 0.35), side = unit([cos(a), 0, -sin(a)])
    lock(s.at(a, 0.33 + 0.02 * roll(), 0.0105), out, unit(add([0, 1, 0], side, (roll() - 0.5) * 1.5)), mul(side, -1), 0.018 * (0.6 + 0.6 * roll()), 0.003 + 0.002 * roll(), 0.75 + 0.45 * roll(), (roll() - 0.5) * 0.6, 0.8 + 0.25 * roll(), roll())
  }
  lining(m, s, { low: -0.004, out: 0.002, deep: 0.03 })
  return { model: m, extras: { hairShell: hair(s, { up: 0.88 }) }, grime: { all: [0.3, 0.22, 0.17] } }
}

export const all = { 'fur-hat': furHat, 'leather-cap': cap, 'mail-coif': coif, 'nasal-helmet': nasal, 'spectacle-helmet': spectacle, 'crested-helmet': crested }
