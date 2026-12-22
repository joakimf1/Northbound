// The stations above the smallholding (hunt-camp.ts says what they do): a
// rack of meat strips smoking over coals, a deer hide laced into its frame
// beside the scraping beam, and the hare snare on its bent birch. Metres,
// with y 0 at the middle of the station; `ground` gives the slope around it.
import { CatmullRomCurve3, Color, Vector3 } from 'three'
import { woodpile } from './cottage.ts'
import { palette, type Finish, type Joinery } from './joinery.ts'

type Ground = (x: number, z: number) => number
type V = Vector3
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const hemp = new Color(0xa98a58), mix = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), Math.min(1, Math.max(0, t)))

/**
 * A soft or bent thing along a curve: `radius` gives its half width and half
 * thickness at 0 to 1 along it, and at an angle round it.
 */
function drawn(j: Joinery, finish: Finish, through: readonly V[], rings: number, sides: number,
  radius: (t: number, angle: number) => readonly [number, number], color: (t: number, angle: number) => Color, across = v(1, 0, 0)) {
  const curve = new CatmullRomCurve3([...through], false, 'centripetal')
  const side = v(), up = v()
  const rows = Array.from({ length: rings + 1 }, (_, k) => {
    const t = k / rings, at = curve.getPoint(t), ahead = curve.getTangent(t)
    side.copy(across).addScaledVector(ahead, -across.dot(ahead)).normalize()
    up.crossVectors(ahead, side)
    return Array.from({ length: sides + 1 }, (_, i) => {
      const a = ((i % sides) / sides) * Math.PI * 2, [w, h] = radius(t, a)
      return at.clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(up, Math.sin(a) * h)
    })
  })
  j.sheet(finish, rows, (k, i) => color(k / rings, ((i % sides) / sides) * Math.PI * 2), true)
}
/** Twisted cord: two shades wind round it. */
function cord(j: Joinery, through: readonly V[], radius = 0.006, color = hemp, fine = 3) {
  if (j.plain) return
  const rings = Math.max(2, (through.length - 1) * fine)
  drawn(j, 'plain', through, rings, 5, () => [radius, radius], (t, a) => color.clone().multiplyScalar(0.72 + 0.28 * Math.sin(a + t * rings * 1.7)), Math.abs(through[1]!.x - through[0]!.x) > 0.8 * through[0]!.distanceTo(through[1]!) ? v(0, 1, 0) : v(1, 0, 0))
}
/** Turns of cord where two poles cross. */
function lashing(j: Joinery, at: V, radius: number, turns = 4) {
  if (j.plain) return
  for (const s of [-1, 1])
    cord(j, Array.from({ length: turns * 9 + 1 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2, h = (i / (turns * 9) - 0.5) * radius * 1.5
      return at.clone().add(v(Math.cos(a) * radius * 1.24 + s * h * 0.6, h + 0.5 * radius * Math.cos(a) * s, Math.sin(a) * radius * 1.24))
    }), 0.0055, j.tone(0xa98a58, 0.1), 1)
}
/** A peeled pole, set in the ground if it starts there. */
const pole = (j: Joinery, from: V, to: V, radius: number, color: number = palette.warm) =>
  j.log(from, to, radius, j.tone(color, 0.14), { sides: 10, joints: 7, crook: 0.13, groove: 0.12 })

