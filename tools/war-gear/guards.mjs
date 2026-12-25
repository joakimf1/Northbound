// Guards for forearms and shins, worn over the sleeves and the leg wraps. The
// left one is made here, in metres in the frame of its bone: y runs from the
// elbow or the knee toward the hand or the foot. On the left forearm +z is the
// back of the arm and +x the side of the thumb; on the left shin -z is the
// front and +x the outer side. The right one is its mirror image.
import { Model, PI, abs, add, cos, ease, half, lerp, min, noise, range, round, sin, strip, tau, unit } from './mesh.mjs'
import { stitches } from './parts.mjs'

/**
 * A tube whose `rows` are [y, middle x, middle z, half width, half depth].
 * `at(a, y, off)` is a place on it, `a` from `front` round by +x.
 */
function limb(rows, front) {
  const row = (y) => {
    let i = 1
    while (i < rows.length - 1 && rows[i][0] < y) i++
    const [p, q] = [rows[i - 1], rows[i]], t = (y - p[0]) / (q[0] - p[0]), s = min(1, Math.max(0, t))
    return p.map((v, k) => lerp(v, q[k], s * s * (3 - 2 * s) * 0.4 + s * 0.6))
  }
  const at = (a, y, off = 0) => { const [, x, z, w, d] = row(y); return [x + sin(a) * (w + off), y, z + front * cos(a) * (d + off)] }
  const out = (a, y = 0.17) => { const [, , , w, d] = row(y); return unit([sin(a) / w, 0, (front * cos(a)) / d]) }
  return { row, at, out }
}

const arm = [[0.078, 0.013, 0.004, 0.0585, 0.056], [0.1, 0.012, 0.004, 0.0565, 0.0535], [0.14, 0.009, 0.004, 0.0525, 0.0495], [0.19, 0.006, 0.003, 0.0465, 0.0435], [0.235, 0.003, 0.002, 0.041, 0.0385], [0.262, 0.001, 0.001, 0.0385, 0.0365], [0.274, 0, 0, 0.0395, 0.0375]]
const shin = [[0.03, -0.014, 0.042, 0.076, 0.069], [0.07, -0.014, 0.041, 0.077, 0.069], [0.12, -0.0135, 0.041, 0.0765, 0.0685], [0.17, -0.0125, 0.039, 0.07, 0.066], [0.22, -0.0095, 0.0365, 0.06, 0.0605], [0.265, -0.0105, 0.0295, 0.0525, 0.0545], [0.3, -0.009, 0.0235, 0.0475, 0.0495]]

/** What the sleeve or the wraps are drawn into (src/character/tuck.ts): the tube, `less` metres smaller, wide where they come out above it. */
const within = (rows, less, ...more) => [
  [rows[0][0] - 0.02, rows[0][1], rows[0][2], rows[0][3] + 0.014, rows[0][4] + 0.014],
  ...[...rows, ...more].map(([y, x, z, w, d]) => [y, x, z, w - less, d - less]),
].map((row) => row.map((v) => Math.round(v * 1e4) / 1e4))
/** The cuff comes out as narrow as the end of the bracer. */
const cuff = [0.31, 0, 0, 0.0395, 0.0375]

/** Leather round the tube from the angle `-reach` to `reach`, with a lining and a hem. `top(a)` and `end(a)` are where it begins and ends. */
function shell(m, tube, { reach, top, end, thick = 0.003, tone = 1, cols = 48, rows = 16, front = 1, stuff = 'leather' }) {
  const place = (u, v, off) => { const a = lerp(-reach, reach, u); return tube.at(a, lerp(top(a), end(a), v), off) }
  const uv = (u, v) => [u * 1.1 + 0.1, v * 0.66 + 0.1]
  m.sheet(stuff, cols, rows, (u, v) => place(u, v, thick), uv, { flip: front < 0, tone })
  m.sheet('leather_dark', cols, 6, (u, v) => place(u, v, 0), uv, { flip: front > 0 })
  const n = cols, hem = [...range(n + 1, (i) => [i / n, 0]), ...range(9, (i) => [1, (i + 1) / 10]), ...range(n + 1, (i) => [1 - i / n, 1]), ...range(9, (i) => [0, 1 - (i + 1) / 10])]
  m.sweep(stuff, hem.map(([u, v]) => place(u, v, thick * 0.5)), hem.map(([u]) => tube.out(lerp(-reach, reach, u))), round(thick * 0.72, 7), { closed: true, uv: [4, 4], tone: tone * 0.74 })
  return place
}

