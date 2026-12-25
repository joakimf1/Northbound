// Shields, in the frame of the round shield (tools/axe_shield_model.py): the
// face toward -x, y along the forearm toward the fingers and z along the bar
// that the fist closes round. Hand, bar and boss lie as there, so that every
// shield is held the same way (src/character/shield-grip.ts).
import { Model, PI, abs, add, cos, ease, half, hypot, lerp, max, min, noise, random, range, round, sin, strip, sub, tau, unit } from './mesh.mjs'
import * as faces from './faces.mjs'
import { beast } from './parts.mjs'

const height = 0.12, hole = 0.06

/** A round board: `at(r, a, off)` is a place `off` metres before its middle, and `out` the way it faces there. */
function board({ R, deep = 0.04, dish = 0.008, half: t = 0.0045, rim = () => 1 }) {
  const x = (r) => -(deep + dish * (1 - (r / R) ** 2))
  const out = (r, a) => { const s = (2 * dish * r) / (R * R); return unit([-1, s * cos(a), s * sin(a)]) }
  const at = (r, a, off = 0) => add([x(r), height + r * cos(a), r * sin(a)], out(r, a), off)
  return { R, t, x, out, at, edge: (a) => R * rim(a), side: (a) => [0, cos(a), sin(a)] }
}

/** Both sides of the board, as large as its rim. */
function wood(m, b, face, back, { sides = 72, rings = 9, tile = 0.46, worn = 1 } = {}) {
  const r = (a, v) => lerp(hole, b.edge(a), v ** 0.9)
  m.sheet(face, sides, rings, (u, v) => b.at(r(u * tau, v), u * tau, b.t), (u, v, p) => [(p[1] - height) / (2 * b.R) + 0.5, p[2] / (2 * b.R) + 0.5])
  m.sheet(back, sides, rings, (u, v) => b.at(r(u * tau, v), u * tau, -b.t), (u, v, p) => [(p[1] - height) / tile + 0.5, p[2] / tile + 0.5], { flip: true, tone: worn })
  m.sheet(back, sides, 1, (u, v) => b.at(b.edge(u * tau), u * tau, lerp(b.t, -b.t, v)), (u, v) => [u * 6, v * 0.03], { tone: 0.8 * worn })
  m.sheet(back, 40, 1, (u, v) => b.at(hole, u * tau, lerp(-b.t, b.t, v)), (u, v) => [u, v * 0.03], { tone: 0.6 })
}

/** What is folded over the rim, `wide` metres in on both sides, along the angles from `a0` to `a1`. */
function binding(m, material, b, { wide = 0.013, thick = 0.0022, a0 = 0, a1 = tau, n = 96, uv = [4, 4], tone, scale, lift = 0 } = {}) {
  const whole = abs(a1 - a0 - tau) < 1e-6, t = b.t + lift, w = t + thick
  const angles = range(whole ? n : n + 1, (i) => lerp(a0, a1, i / n))
  const section = [[-t, -wide], [-w, -wide + thick * 0.7], [-w, -thick * 0.5], [-t * 0.55, thick * 1.1], [t * 0.55, thick * 1.1], [w, -thick * 0.5], [w, -wide + thick * 0.7], [t, -wide]]
  m.sweep(material, angles.map((a) => b.at(b.edge(a), a, 0)), angles.map((a) => b.side(a)), section, { closed: whole, uv, tone, scale, caps: !whole })
}