/** A strip of lean meat hung over a rail: cut flat, curled and dark at the edges. */
function strip(j: Joinery, top: V, long: number, wide: number) {
  const seed = j.rng() * 20, twist = (j.rng() - 0.5) * 2.2, tone = j.rng()
  const lean = mix(0x3d1f17, 0x57301f, tone), dry = mix(0x1f120d, 0x2f1c14, tone), fat = new Color(0x9c7a57)
  const sway = v(0.02 * Math.cos(seed), 0, 0.02 * Math.sin(seed))
  const face = 0.9 * (j.rng() - 0.5)
  const rings = j.plain ? 2 : 11, sides = j.plain ? 4 : 8
  drawn(j, 'plain', [top, top.clone().add(v(0, -long * 0.33, 0)).addScaledVector(sway, 0.6), top.clone().add(v(0, -long * 0.7, 0)).addScaledVector(sway, -0.5), top.clone().add(v(0, -long, 0)).add(sway)],
    rings, sides,
    (t, a) => {
      // Torn rather than sawn: the two edges wander on their own.
      const edge = Math.cos(a) > 0 ? Math.sin(t * 11 + seed) + 0.6 * Math.sin(t * 23 + seed * 3) : Math.sin(t * 9 + seed * 2) + 0.6 * Math.sin(t * 27 + seed)
      const end = Math.sqrt(Math.min(1, (1 - t) / 0.16 + 0.06)), w = wide * (0.8 + 0.25 * Math.sin(Math.PI * t) + 0.14 * edge) * end
      return [w, 0.0062 * (1 + 0.35 * Math.sin(t * 13 + a * 2 + seed)) * end]
    },
    (t, a) => {
      const rim = Math.abs(Math.cos(a)) ** 6, grain = 0.5 + 0.5 * Math.sin(Math.cos(a) * 9 + 1.6 * Math.sin(t * 5 + seed))
      const c = lean.clone().multiplyScalar(0.8 + 0.4 * grain).lerp(dry, 0.8 * rim + 0.5 * t * t)
      return c.lerp(fat, 0.55 * Math.max(0, Math.sin(Math.cos(a) * 4 + t * 4 + seed)) ** 9 * (1 - rim))
    }, v(Math.cos(face + twist * 0.5), 0, Math.sin(face + twist * 0.5)))
}
/** A haunch hung by the hock: bone, sinew and a dark, dry rind. */
function haunch(j: Joinery, top: V, long: number, turn: number) {
  const seed = j.rng() * 9, rind = new Color(0x3a1c14), meat = new Color(0x6b2f20), fat = new Color(0xb39470), bone = new Color(0xcdbb98)
  cord(j, [top.clone().add(v(0, 0.05, 0)), top.clone().add(v(0.004, -0.02, 0)), top.clone().add(v(0, -0.09, 0))], 0.006)
  const hock = top.clone().add(v(0, -0.06, 0)), out = v(Math.cos(turn), 0, Math.sin(turn))
  const wide = [[0, 0.016], [0.1, 0.021], [0.2, 0.019], [0.34, 0.034], [0.5, 0.071], [0.7, 0.1], [0.86, 0.093], [0.96, 0.058], [1, 0.012]] as const
  const at = (t: number) => { const i = Math.max(1, wide.findIndex(([q]) => q >= t)), [a, x] = wide[i - 1]!, [b, y] = wide[i]!; const u = (t - a) / (b - a); return x + (y - x) * u * u * (3 - 2 * u) }
  drawn(j, 'plain', [hock, hock.clone().add(v(0, -long * 0.3, 0)).addScaledVector(out, 0.012), hock.clone().add(v(0, -long * 0.7, 0)).addScaledVector(out, 0.05), hock.clone().add(v(0, -long, 0)).addScaledVector(out, 0.03)],
    j.plain ? 6 : 26, j.plain ? 5 : 16, (t, a) => {
      const r = at(t) * (1 + 0.05 * Math.sin(a * 3 + t * 9 + seed))
      return [r, r * 0.68]
    }, (t, a) => {
      if (t < 0.17) return bone.clone().multiplyScalar(0.8 + 0.2 * Math.sin(a))
      const sinew = 0.5 + 0.5 * Math.sin(a * 2 + t * 5 + seed)
      return rind.clone().lerp(meat, 0.7 * sinew).lerp(fat, 0.6 * Math.max(0, Math.sin(a + seed)) ** 4 * Math.min(1, t * 1.4)).lerp(bone, Math.max(0, 0.3 - t) * 2)
    }, out)
}