/** A strap once round the tube with a buckle at the angle `at`. */
function strap(m, tube, y, off, { wide = 0.0135, at = 2.3, tone = 0.62, n = 56 } = {}) {
  const line = range(n, (i) => { const a = (i / n) * tau, t = typeof off === 'function' ? off(a) : off; return tube.at(a, y, t) }), out = range(n, (i) => tube.out((i / n) * tau, y))
  m.sweep('leather', line, out, strip(wide, 0.0022, { crown: 0.0003 }), { closed: true, uv: [4, 4], tone })
  // The buckle: a frame, its tongue and the loose end tucked under.
  const o = tube.out(at, y), t0 = typeof off === 'function' ? off(at) : off, c = tube.at(at, y, t0 + 0.0026), way = unit([cos(at), 0, o[0] === 0 ? 0 : -o[0] * cos(at) / (o[2] || 1e-9)])
  const spot = (s, up, lift = 0) => add(add(add(c, way, s), [0, 1, 0], up), o, lift - s * s * 9)
  const [w, h] = [0.0105, wide * 0.74], frame = range(28, (i) => { const p = (i / 28) * tau, k = 1 / (abs(cos(p)) ** 5 + abs(sin(p)) ** 5) ** 0.2; return spot(cos(p) * k * w, sin(p) * k * h, 0.0008) })
  m.sweep('brass', frame, frame.map(() => o), round(0.0019, 7), { closed: true, uv: [12, 12] })
  const tongue = range(7, (i) => spot(lerp(-w, w * 1.04, i / 6), 0, 0.0016 + 0.0008 * sin((i / 6) * PI)))
  m.sweep('brass', tongue, tongue.map(() => o), half(0.0014, 0.0014, 5), { uv: [12, 12], caps: true })
  for (const s of [-0.019, -0.026]) m.rivet('brass', spot(s, 0, -0.0001), o, 0.0022, 0.0013, { sides: 7 })
}

/** Thick leather, laced along the inside of the arm, with a plait worked down the back of it. */
export function bracers() {
  const m = new Model('leather-bracers'), tube = limb(arm, 1), reach = PI - 0.24
  const top = (a) => 0.082 + 0.006 * cos(a * 2), end = () => 0.272
  shell(m, tube, { reach, top, end, thick: 0.0032 })
  for (const [y, off] of [[0.006, 1], [-0.007, -1]]) {
    const line = range(120, (i) => { const a = lerp(-reach + 0.1, reach - 0.1, i / 119); return tube.at(a, (off > 0 ? top(a) : end(a)) + y, 0.0033) })
    stitches(m, 'thread', line, range(120, (i) => tube.out(lerp(-reach + 0.1, reach - 0.1, i / 119))))
  }
  // Two strands that go over and under each other down the back of the arm.
  for (const k of [-1, 1]) {
    const strand = range(110, (i) => { const t = i / 109, y = lerp(0.102, 0.255, t), p = t * PI * 7; return tube.at((k * sin(p) * lerp(0.0165, 0.0115, t)) / tube.row(y)[3], y, 0.0032 + 0.0008 * k * cos(p) * (Math.floor(t * 7 + 0.5) % 2 ? 1 : -1)) })
    m.sweep('leather', strand, strand.map(() => [0, 0, 1]), half(0.0031, 0.0027, 6), { uv: [6, 6], caps: true, tone: 0.8 })
  }
  for (const s of [-1, 1]) {
    const line = range(26, (i) => { const y = lerp(0.1, 0.257, i / 25); return tube.at((s * lerp(0.0255, 0.0185, i / 25)) / tube.row(y)[3], y, 0.0031) })
    m.sweep('leather', line, line.map((p) => unit([p[0] * 8, 0, 1])), half(0.0016, 0.0014, 5), { uv: [6, 6], caps: true, tone: 0.7 })
    for (let i = 0; i < 8; i++) { const y = lerp(0.108, 0.25, i / 7), a = (s * lerp(0.0365, 0.027, i / 7)) / tube.row(y)[3]; m.rivet('brass', tube.at(a, y, 0.0032), tube.out(a, y), 0.0031, 0.0021, { sides: 9 }) }
  }
  // A tongue under the lacing, holes with rings, and the lace.
  m.sheet('leather_dark', 8, 10, (u, v) => tube.at(PI + (u - 0.5) * 0.75, lerp(0.09, 0.268, v), 0.0004), (u, v) => [u * 0.3, v * 0.6])
  const eye = (s, i, off = 0.0036) => tube.at(PI + s * 0.36, lerp(0.096, 0.262, i / 7), off)
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) m.turned('brass', eye(s, i), tube.out(PI + s * 0.36), [[0.0032, -0.0006], [0.003, 0.0009], [0.0022, 0.0012], [0.0015, 0.0002]], 10)
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
    const [p, q] = [eye(s, i), eye(-s, i + 1)], line = range(9, (j) => { const t = j / 8; return add(add(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], t), tube.out(PI), 0.0006 + sin(t * PI) * (0.0022 + 0.001 * (s > 0))) })
    m.sweep('leather', line, line.map(() => tube.out(PI)), round(0.00145, 6), { uv: [6, 6], tone: 1.25 })
  }
  // The ends hang from the last holes.
  for (const s of [-1, 1]) {
    const p = eye(s, 0), line = range(16, (j) => { const t = j / 15; return add(add(p, [s * -0.006 * t + 0.003 * sin(t * 5), 0.045 * t, -0.006 * t]), tube.out(PI), 0.0008) })
    m.sweep('leather', line, line.map(() => tube.out(PI)), round(0.0014, 6), { uv: [6, 6], tone: 1.2, caps: true })
  }
  return { model: m, pair: 0.075, extras: { tube: within(arm, 0.0035, cuff) } }
}