/** The bowl over the fist, from the flange in to its top. */
function boss(m, material, b, profile, { sides = 48, rivets = 6, rivet = material, r = 0.0062, flange = 0.093, dent = 0, turn = 0.4, tone } = {}) {
  m.sheet(material, sides, profile.length - 1, (u, v) => {
    const [q, x] = profile[Math.round(v * (profile.length - 1))], a = u * tau
    const off = dent ? dent * (noise(cos(a) * q * 42 + 9, sin(a) * q * 42 + 9, x * 42) - 0.62) * ease(x, 0.06, 0.1) : 0
    return [-(x + off + deepest(b)), height + cos(a) * q, sin(a) * q]
  }, (u, v) => { const k = Math.round(v * (profile.length - 1)), [q, x] = profile[k]; return [0.5 + cos(u * tau) * (q + max(0, x - 0.05)) * 5, 0.5 + sin(u * tau) * (q + max(0, x - 0.05)) * 5] }, { flip: true, tone })
  // Hollow behind.
  m.sheet(material, 24, 6, (u, v) => { const p = profile[Math.min(profile.length - 1, Math.round(lerp(3, profile.length - 1, v)))], a = u * tau, r = p[0] > 0.02 ? p[0] - 0.0045 : p[0] * 0.6; return [-(min(p[1], 0.15) - 0.0045 + deepest(b)), height + cos(a) * r, sin(a) * r] }, (u, v) => [u, v], { tone: 0.35 })
  for (let i = 0; i < rivets; i++) {
    const a = turn + (i / rivets) * tau
    m.rivet(rivet, [-(profile[1][1] + 0.0004 + deepest(b)), height + cos(a) * flange, sin(a) * flange], [-1, 0, 0], r, r * 0.62, { sides: 12 })
  }
}
/** How much farther out than on the round shield the middle of the board is. */
const deepest = (b) => -b.x(0) - 0.048
const round_ = [[0.106, 0.0505], [0.105, 0.0552], [0.083, 0.0585], [0.0775, 0.0615], [0.0752, 0.068], [0.0735, 0.078], [0.069, 0.0925], [0.0605, 0.107], [0.047, 0.1195], [0.0285, 0.1275], [0.012, 0.1302], [0, 0.1305]]

/** The bar the fist closes round. It bends from the hand to the board and is riveted there. */
function grip(m, b, { wood: stuff, iron = 'shield_iron', L = b.R * 0.86, wrap = 'leather' } = {}) {
  const n = 34, zs = range(n + 1, (i) => lerp(-L, L, i / n))
  const shape = (z) => {
    const q = abs(z), out = ease(q, 0.055, 0.13), end = ease(q, 0.13, L), deep = 0.0125 - 0.005 * out - 0.003 * end, wide = 0.0145 + 0.0045 * out - 0.009 * end
    return { deep, wide, x: -0.0115 + (b.x(q) + b.t + deep - 0.0008 + 0.0115) * out }
  }
  m.sweep(stuff, zs.map((z) => [shape(z).x, height, z]), zs.map(() => [1, 0, 0]), round(1, 10), { uv: (t, w, l) => [l * 2.2, w * 0.13], caps: true, scale: (t) => { const s = shape(lerp(-L, L, t)); return [s.wide, s.deep] }, tone: 0.9 })
  if (wrap) m.sweep(wrap, range(13, (i) => [-0.0115, height, lerp(-0.05, 0.05, i / 12)]), range(13, () => [1, 0, 0]), round(1, 12), { uv: (t, w, l) => [l * 5, w * 0.4], scale: (t) => { const k = 1 + 0.03 * cos(t * 12 * tau); return [0.0158 * k, 0.0138 * k] }, tone: (t) => 0.86 + 0.14 * cos(t * 24 * tau) })
  for (const z of [-0.92, -0.47, 0.47, 0.92].map((k) => k * L)) { const s = shape(z); m.rivet(iron, [s.x + s.deep, height, z], [1, 0, 0], 0.0052, 0.003, { sides: 10 }) }
}

const told = (b, more) => ({ board: b.R, ...more })

/** Light and wide, of thin planks, with rawhide sewn over the edge: the shields that hung along the ships. */
export function ship() {
  const m = new Model('ship-shield'), b = board({ R: faces.ship.R, half: 0.0036 })
  wood(m, b, 'ship_face', 'shield_back', { sides: 84 })
  binding(m, 'rawhide', b, { wide: 0.017, thick: 0.002, n: 108, uv: [3, 4], tone: (t) => 0.9 + 0.16 * noise(t * 60, 4) })
  // The cord goes over the edge through holes in the board.
  const loops = 66
  for (let i = 0; i < loops; i++) {
    const a = ((i + 0.3 * noise(i * 3.1, 1)) / loops) * tau, r = b.R, f = b.t + 0.0021
    const line = [[r - 0.0128, f - 0.0016, 0], [r - 0.0112, f + 0.001, 0.0006], [r - 0.004, f + 0.0009, 0.003], [r + 0.0032, 0.0014, 0.0052], [r + 0.0032, -0.0014, 0.0062], [r - 0.004, -f - 0.0009, 0.0084], [r - 0.0112, -f - 0.001, 0.0108], [r - 0.0128, -f + 0.0016, 0.0114]]
    m.sweep('thread', line.map(([q, off, on]) => b.at(q, a + on / r, off)), line.map(([q, off], j) => unit(add(b.side(a), b.out(r, a), off * 260 * (j === 3 || j === 4 ? 0.2 : 1)))), half(0.0015, 0.0013, 4), { uv: [30, 30] })
  }
  boss(m, 'shield_iron', b, round_, { rivets: 6, dent: 0.0016 })
  grip(m, b, { wood: 'shield_back' })
  return { model: m, extras: told(b) }
}