/** The smoking rack: two pairs of crossed poles, three rails and a bed of coals. */
export function smokeRack(j: Joinery, ground: Ground) {
  const half = 0.98, top = 1.78
  const foot = (x: number, z: number) => v(x, ground(x, z) - 0.3, z)
  // The height follows the higher side of the slope, so the poles cross level.
  const at = (s: number, h: number, q: number) => v(s * half, h, q)
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) pole(j, foot(s * (half + 0.05) + q * 0.03, q * 0.62), at(s, top + 0.2, -q * 0.11).add(v(q * 0.045, 0, 0)), 0.04)
    lashing(j, at(s, top, 0), 0.075, 5)
    pole(j, at(s, 1.3, -0.33), at(s, 1.3, 0.33), 0.024, palette.pale)
    for (const q of [-1, 1]) lashing(j, at(s, 1.3, q * 0.21), 0.05, 3)
  }
  const rails = [[top + 0.075, 0], [1.345, -0.17], [1.345, 0.17]] as const
  for (const [h, q] of rails) pole(j, v(-half - 0.24, h, q), v(half + 0.2, h + 0.02, q + 0.02), q ? 0.021 : 0.034, q ? palette.pale : palette.warm)
  for (const [k, [h, q]] of rails.entries())
    for (let x = -half + 0.16; x < half - 0.1; x += (j.plain ? 0.3 : 0.085) + 0.07 * j.rng()) {
      // Room for the haunches between the strips.
      if ((k === 1 && Math.abs(x + 0.28) < 0.13) || (k === 0 && Math.abs(x - 0.42) < 0.12)) continue
      const long = (k ? 0.27 : 0.2) + 0.22 * j.rng() ** 1.5, r = k ? 0.024 : 0.037, wide = 0.026 + 0.022 * j.rng()
      // Each strip lies over its rail: a long side and a short one.
      strip(j, v(x, h + r, q + r * 0.7), long, wide)
      if (!j.plain) strip(j, v(x + 0.006, h + r, q - r * 0.7), long * (0.35 + 0.4 * j.rng()), wide * 0.95)
    }
  haunch(j, v(-0.28, rails[1][0], rails[1][1]), 0.56, 0.5)
  haunch(j, v(0.42, rails[0][0], rails[0][1]), 0.62, 2.4)
  // The fire is dug in: a bed kept level by stones along the lower side.
  const bed = 0.02
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.1 * j.rng(), x = Math.cos(a) * 0.56, z = Math.sin(a) * 0.47, low = ground(x, z)
    const wide = 0.24 + 0.08 * j.rng(), tone = j.rng() < 0.35 ? 0x4a443e : 0x6f6a62
    for (let y = Math.max(low + 0.03, bed + 0.03); y > low - 0.02; y -= 0.13) j.rock(x, y, z, wide, 0.17 + 0.05 * j.rng(), 0.21 + 0.05 * j.rng(), tone, -a)
    if (low > bed + 0.1) j.rock(x, low, z, wide, 0.18, 0.22, tone, -a)
  }
  const spokes = j.plain ? 8 : 22, rings = j.plain ? 2 : 6
  const ash = Array.from({ length: rings + 1 }, (_, k) => Array.from({ length: spokes + 1 }, (_, i) => {
    const a = ((i % spokes) / spokes) * Math.PI * 2, r = (k / rings) * 0.53
    return v(Math.cos(a) * r, bed + 0.055 * (1 - (k / rings) ** 2) + 0.008 * Math.sin(a * 5 + k * 2), Math.sin(a) * r * 0.86)
  }))
  j.sheet('sod', ash, (k) => mix(0x221c1a, 0x77716a, (k / rings) ** 2 * 0.8 + 0.2 * j.rng()), true)
  for (const [turn, x, z, y] of [[0.3, -0.1, 0.05, 0.11], [1.25, 0.12, -0.04, 0.12], [2.35, 0.02, 0.1, 0.17], [-0.35, 0.05, -0.13, 0.16]] as const) {
    const e = v(Math.cos(turn), 0.05, Math.sin(turn)).multiplyScalar(0.3 + 0.06 * j.rng()), at = v(x, bed + y, z)
    j.log(at.clone().sub(e), at.clone().add(e), 0.042 + 0.014 * j.rng(), j.tone(0x2a2220, 0.24), { sides: 9, joints: 5, crook: 0.16, groove: 0.1 })
  }
  // Green alder split for smoke, and the block it is split on.
  woodpile(j, 1.62, ground(1.62, 0.1) - 0.02, 0.1, 0.92, 4, Math.PI / 2)
  const [bx, bz] = [-1.55, 0.34], by = ground(bx, bz)
  j.log(v(bx, by - 0.12, bz), v(bx, by + 0.4, bz), 0.19, j.tone(0x70543a, 0.05), { sides: 18, joints: 3, crook: 0.05, groove: 0 })
  hatchet(j, v(bx - 0.03, by + 0.4, bz + 0.02))
}