/** A splint along the tube at the angle `a`. */
function splint(m, tube, a, y0, y1, wide, off, { thick = 0.0019, crown = 0.0016, rivets = [0.055, 0.945], n = 16, tone = 1 } = {}) {
  const ys = range(n, (i) => lerp(y0, y1, i / (n - 1))), r0 = tube.row(y0)[3]
  const line = ys.map((y) => tube.at(a, y, off)), out = ys.map((y) => tube.out(a, y))
  m.sweep('iron', line, out, strip(wide, thick, { crown }), { uv: (t, w, l) => [l * 5 + a, w * wide * 5 + a * 0.7], caps: true, tone: (t) => tone * (0.9 + 0.12 * noise(a * 9, t * 4)),
    scale: (t) => [(tube.row(lerp(y0, y1, t))[3] / r0) * sqrtEnd(t), 1] })
  for (const t of rivets) { const y = lerp(y0, y1, t); m.rivet('brass', tube.at(a, y, off + thick + crown * 0.8), tube.out(a, y), 0.0031, 0.0021, { sides: 9 }) }
}
/** Rounded at both ends. */
const sqrtEnd = (t) => { const e = min(t, 1 - t); return e < 0.045 ? 0.55 + 0.45 * Math.sqrt(1 - (1 - e / 0.045) ** 2) : 1 }

/** Iron splints on leather, buckled on: the back of the arm behind a row of bars. */
export function splints() {
  const m = new Model('splinted-bracers'), tube = limb(arm, 1), reach = PI - 0.3
  shell(m, tube, { reach, top: (a) => 0.08 + 0.004 * cos(a * 2), end: () => 0.273, thick: 0.0026, tone: 0.6, cols: 40, rows: 10 })
  for (let i = -4; i <= 4; i++) splint(m, tube, i * 0.485, 0.0905 + 0.0035 * abs(i) * (abs(i) > 2 ? 1 : 0.4), 0.2635, 0.0225, 0.003)
  const over = (a) => 0.0034 + 0.003 * ease(reach - 0.62 - abs(((a + PI) % tau) - PI), -0.12, 0.12)
  strap(m, tube, 0.127, over, { at: PI - 0.12 })
  strap(m, tube, 0.222, over, { at: PI - 0.12, wide: 0.0125 })
  return { model: m, pair: 0.075, extras: { tube: within(arm, 0.0035, cuff) } }
}

/** Splints down the shin, the middle one with a ridge, buckled behind the calf. */
export function greaves() {
  const m = new Model('splinted-greaves'), tube = limb(shin, -1), reach = 1.92
  const top = (a) => 0.038 + 0.034 * (abs(a) / reach) ** 2, end = (a) => 0.298 - 0.03 * (abs(a) / reach) ** 2
  shell(m, tube, { reach, top, end, thick: 0.003, tone: 0.6, cols: 44, rows: 12, front: -1 })
  // A roll of leather under the knee.
  const roll = range(40, (i) => lerp(-reach + 0.06, reach - 0.06, i / 39))
  m.sweep('leather', roll.map((a) => tube.at(a, top(a) + 0.004, 0.0034)), roll.map((a) => tube.out(a, 0.05)), half(0.0062, 0.0052, 7), { uv: [4, 4], tone: 0.78 })
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.402, y0 = top(a) + 0.0155, y1 = end(a) - 0.0075
    if (i) splint(m, tube, a, y0, y1, 0.0265, 0.0032, { rivets: [0.04, 0.96], n: 18 })
    else splint(m, tube, a, y0 - 0.002, y1 + 0.002, 0.033, 0.0036, { thick: 0.0024, crown: 0.0062, rivets: [0.035, 0.965], n: 18 })
  }
  const over = (a) => 0.0014 + 0.0056 * ease(reach - abs(((a + PI) % tau) - PI), -0.1, 0.16) + 0.0052 * Math.exp(-((((a + PI) % tau) - PI) ** 2) / 0.012)
  for (const y of [0.095, 0.172, 0.248]) strap(m, tube, y, over, { at: 2.25, wide: 0.0155 })
  return { model: m, pair: 0.118, extras: { tube: within(shin, 0.0035) } }
}

export const all = { 'leather-bracers': bracers, 'splinted-bracers': splints, 'splinted-greaves': greaves }