/** Small and arched, of wicker under a cow's hide with the hair on. */
export function targe() {
  const m = new Model('hide-targe'), b = board({ R: faces.hide.R, dish: 0.034, half: 0.0062, rim: (a) => 1 + 0.007 * sin(a * 3 + 1) + 0.002 * sin(a * 7) })
  wood(m, b, 'hide_face', 'leather', { sides: 96, rings: 11, tile: 0.3 })
  // The hide is folded round the edge and laced to itself behind.
  const n = 100, fold = range(n, (i) => (i / n) * tau)
  m.sweep('hide_face', fold.map((a) => b.at(b.edge(a) - 0.0045, a, 0)), fold.map((a) => b.side(a)), range(9, (i) => { const p = -PI / 2 + (i / 8) * PI; return [sin(p) * 0.0086, cos(p) * 0.0086 - 0.001] }), { closed: true, uv: (t, w) => { const r = 0.478 + 0.018 * (1 - abs(w * 2 - 1)); return [0.5 + r * cos(t * tau), 0.5 + r * sin(t * tau)] }, tone: 0.86, scale: (t) => [1, 1 + 0.12 * sin(t * 90)] })
  const roll = random(9)
  m.sheet('hide_face', n, 3, (u, v) => { const a = u * tau, k = Math.floor(u * 20), inner = 0.04 + 0.018 * noise(k * 5.3, 2) + 0.007 * sin(u * 20 * tau); return b.at(b.edge(a) - 0.004 - inner * v, a, -b.t - 0.0034 + 0.0026 * v * v) }, (u, v) => { const r = 0.47 - 0.07 * v; return [0.5 + r * cos(u * tau), 0.5 + r * sin(u * tau)] }, { tone: 0.72 })
  const spokes = 20
  for (let i = 0; i < spokes; i++) {
    const a = ((i + 0.25) / spokes) * tau, c = ((i + 1.25) / spokes) * tau, q = b.R - 0.045 - 0.008 * roll()
    const line = range(9, (j) => { const t = j / 8; return b.at(lerp(q, q - 0.004, t) - 0.034 * sin(t * PI), lerp(a, c, t), -b.t - 0.0028 - 0.0016 * sin(t * PI)) })
    m.sweep('leather_dark', line, line.map(() => [1, 0, 0]), half(0.0021, 0.0018, 5), { uv: [8, 8] })
  }
  // Leather thongs hold the boss, and a ring of iron studs the board.
  boss(m, 'shield_iron', b, round_.map(([r, x]) => [r * (r > 0.08 ? 0.96 : 1), x]), { rivets: 5, dent: 0.0026, flange: 0.0905, r: 0.0072 })
  for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * tau; m.rivet('shield_iron', b.at(0.232, a, b.t), b.out(0.232, a), 0.0086, 0.0052, { sides: 14 }) }
  grip(m, b, { wood: 'shield_back', L: 0.255 })
  return { model: m, extras: told(b) }
}