/** A hatchet left standing in the block. */
function hatchet(j: Joinery, at: V) {
  if (j.plain) return
  const haft = [at.clone().add(v(0.02, 0.09, 0)), at.clone().add(v(0.2, 0.19, 0.03)), at.clone().add(v(0.4, 0.27, 0.05))]
  drawn(j, 'wood', haft, 10, 8, (t) => [0.012 + 0.004 * Math.max(0, t - 0.8) * 5, 0.018 + 0.006 * Math.max(0, t - 0.8) * 5], () => new Color(0x9a7347), v(0, 0, 1))
  const steel = new Color(0x4b4a48), edge = new Color(0x9b9a94), p = (x: number, y: number, z: number) => at.clone().add(v(x, y, z))
  for (const s of [-1, 1]) {
    j.face('plain', [p(-0.045, -0.03, 0), p(0.065, -0.012, 0), p(0.056, 0.035, s * 0.01), p(-0.022, 0.02, s * 0.01)], p(0, 0, -s), edge)
    j.face('plain', [p(-0.022, 0.02, s * 0.01), p(0.056, 0.035, s * 0.01), p(0.045, 0.135, s * 0.017), p(0.005, 0.12, s * 0.017)], p(0, 0.06, -s), steel)
  }
  j.face('plain', [p(0.005, 0.12, -0.017), p(0.045, 0.135, -0.017), p(0.045, 0.135, 0.017), p(0.005, 0.12, 0.017)], p(0, 0, 0), steel)
}

/** How far the stretched hide reaches at an angle: neck up, legs in the corners. */
function outline(a: number) {
  const c = Math.cos(a), s = Math.sin(a)
  const body = 1 / Math.hypot(c / 0.5, s / 0.66)
  const corner = (at: number, wide: number, long: number) => long * Math.exp(-((((a - at + Math.PI * 3) % (Math.PI * 2) - Math.PI) / wide) ** 2))
  return body + corner(0.86, 0.2, 0.17) + corner(Math.PI - 0.86, 0.2, 0.17) + corner(-0.86, 0.2, 0.19) + corner(Math.PI + 0.86, 0.2, 0.19) + corner(Math.PI / 2, 0.26, 0.1) + corner(-Math.PI / 2, 0.12, 0.09)
}