/** An old shield that has done its service: cracked, notched and mended with iron. */
export function battered() {
  // Notches cut by blades: where, how wide and how deep.
  const bites = [[0.62, 0.034, 0.075], [1.55, 0.02, 0.04], [2.6, 0.05, 0.034], [3.75, 0.026, 0.09], [4.4, 0.018, 0.045], [5.35, 0.04, 0.03], [5.9, 0.02, 0.055]]
  const rim = (a) => 1 - bites.reduce((d, [at, wide, deep]) => max(d, deep * max(0, 1 - abs(((a - at + PI * 3) % tau) - PI) / wide) ** 0.8), 0) - 0.004 * noise(a * 6, 2)
  const m = new Model('battered-shield'), b = board({ R: faces.battered.R, rim, half: 0.0048 })
  wood(m, b, 'battered_face', 'shield_back', { sides: 200, rings: 6, worn: 0.74 })
  // What is left of the rawhide, held by nails.
  for (const [a0, a1] of [[0.74, 1.46], [1.64, 2.5], [2.78, 3.66], [4.5, 5.24], [6.02, 6.86]]) {
    binding(m, 'rawhide', b, { a0, a1, n: Math.round((a1 - a0) * 16), wide: 0.0145, thick: 0.0022, uv: [3, 4], tone: (t) => 0.72 + 0.2 * noise(t * 20 + a0 * 9, 4), scale: (t) => [1, 0.8 + 0.35 * noise(t * 13 + a0, 7)] })
    for (let i = 0; i <= 3; i++) { const a = lerp(a0 + 0.05, a1 - 0.05, i / 3); m.rivet('shield_iron', b.at(b.edge(a) - 0.0085, a, b.t + 0.0024), b.out(b.R, a), 0.0034, 0.0018, { sides: 8 }) }
  }
  // Iron staples across the seams that opened, and a plate over the worst.
  const plate = (y, z, turn, l, w, holes) => {
    const at = (s, off) => { const p = y + cos(turn) * s, q = z + sin(turn) * s; return b.at(hypot(p, q), Math.atan2(q, p), off) }
    const line = range(9, (i) => at((i / 8 - 0.5) * l, b.t + 0.0004)), out = line.map(() => [-1, 0, 0])
    m.sweep('shield_iron', line, out, strip(w, 0.0021, { crown: 0.0004 }), { uv: [5, 5], caps: true, scale: (t) => [1 + 0.35 * ease(abs(t * 2 - 1), 0.6, 0.9) - 0.5 * ease(abs(t * 2 - 1), 0.93, 1), 1], tone: 0.88 })
    for (const s of holes) m.rivet('shield_iron', at(s * l, b.t + 0.0024), [-1, 0, 0], 0.0042, 0.0026, { sides: 9 })
  }
  const [s1, s2, s3, s4] = [faces.battered.seams[0], faces.battered.seams[1], faces.battered.seams[3], faces.battered.seams[4]]
  plate(0.17, s1, PI / 2 + 0.05, 0.085, 0.019, [-0.38, 0.38])
  plate(-0.2, s2, PI / 2 - 0.08, 0.08, 0.017, [-0.38, 0.38])
  plate(-0.13, s4, PI / 2 + 0.1, 0.088, 0.02, [-0.38, 0.38])
  plate(0.21, s3 + 0.012, PI / 2 - 0.03, 0.12, 0.052, [-0.41, -0.2, 0.2, 0.41])
  // The boss has taken blows too.
  boss(m, 'shield_iron', b, round_, { rivets: 5, dent: 0.0075, turn: 0.1, tone: 0.86 })
  grip(m, b, { wood: 'shield_back' })
  // A plank nailed over the crack behind.
  const z0 = s3, patch = range(11, (i) => b.at(hypot(lerp(0.09, 0.33, i / 10), z0), Math.atan2(z0, lerp(0.09, 0.33, i / 10)), -b.t - 0.0002))
  m.sweep('shield_back', patch, patch.map(() => [1, 0, 0]), strip(0.05, 0.0075, { edge: 0.002 }), { uv: (t, w) => [t * 0.55, w * 0.11 + 0.3], caps: true, tone: 0.84 })
  for (const i of [1, 5, 9]) for (const k of [-1, 1]) m.rivet('shield_iron', add(patch[i], [0.0077, 0, k * 0.014]), [1, 0, 0], 0.0036, 0.002, { sides: 8 })
  return { model: m, extras: told(b) }
}