/** The tanning frame: a red deer's hide laced flesh side out, and the scraping beam. */
export function tanningFrame(j: Joinery, ground: Ground) {
  const wide = 0.86, low = 0.3, high = 2.0, middle = 1.14
  // The frame leans back on two props.
  const lean = (x: number, y: number, z = 0) => v(x, y, z - (y - low) * 0.13)
  for (const s of [-1, 1]) {
    const base = lean(s * wide, low)
    pole(j, v(base.x, ground(base.x, 0.03) - 0.3, 0.05), lean(s * wide, high + 0.24), 0.042)
    const back = lean(s * wide * 0.9, high - 0.24, -0.04)
    pole(j, v(back.x * 1.04, ground(back.x, -1.02) - 0.15, -1.02), back.clone().add(v(0, 0.12, 0.06)), 0.032, palette.grey)
    for (const y of [low + 0.02, high]) lashing(j, lean(s * wide, y, 0.02), 0.068, 5)
  }
  pole(j, lean(-wide - 0.2, low + 0.02, 0.055), lean(wide + 0.18, low, 0.055), 0.036)
  pole(j, lean(-wide - 0.17, high, 0.055), lean(wide + 0.22, high + 0.015, 0.055), 0.036)

  // Pulled out to a point at every lace and slack between them.
  const laces = 30, spokes = j.plain ? 20 : laces * 4, rings = j.plain ? 2 : 9
  const point = (a: number, r: number, z = 0) => {
    const pull = 1 - 0.055 * r ** 6 * (0.5 - 0.5 * Math.cos(a * laces))
    const d = outline(a) * r * pull
    return lean(Math.cos(a) * d, middle + Math.sin(a) * d, z + 0.02 + 0.016 * Math.sin(a * 3 + r * 4) * (1 - r) * r * 4 + 0.007 * r ** 5 * Math.cos(a * laces))
  }
  const rows = (z: number) => Array.from({ length: rings + 1 }, (_, k) =>
    Array.from({ length: spokes + 1 }, (_, i) => point(((i % spokes) / spokes) * Math.PI * 2 - Math.PI, Math.sqrt(k / rings), z)))
  const raw = new Color(0xc7a47c), scraped = new Color(0xd9c3a0), flesh = new Color(0x9a5a41), rim = new Color(0x6d4128), hair = new Color(0x6b4326), dun = new Color(0x9b7a55)
  j.sheet('cloth', rows(0), (k, i) => {
    const r = Math.sqrt(k / rings), a = (i / spokes) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r
    const veins = Math.max(0, Math.sin(x * 9 + 3 * Math.sin(y * 5))) ** 8
    const done = 0.5 + 0.5 * Math.sin(y * 4.2 + 1.4 * Math.sin(x * 3.1))
    return raw.clone().lerp(scraped, 0.75 * done * (1 - r ** 3)).lerp(flesh, 0.42 * (1 - done) * r + 0.16 * veins).lerp(rim, 0.75 * r ** 9).multiplyScalar(0.98 + 0.04 * j.rng())
  }, true, (p) => [p.x * 0.9, p.y * 0.9])
  j.sheet('cloth', rows(-0.016), (k, i) => {
    const x = Math.cos((i / spokes) * Math.PI * 2) * Math.sqrt(k / rings)
    return hair.clone().lerp(dun, Math.min(1, x * x * 1.6)).multiplyScalar(0.94 + 0.12 * j.rng())
  }, false, (p) => [p.x * 0.9, p.y * 0.9])
  if (!j.plain) {
    const inner = (a: number) => {
      const c = Math.cos(a), s = Math.sin(a), t = Math.min(wide / Math.abs(c), (s > 0 ? high - middle : middle - low) / Math.abs(s))
      return lean(c * t, middle + s * t, 0.05)
    }
    for (let i = 0; i < laces; i++) {
      const a = (i / laces) * Math.PI * 2 - Math.PI, b = ((i + 0.5) / laces) * Math.PI * 2 - Math.PI, c = ((i + 1) / laces) * Math.PI * 2 - Math.PI
      const hold = inner(b), out = hold.clone().sub(lean(0, middle, 0.05)).normalize()
      const over = hold.clone().addScaledVector(out, 0.035).add(v(0, 0, 0.045)), tone = j.tone(0xb39464, 0.12)
      cord(j, [point(a, 0.985, 0.004), hold.clone().add(v(0, 0, 0.036)), over], 0.0042, tone)
      cord(j, [point(c, 0.985, 0.004), hold.clone().add(v(0, 0, 0.03)), over], 0.0042, tone)
    }
  }

  // The scraping beam: a smooth half log on two legs, a wet skin over it.
  const bx = 1.62, foot = v(bx - 0.02, ground(bx, 0.55) + 0.05, 0.62), head = v(bx + 0.04, ground(bx, -0.5) + 0.62, -0.5)
  j.log(foot, head, 0.125, j.tone(0x9a7a55, 0.06), { sides: 16, joints: 6, crook: 0.025, groove: 0.05 })
  for (const s of [-1, 1]) pole(j, v(bx + s * 0.3, ground(bx + s * 0.3, -0.42) - 0.12, -0.42), head.clone().add(v(s * 0.05, -0.05, 0.08)), 0.034, palette.grey)
  const along = head.clone().sub(foot).normalize(), up = v(1, 0, 0).cross(along).negate().normalize()
  if (up.y < 0) up.negate()
  const skin = Array.from({ length: j.plain ? 3 : 15 }, (_, k, n = j.plain ? 2 : 14) => Array.from({ length: j.plain ? 5 : 17 }, (_, i, m = j.plain ? 4 : 16) => {
    const t = k / n, q = i / m - 0.5, spread = 3.5 * q * (0.84 + 0.14 * Math.sin(t * 9 + q * 3)), drop = Math.max(0, Math.abs(spread) - 1.35)
    const a = Math.min(1.35, Math.abs(spread)) * Math.sign(q), r = 0.133 + 0.004 * Math.sin(t * 17 + i)
    return foot.clone().lerp(head, 0.4 + 0.56 * t + 0.03 * Math.sin(q * 11)).addScaledVector(up, Math.cos(a) * r).add(v(Math.sin(a) * r, -drop * 0.15, 0))
  }))
  j.sheet('cloth', skin, (k, i) => mix(0xb78f6c, 0xd2b592, 0.5 + 0.5 * Math.sin(k * 0.9 + i * 0.6)).multiplyScalar(Math.abs(i / (skin[0]!.length - 1) - 0.5) > 0.44 ? 0.62 : 0.96 + 0.08 * j.rng()))
  // The two-handed scraper lies across it.
  const s = foot.clone().lerp(head, 0.82).addScaledVector(up, 0.145)
  j.piece('plain', s.clone().add(v(-0.15, 0, 0)), s.clone().add(v(0.15, 0.004, 0)), along, up, [0.021, 0.0022], new Color(0x67645e))
  for (const e of [-1, 1]) j.log(s.clone().add(v(e * 0.15, 0, 0)), s.clone().add(v(e * 0.26, 0.005, 0)), 0.013, new Color(0x8a6238), { sides: 8, joints: 2 })
  // Bark liquor for the next hide, and a bundle of oak bark.
  const [tx, tz] = [-1.5, 0.12]
  j.barrel(tx, ground(tx, tz) - 0.04, tz, 0.5, 0.31, { color: 0x7a5a3b, water: true })
  for (let i = 0; i < (j.plain ? 2 : 9); i++) {
    const a = i * 0.7, x = -1.16 + 0.05 * Math.sin(a * 3), z = 0.52 + 0.06 * Math.cos(a * 2), y = ground(x, z) + 0.03 + 0.022 * (i % 4)
    const e = v(Math.cos(0.4 + 0.12 * Math.sin(a)), 0.02 * Math.sin(a), Math.sin(0.4 + 0.12 * Math.sin(a))).multiplyScalar(0.23)
    drawn(j, 'wood', [v(x, y, z).sub(e), v(x, y + 0.01, z), v(x, y, z).add(e)], 4, 7, () => [0.032, 0.011], () => j.tone(0x5b4330, 0.25), v(0, 0, 1))
  }
}

/** The hare snare: a bent birch, a noose between two pegs and a red flag. */
export function hareSnare(j: Joinery, ground: Ground) {
  const y = (x: number, z: number) => ground(x, z)
  // The spring pole, bowed over by its line.
  const root = v(-0.62, y(-0.62, -0.08) - 0.2, -0.08)
  const bow = [root, root.clone().add(v(0.03, 0.55, 0)), root.clone().add(v(0.12, 1.02, 0.02)), v(-0.22, y(0, 0) + 1.12, 0.03), v(0.02, y(0, 0) + 0.98, 0.02)]
  const bark = new Color(0xd6cfc2), dark = new Color(0x3b332c)
  drawn(j, 'wood', bow, j.plain ? 6 : 30, j.plain ? 5 : 9, (t) => [0.021 - 0.015 * t, 0.021 - 0.015 * t],
    (t, a) => bark.clone().lerp(new Color(0x6a4a35), Math.max(0, t - 0.45) * 1.7).lerp(dark, 0.75 * Math.max(0, Math.sin(t * 71 + 2 * Math.sin(a + t * 40))) ** 7), v(0, 0, 1))
  const curve = new CatmullRomCurve3(bow, false, 'centripetal')
  for (let i = 0; !j.plain && i < 12; i++) {
    const t = 0.38 + i * 0.05, at = curve.getPoint(t), s = i % 2 ? 1 : -1
    const tip = at.clone().add(v(0.09 + 0.05 * j.rng(), 0.07 - 0.02 * i + 0.05 * j.rng(), s * (0.12 + 0.05 * j.rng())))
    drawn(j, 'wood', [at, at.clone().lerp(tip, 0.5).add(v(0, 0.015, 0)), tip], 4, 5, (q) => [0.0035 - 0.002 * q, 0.0035 - 0.002 * q], () => new Color(0x4f3627), v(0, 1, 0.1))
    for (let k = 0; k < 9; k++) leaf(j, at.clone().lerp(tip, 0.2 + 0.1 * k), k % 2 ? 1 : -1)
  }
  // The line down to the toggle, and the noose a hand above the run.
  const tip = bow.at(-1)!, floor = y(0, 0), toggle = v(0.01, floor + 0.36, 0.005)
  cord(j, [tip.clone().add(v(0, 0.012, 0)), tip.clone().lerp(toggle, 0.5), toggle], 0.0045)
  if (!j.plain)
    cord(j, Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2
      return tip.clone().add(v(Math.cos(a) * 0.012 - 0.01, Math.sin(a) * 0.013, i * 0.0025 - 0.01))
    }), 0.0042)
  const loop = 0.092, eye = v(0, floor + 0.2, 0)
  cord(j, [toggle, ...Array.from({ length: 17 }, (_, i) => {
    const a = Math.PI / 2 + (i / 16) * Math.PI * 2
    return eye.clone().add(v(0, Math.sin(a) * loop * (Math.sin(a) > 0 ? 1.12 : 1), Math.cos(a) * loop))
  })], 0.0034, new Color(0x7c6a4c))
  for (const s of [-1, 1]) {
    const z = s * 0.155
    j.log(v(0, y(0, z) - 0.16, z), v(0.004, floor + 0.37, z), 0.012, j.tone(0x6b4c33, 0.15), { sides: 7, joints: 4, crook: 0.14, groove: 0 })
    if (!j.plain) j.log(v(0, floor + 0.3, z), v(0, floor + 0.39, z + s * 0.045), 0.008, j.tone(0x6b4c33, 0.15), { sides: 6, joints: 2, groove: 0 })
  }
  j.log(v(0.012, floor + 0.35, -0.21), v(0.012, floor + 0.355, 0.21), 0.009, j.tone(0x7d5b3c, 0.1), { sides: 7, joints: 4, crook: 0.12, groove: 0 })
  // Brushwood on both sides leaves the hare one way through.
  for (const s of [-1, 1]) for (let i = 0; i < (j.plain ? 3 : 11); i++) {
    const z = s * (0.24 + 0.078 * i + 0.05 * j.rng()), x = 0.16 * (j.rng() - 0.5)
    const from = v(x, y(x, z) - 0.06, z), lie = 0.25 + 0.5 * j.rng()
    bough(j, from, from.clone().add(v(0.34 * (j.rng() - 0.5), 0.5 - 0.42 * lie + 0.1 * j.rng(), s * (0.05 + 0.5 * lie))))
  }
  flag(j, v(0.42, y(0.42, 0.3), 0.3))
}