/** A chieftain's shield: red leather over the board, with gilded beasts and fittings. */
export function gilded() {
  const m = new Model('gilded-shield'), b = board({ R: faces.gilded.R, half: 0.0055 })
  wood(m, b, 'gilded_face', 'shield_back')
  binding(m, 'leather', b, { wide: 0.015, thick: 0.0021, tone: 0.62 })
  // Clasps round the rim.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * tau, w = 0.115
    binding(m, 'shield_brass', b, { a0: a - w, a1: a + w, n: 10, wide: 0.0245, thick: 0.0017, lift: 0.0023, uv: [12, 12], scale: (t) => [1, 0.72 + 0.28 * cos((t - 0.5) * tau * 2) ** 2] })
    for (const k of [-0.075, 0, 0.075]) m.rivet('shield_brass', b.at(b.R - 0.011, a + k, b.t + 0.0041), b.out(b.R, a), 0.0036, 0.0024, { sides: 9 })
  }
  // The boss: iron, banded with brass, a red stone on top.
  boss(m, 'shield_iron', b, round_, { rivets: 0 })
  const up = deepest(b), ring = (r, x, wide, thick, k = 0) => {
    const line = range(56, (i) => { const a = (i / 56) * tau; return [-(x + up), height + cos(a) * r, sin(a) * r] }), out = range(56, (i) => { const a = (i / 56) * tau; return unit([-1, k * cos(a), k * sin(a)]) })
    m.sweep('shield_brass', line, out, strip(wide, thick, { crown: 0.0008 }), { closed: true, uv: [12, 12] })
  }
  ring(0.0955, 0.0555, 0.02, 0.0022); ring(0.0752, 0.0675, 0.0095, 0.0024, 6)
  for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * tau; m.rivet('shield_brass', [-(0.0584 + up), height + cos(a) * 0.0955, sin(a) * 0.0955], [-1, 0, 0], 0.0055, 0.004, { sides: 12 }) }
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2, path = range(15, (j) => { const t = j / 14, k = t * (round_.length - 5) + 4, p = round_[Math.floor(min(k, round_.length - 1.001))], q = round_[Math.floor(min(k, round_.length - 1.001)) + 1], f = min(k, round_.length - 1.001) % 1; const r = lerp(p[0], q[0], f), x = lerp(p[1], q[1], f); return [-(x + up + 0.0003), height + cos(a) * r, sin(a) * r] })
    m.sweep('shield_brass', path, path.map((p, j) => { const t = j / 14; return unit([-(0.15 + t), cos(a) * (1.1 - t), sin(a) * (1.1 - t)]) }), strip(0.0115, 0.0017, { crown: 0.0007 }), { uv: [12, 12], scale: (t) => [lerp(1.15, 0.7, t), 1] })
  }
  const top = 0.1305 + up
  m.turned('shield_brass', [-(top - 0.0015), height, 0], [-1, 0, 0], [[0.0215, -0.001], [0.0212, 0.0024], [0.0178, 0.0046], [0.0142, 0.0052], [0.0132, 0.0036]], 26)
  m.turned('garnet', [-(top + 0.0018), height, 0], [-1, 0, 0], [[0.0133, 0], [0.012, 0.0042], [0.0082, 0.0068], [0.0036, 0.008], [0, 0.0082]], 22)
  // Four beasts wind out from the boss, each with a tendril round its body.
  for (let i = 0; i < 4; i++) {
    const place = (t, off) => b.at(lerp(0.375, 0.775, t) * b.R + 0.006 * sin(t * tau * 1.5), (i / 4) * tau + 0.425 + t * 1.1 + 0.05 * sin(t * tau * 1.5), b.t + off)
    const on = (t, aside = 0, off = 0) => { const p = place(t, off), way = unit(sub(place(t + 0.01, off), p)); return add(p, [0, -way[2], way[1]], aside) }
    const line = range(44, (j) => on(j / 43)), out = line.map(() => [-1, 0, 0]), body = (t) => 0.2 + 0.8 * ease(t, 0, 0.5) * (1 - 0.22 * ease(t, 0.72, 1))
    m.sweep('shield_brass', line, out, half(0.0098, 0.0068, 8), { uv: [12, 12], caps: true, scale: (t) => [body(t), body(t) * (1 + 0.09 * sin(t * 150))], tone: (t) => 0.92 + 0.14 * sin(t * 150) })
    beast(m, add(line[43], [-0.0004, 0, 0]), sub(line[43], line[41]), [-1, 0, 0], 0.0138, { brass: 'shield_brass' })
    for (const k of [-1, 1]) {
      const vine = range(66, (j) => { const t = j / 65, q = lerp(0.16, 0.86, t), s = k * sin(t * PI * 4) * 0.024 * ease(t, 0, 0.14) * (1 - 0.35 * t); return on(q, s, (1 - min(1, abs(s) / 0.0095)) * (0.0074 * body(q) + 0.0004 * k)) })
      m.sweep('shield_brass', vine, vine.map(() => [-1, 0, 0]), half(0.0027, 0.0026, 5), { uv: [12, 12], caps: true, scale: (t) => { const q = 0.55 + 0.45 * sin(min(1, t * 1.15) * PI); return [q, q] } })
    }
    // A roundel with a stone between them.
    const a = (i / 4) * tau + 0.68, c = b.at(0.262, a, b.t)
    m.turned('shield_brass', c, [-1, 0, 0], [[0.0212, -0.0006], [0.0208, 0.0022], [0.0186, 0.0036], [0.0158, 0.0022], [0.0138, 0.0022], [0.0122, 0.0042], [0.0102, 0.0048], [0.0092, 0.0032]], 30)
    m.turned('garnet', add(c, [-0.0026, 0, 0]), [-1, 0, 0], [[0.0094, 0], [0.0084, 0.0028], [0.0052, 0.0046], [0, 0.0052]], 18)
  }
  grip(m, b, { wood: 'shield_back', iron: 'shield_brass' })
  return { model: m, extras: told(b) }
}