/** A cut branch with its twigs, some still in leaf. */
function bough(j: Joinery, from: V, to: V) {
  const tone = j.tone(j.rng() < 0.3 ? 0x74604b : 0x54402f, 0.18), long = from.distanceTo(to)
  const bend = from.clone().lerp(to, 0.5).add(v(0.07 * (j.rng() - 0.5), 0.05 * j.rng() + 0.02, 0.07 * (j.rng() - 0.5)))
  const stem = [from, bend, to], curve = new CatmullRomCurve3(stem, false, 'centripetal')
  drawn(j, 'wood', stem, j.plain ? 2 : 8, j.plain ? 3 : 6, (t) => [0.01 - 0.0075 * t, 0.01 - 0.0075 * t], () => tone, v(0.8, 0.1, 0.6))
  if (j.plain) return
  const ahead = to.clone().sub(from).normalize(), leafy = j.rng() < 0.45
  for (let k = 0; k < 7; k++) {
    const t = 0.22 + 0.11 * k, at = curve.getPoint(t), a = k * 2.4 + j.rng(), side = v(Math.cos(a), 0.35 + 0.3 * Math.sin(a), Math.sin(a))
    const tip = at.clone().addScaledVector(ahead, long * 0.2 * (1.2 - t)).addScaledVector(side, long * (0.12 + 0.13 * j.rng()) * (1.25 - t))
    drawn(j, 'wood', [at, at.clone().lerp(tip, 0.55).add(v(0, -0.006, 0)), tip], 3, 4, (q) => [0.0036 - 0.0022 * q, 0.0036 - 0.0022 * q], () => tone, v(0.1, 1, 0.1))
    if (leafy) for (let n = 0; n < 4; n++) leaf(j, at.clone().lerp(tip, 0.4 + 0.2 * n), n % 2 ? 1 : -1)
  }
}