/** Oak as dark as peat under straps of iron, with a point on the boss. Heavy. */
export function iron() {
  const m = new Model('iron-bound-shield'), b = board({ R: faces.oaken.R, half: 0.006 })
  wood(m, b, 'oaken_face', 'shield_back')
  binding(m, 'shield_iron', b, { wide: 0.021, thick: 0.0024, uv: [5, 5], tone: (t) => 0.86 + 0.12 * noise(t * 50, 3) })
  for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * tau; m.rivet('shield_iron', b.at(b.R - 0.012, a, b.t + 0.0024), b.out(b.R, a), 0.0044, 0.003, { sides: 10 }) }
  // Six straps from the boss to the rim, and a hoop that ties them.
  const hoop = 0.212, belt = range(72, (i) => (i / 72) * tau)
  m.sweep('shield_iron', belt.map((a) => b.at(hoop, a, b.t + 0.0002)), belt.map((a) => b.out(hoop, a)), strip(0.0185, 0.0022, { crown: 0.0005 }), { closed: true, uv: [5, 5], tone: 0.9 })
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * tau, line = range(16, (j) => b.at(lerp(0.09, b.R - 0.006, j / 15), a, b.t + 0.0006 + 0.0022 * exp2((lerp(0.09, b.R - 0.006, j / 15) - hoop) / 0.013)))
    m.sweep('shield_iron', line, line.map(() => b.out(hoop, a)), strip(0.0235, 0.0024, { crown: 0.0009 }), { uv: [5, 5], tone: 0.95, scale: (t) => [1 + 0.5 * ease(t, 0.86, 1), 1] })
    for (const r of [0.132, 0.17, hoop, 0.262, 0.312, 0.362]) {
      const lift = b.t + 0.0036 + (r === hoop ? 0.0024 : 0), big = r === hoop
      m.rivet('shield_iron', b.at(r, a, lift), b.out(r, a), big ? 0.0088 : 0.005, big ? 0.0066 : 0.0034, { sides: big ? 14 : 10 })
    }
    // A square-headed nail between the straps.
    const c = a + PI / 6
    m.turned('shield_iron', b.at(hoop, c, b.t + 0.0022), b.out(hoop, c), [[0.0098, -0.0006], [0.0096, 0.0018], [0.0052, 0.0058], [0, 0.0068]], 4, { start: c + PI / 4 })
  }
  const spire = [[0.114, 0.0515], [0.113, 0.057], [0.086, 0.0605], [0.0805, 0.0645], [0.078, 0.073], [0.0745, 0.0865], [0.0665, 0.1035], [0.0545, 0.12], [0.0395, 0.1345], [0.0255, 0.1455], [0.0165, 0.1545], [0.0132, 0.159], [0.0152, 0.162], [0.0132, 0.1655], [0.0085, 0.1715], [0.0055, 0.186], [0.0024, 0.2], [0, 0.2045]]
  boss(m, 'shield_iron', b, spire, { rivets: 8, flange: 0.0985, r: 0.0072, turn: 0 })
  grip(m, b, { wood: 'shield_back' })
  return { model: m, extras: told(b) }
}
const exp2 = (x) => Math.exp(-x * x)

export const all = { 'hide-targe': targe, 'ship-shield': ship, 'battered-shield': battered, 'gilded-shield': gilded, 'iron-bound-shield': iron }