/** A small birch leaf, folded along the middle. */
function leaf(j: Joinery, at: V, s: number) {
  const a = j.rng() * Math.PI * 2, out = v(Math.cos(a), -0.45 - 0.4 * j.rng(), Math.sin(a) * s).normalize(), side = v(-out.z, 0.25, out.x).normalize()
  const long = 0.03 + 0.013 * j.rng(), c = j.tone(j.rng() < 0.25 ? 0x9a9a3c : 0x5f7f34, 0.2), p = (t: number, w: number, h = 0) => at.clone().addScaledVector(out, t * long).addScaledVector(side, w * long).add(v(0, h * long, 0))
  const under = at.clone().add(v(0, -1, 0))
  for (const e of [-1, 1])
    j.face('plain', [p(0, 0), p(0.24, e * 0.29, 0.08), p(0.55, e * 0.27, 0.08), p(1, 0), p(0.5, 0)], under, c.clone().multiplyScalar(e > 0 ? 1.05 : 0.88))
}

/** The rag that marks the snare for people: wool dyed with madder, frayed at the end. */
function flag(j: Joinery, foot: V) {
  const top = foot.clone().add(v(0.03, 1.18, 0))
  j.log(foot.clone().add(v(0, -0.25, 0)), top, 0.016, j.tone(0x7d5f41, 0.1), { sides: 8, joints: 6, crook: 0.13, groove: 0 })
  const long = 0.4, high = 0.2, nx = j.plain ? 4 : 18, ny = j.plain ? 2 : 10
  const rows = Array.from({ length: ny + 1 }, (_, k) => Array.from({ length: nx + 1 }, (_, i) => {
    const t = i / nx, h = k / ny, fray = t > 0.96 ? 0.035 * Math.sin(k * 5.3) : 0
    return top.clone().add(v(0.012 + t * long * (1 - 0.1 * h) + fray, -0.05 - h * high * (1 - 0.14 * t) - 0.12 * t * t, 0.045 * t * Math.sin(t * 7.5 + h * 1.2) + 0.012 * Math.sin(h * 6) * t))
  }))
  j.sheet('cloth', rows, (k, i) => mix(0xa3301f, 0x6f2117, 0.35 * (i / nx) + 0.3 * Math.sin(i * 0.9 + k * 0.4) ** 2).multiplyScalar(i === nx ? 0.75 : 0.95 + 0.1 * j.rng()))
  if (!j.plain) for (const h of [0.06, 0.2]) lashing(j, top.clone().add(v(0, -h, 0)), 0.017, 2)
}

/** The live coals under the rack, drawn on their own so that they can glow. */
export function rackCoals(j: Joinery) {
  for (let i = 0; i < 150; i++) {
    const a = j.rng() * Math.PI * 2, r = 0.34 * Math.sqrt(j.rng()), heat = (1 - r / 0.42) * (0.4 + 0.6 * j.rng())
    j.ball('plain', v(Math.cos(a) * r, 0.082 + 0.03 * j.rng() * (1 - r), Math.sin(a) * r * 0.85), 0.012 + 0.02 * j.rng(), mix(0x1f0905, 0xff7a22, heat ** 1.3), { sides: 6, tall: 0.75, foot: 0.4 })
  }
}
