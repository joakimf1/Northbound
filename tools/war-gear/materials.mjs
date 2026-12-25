// What the war gear is made of: forged iron, gilded brass, mail and leather
// as pictures that repeat, each told in metres so that hammer marks, links and
// grain are as large on a helmet as on a shield.
import { PI, abs, clamp, cos, ease, lerp, max, min, mix, random, range, sin, sqrt, tau } from './mesh.mjs'
import { drawing, grain, light, scan, surface } from './surface.mjs'

/** Fine lines across a picture that repeats: how deep the deepest is at each place. */
function scratches(size, count, seed, [short, long], turn = tau) {
  const field = new Float32Array(size * size), roll = random(seed)
  for (let n = 0; n < count; n++) {
    let x = roll() * size, y = roll() * size, a = roll() * turn
    const steps = lerp(short, long, roll() ** 2) * size, deep = 0.25 + 0.75 * roll() ** 2, curl = (roll() - 0.5) * 0.004
    for (let s = 0; s < steps; s++) {
      const end = Math.min(1, s / 12, (steps - s) / 12), i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j
      for (const [k, l, w] of [[0, 0, (1 - p) * (1 - q)], [1, 0, p * (1 - q)], [0, 1, (1 - p) * q], [1, 1, p * q]]) {
        const at = (((j + l) % size + size) % size) * size + (((i + k) % size + size) % size)
        field[at] = Math.max(field[at], w * deep * end)
      }
      x += cos(a); y += sin(a); a += curl
    }
  }
  return (u, v) => field[Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size))]
}

/** Marks of a hammer side by side: how deep each place is, 0 to 1, and how much it stands up beside its surroundings. */
function planished(size, metres, seed, sizes) {
  const deep = new Float32Array(size * size), roll = random(seed)
  for (const [count, r0, r1, depth] of sizes) for (let n = 0; n < count; n++) {
    const cx = roll() * size, cy = roll() * size, r = (lerp(r0, r1, roll()) / metres) * size, d = depth * (0.5 + 0.5 * roll()), long = 1 + 0.35 * roll(), a = roll() * PI, c = cos(a), s = sin(a)
    for (let y = Math.floor(cy - r * long); y <= cy + r * long; y++) for (let x = Math.floor(cx - r * long); x <= cx + r * long; x++) {
      const p = ((x - cx) * c + (y - cy) * s) / long, q = (y - cy) * c - (x - cx) * s, f = 1 - (p * p + q * q) / (r * r)
      if (f <= 0) continue
      const k = (((y % size) + size) % size) * size + (((x % size) + size) % size)
      deep[k] = Math.max(deep[k], d * f * (2 - f))
    }
  }
  const at = (u, v) => deep[Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size))]
  // Round about, a few millimetres off.
  const near = range(8, (i) => [cos((i / 8) * tau) * 0.0022 / metres, sin((i / 8) * tau) * 0.0022 / metres])
  return (u, v) => { const d = at(u, v); return [d, near.reduce((sum, [x, y]) => sum + at((u + x + 1) % 1, (v + y + 1) % 1), 0) / 8 - d] }
}

/** Iron from the hammer: shallow marks side by side, black scale here and there, and worn bright where it stands up. */
export function iron() {
  const size = 512, metres = 0.2, lines = scratches(size, 240, 5, [0.03, 0.35]), marks = planished(size, metres, 9, [[70, 0.011, 0.02, 0.8], [420, 0.005, 0.0095, 1]])
  return surface('iron', { size: [size, size], metres: [metres, metres] }, (u, v) => {
    const [deep, proud] = marks(u, v), cloudy = grain(u, v, 5, 5, 11, 5), fine = grain(u, v, 56, 56, 23, 3), scale = ease(grain(u, v, 8, 8, 41, 5), 0.52, 0.7), pit = ease(grain(u, v, 70, 70, 53, 2), 0.72, 0.88) * scale
    const line = lines(u, v), rust = ease(grain(u, v, 9, 9, 67, 5), 0.6, 0.8), bright = clamp(proud * 1.5, -0.4, 0.55)
    let c = mix([104, 107, 111], [132, 134, 136], cloudy)
    c = mix(c, [70, 72, 77], scale * 0.6 * (0.6 + 0.4 * fine))
    c = c.map((x) => x + bright * 20 + line * 26)
    c = mix(c, [112, 80, 58], rust * fine * 0.55)
    return {
      c: c.map((x) => x * (0.92 + 0.16 * fine)),
      h: -0.00013 * deep + 0.000014 * fine - 0.00004 * pit - 0.000012 * line,
      r: 0.44 + 0.14 * scale + 0.12 * rust * fine + 0.1 * (fine - 0.5) - 0.12 * Math.max(0, bright) + 0.05 * cloudy,
      m: 0.6 - 0.22 * rust * fine - 0.1 * scale,
    }
  })
}

/** Gilded brass, rubbed bright, with brown in the scratches. */
export function brass() {
  const size = 256, lines = scratches(size, 90, 8, [0.05, 0.5])
  return surface('brass', { size: [size, size], metres: [0.08, 0.08] }, (u, v) => {
    const cloudy = grain(u, v, 4, 4, 12, 5), fine = grain(u, v, 40, 40, 24, 3), dark = ease(grain(u, v, 7, 7, 42, 4), 0.5, 0.74), line = lines(u, v)
    let c = mix([176, 122, 58], [212, 160, 84], cloudy)
    c = mix(c, [98, 66, 36], dark * 0.55 + line * 0.35)
    return { c: c.map((x) => x * (0.92 + 0.16 * fine)), h: 0.00004 * cloudy + 0.000012 * fine - 0.000012 * line, r: 0.36 + 0.2 * dark + 0.1 * (fine - 0.5), m: 0.66 - 0.2 * dark }
  })
}

/**
 * Mail, four links in every link: rows that lean one way and the other. Each
 * link is laid round by round into the picture and the nearest one shows.
 * Drawn at twice its size and made smaller, for clean edges.
 */
export function mail() {
  const size = 1024, columns = 8, rows = 16, wide = 0.0624, per = size / wide
  const pitch = wide / columns, row = wide / rows, mean = 0.0036, wire = 0.0008, roll = random(77)
  const deep = new Float32Array(size * size).fill(-1), tone = new Float32Array(size * size)
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const lean = (j % 2 ? 1 : -1) * (0.42 + 0.1 * (roll() - 0.5)), turn = (roll() - 0.5) * 0.18, cx = (i + (j % 2) / 2 + 0.5 + (roll() - 0.5) * 0.05) * pitch, cy = (j + 0.5 + (roll() - 0.5) * 0.08) * row
    const own = roll(), r = mean * (0.98 + 0.05 * roll()), rivet = -PI / 2 + (roll() - 0.5) * 0.7
    for (let a = 0; a < 1500; a++) {
      // Flattened and wider where it is riveted.
      const p = (a / 1500) * tau, off = ((p - rivet + PI + tau * 2) % tau) - PI, thick = wire * (1 + 0.4 * Math.exp(-off * off * 28))
      for (let b = 0; b < 110; b++) {
        const q = (b / 110) * tau, s = r + cos(q) * thick, x0 = cos(p) * s, y0 = sin(p) * s, z0 = sin(q) * thick * 0.86
        // Leaned about its own level line, then turned a little.
        const y1 = y0 * cos(lean) - z0 * sin(lean), z = y0 * sin(lean) + z0 * cos(lean)
        const x = cx + x0 * cos(turn) - y1 * sin(turn), y = cy + x0 * sin(turn) + y1 * cos(turn)
        const k = (((Math.round(y * per) % size) + size) % size) * size + (((Math.round(x * per) % size) + size) % size)
        if (z > deep[k]) { deep[k] = z; tone[k] = own }
      }
    }
  }
  return surface('mail', { size: [size, size], metres: [wide, wide], relief: 0.85, quality: 80, shrink: 2 }, (u, v) => {
    const k = Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size)), there = deep[k] > -1
    const h = there ? deep[k] : -0.0024, cloudy = grain(u, v, 4, 4, 15, 4), fine = grain(u, v, 64, 64, 25, 2)
    const lit = ease(h, -0.0022, 0.0012), rust = ease(grain(u, v, 6, 6, 35, 4) + tone[k] * 0.14, 0.6, 0.8)
    let c = mix([66, 66, 69], [138, 141, 145], lit)
    c = mix(c, [178, 181, 184], ease(h, 0.0012, 0.0022) * 0.45)
    c = mix(c, [112, 92, 78], rust * 0.3)
    c = c.map((x) => x * (0.86 + 0.24 * tone[k]) * (0.94 + 0.12 * fine) * (0.96 + 0.08 * cloudy))
    return there ? { c, h, r: 0.42 + 0.16 * rust + 0.1 * (1 - lit), m: 0.3 + 0.28 * lit, a: 1 } : { c: [30, 29, 29], h, r: 0.95, m: 0, a: 0 }
  })
}

/**
 * A strip of pressed bronze foil, as on helmets of the old kings: warriors
 * in a row between corded borders, and beside it a strip of interlace. The
 * strip repeats sideways. Upper half: warriors, lower half: interlace.
 */
export async function foil() {
  // A warrior in the long coat and the crested helmet of the old kings, 100
  // wide and 116 tall, striding to the right behind the shield.
  const dots = (x0, y0, x1, y1, n, r = 1.3) => range(n, (i) => `<circle cx="${lerp(x0, x1, i / (n - 1))}" cy="${lerp(y0, y1, i / (n - 1))}" r="${r}" fill="#555" stroke="none"/>`).join('')
  const warrior = (x) => `<g transform="translate(${x} 0)" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-34 108 L-28 20" stroke-width="3.2"/><path d="M-28.500 24 L-33 13 L-26.500 -3 L-22.500 13 z" fill="#fff" stroke="none"/><path d="M-32 22 L-24.500 23" stroke-width="2.4"/>
    <path d="M-13 76 L-19 90 L-13 106 L-22 108 M16 76 L24 90 L20 106 L31 106" stroke-width="7"/><path d="M-17 90 L-12 104 M23 90 L20 103" stroke="#777" stroke-width="1.4"/>
    <path d="M-9 45 L15 45 L20 62 L29 86 L8 90 L4 79 L-1 91 L-23 87 L-12 62 z" fill="#ddd" stroke="none"/>
    <path d="M-21 82 L-1 86 M8 85 L27 81" stroke="#555" stroke-width="1.6"/>${dots(-20, 84.5, -3, 88.3, 5)}${dots(10, 87, 27, 83.5, 5)}<path d="M4 46 L4 78" stroke="#555" stroke-width="1.6"/><path d="M-6 47 L-4 74 M12 47 L13 72" stroke="#888" stroke-width="1.2"/>
    <path d="M-7 50 L-21 60 L-29.500 53" stroke-width="6"/><circle cx="-30" cy="52" r="4.2" fill="#fff" stroke="none"/>
    <circle cx="12" cy="64" r="16" fill="#999" stroke="none"/><circle cx="12" cy="64" r="15" stroke-width="2.4"/><circle cx="12" cy="64" r="5" fill="#fff" stroke="none"/><circle cx="12" cy="64" r="9.600" stroke-width="1.500" stroke-dasharray="1 3.300"/>
    <path d="M-7 38 Q-9 24 5 21 Q17 21 18 31 L22 37 L18 39 L17 44 L6 46 L-5 44 z" fill="#ddd" stroke="none"/><path d="M-7 33 L18 31" stroke="#555" stroke-width="1.8"/><circle cx="10.500" cy="35.500" r="2.500" fill="#fff" stroke="#444" stroke-width="1.300"/><path d="M12 42 L18 41" stroke="#555" stroke-width="1.4"/><path d="M-5 34 L-3 44 M0 34 L1 45" stroke="#777" stroke-width="1.2"/>
    <path d="M-11 32 Q-10 11 7 13 Q17 13 21 22 L25 21" stroke-width="3.6"/><path d="M-8 20 l-4 -4 M-2 15.500 l-3 -5 M5 13 l-1 -5.500 M12 14.500 l1.500 -5" stroke-width="2.2"/></g>`
  const cord = (y) => range(50, (i) => `<path d="M${i * 8 - 1} ${y + 3.6} l6 -7.2" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`).join('')
  // Two bands that go over and under each other, with a dot in every eye.
  const wave = (shift, y0, amp) => range(81, (i) => `${i ? 'L' : 'M'}${i * 5} ${y0 + amp * cos((i * 5 / 50 + shift) * PI)}`).join(' ')
  const two = (y0, amp) => [0, 1].map((shift) => `<path d="${wave(shift, y0, amp)}" fill="none" stroke="#000" stroke-width="13"/><path d="${wave(shift, y0, amp)}" fill="none" stroke="#fff" stroke-width="9"/><path d="${wave(shift, y0, amp)}" fill="none" stroke="#777" stroke-width="2"/>`).join('')
  // Where the first band goes over the second again.
  const over = range(5, (i) => { const x = 25 + i * 100; return `<g clip-path="url(#c${i})"><path d="${wave(0, 192, 26)}" fill="none" stroke="#000" stroke-width="13"/><path d="${wave(0, 192, 26)}" fill="none" stroke="#fff" stroke-width="9"/><path d="${wave(0, 192, 26)}" fill="none" stroke="#777" stroke-width="2"/></g><clipPath id="c${i}"><rect x="${x - 15}" y="172" width="30" height="40"/></clipPath>` }).join('')
  const eyes = range(9, (i) => `<circle cx="${i * 50}" cy="192" r="5" fill="#fff"/><circle cx="${i * 50}" cy="192" r="2" fill="#555"/>`).join('')
  const picture = `<g transform="translate(0 8)">${range(5, (i) => warrior(i * 100 + 45, 1)).join('')}</g>${cord(5)}${cord(123)}${cord(133)}${cord(251)}${two(192, 26)}${over}${eyes}`
  const [lines, body] = await Promise.all([0.9, 5].map((blur) => drawing(picture, [1024, 640], '0 0 400 256', blur)))
  const size = [1024, 640], metres = [0.144, 0.09]
  return surface('foil', { size, metres, quality: 78 }, (u, v) => {
    const h = lines(u, v) * (0.45 + 0.65 * body(u, v)), cloudy = grain(u, v, 6, 4, 18, 5), fine = grain(u, v, 80, 50, 28, 2), dark = ease(grain(u, v, 9, 6, 48, 4), 0.55, 0.8)
    let c = mix([70, 44, 24], [214, 158, 82], ease(h, 0.03, 0.75) * 0.88 + 0.12 * cloudy)
    c = mix(c, [92, 62, 34], dark * 0.45)
    return { c: c.map((x) => x * (0.92 + 0.16 * fine)), h: 0.0011 * h + 0.00005 * cloudy, r: 0.52 - 0.14 * h + 0.16 * dark, m: 0.3 + 0.32 * h }
  })
}

/** Oiled leather from a scan, without its colour: the model gives it one. */
export async function leather() {
  const [skin, deep] = await Promise.all([scan('brown_leather'), scan('brown_leather', 'Displacement')]), lines = scratches(512, 70, 14, [0.04, 0.3])
  return surface('leather', { size: [512, 512], metres: [0.3, 0.3] }, (u, v) => {
    const a = light(skin(u, v)) / 0.2, d = light(deep(u, v)), cloudy = grain(u, v, 4, 4, 19, 5), crease = Math.abs(grain(u, v, 6, 9, 39, 4) - 0.5) * 2, line = lines(u, v)
    const scuff = ease(grain(u, v, 12, 12, 29, 4), 0.58, 0.8), fold = 1 - ease(crease, 0, 0.12)
    const tone = clamp(0.66 * a ** 1.2 * (0.78 + 0.4 * cloudy) * (1 - 0.22 * fold), 0, 1.1)
    return { c: mix([172, 160, 150], [230, 214, 196], clamp(scuff * 0.5 + line * 0.35)).map((x) => x * tone), h: 0.0009 * d - 0.00014 * fold - 0.00003 * line, r: 0.6 + 0.18 * scuff + 0.16 * (1 - tone), m: 0 }
  })
}

/** Felted wool: a soft nap over the weave, without its colour. */
export function felt() {
  const size = 256
  return surface('felt', { size: [size, size], metres: [0.05, 0.05], quality: 74, plain: true }, (u, v) => {
    const nap = grain(u, v, 26, 26, 6, 3), weave = 0.5 + 0.25 * (sin((u * 22 + v * 22) * tau) + sin((u * 22 - v * 22) * tau)) * (0.6 + 0.4 * grain(u, v, 9, 9, 16)), cloudy = grain(u, v, 4, 4, 26, 4)
    const t = 0.5 + 0.3 * nap + 0.16 * weave + 0.22 * (cloudy - 0.5)
    return { c: [t, t, t].map((x) => x * 235), h: 0.0002 * nap + 0.00016 * weave, r: 0.94, m: 0 }
  })
}

/** A woven band as wide as the picture is tall, white, yellow and blue. It repeats along `u`. */
export function braid() {
  const threads = 26, picks = 22
  return surface('braid', { size: [256, 192], metres: [0.022, 0.0165], quality: 80, plain: true }, (u, v) => {
    const y = v * threads, row = Math.floor(y), slant = (row % 2 ? 1 : -1) * (y - row - 0.5) * 0.7, x = u * picks + slant, col = ((Math.floor(x) % picks) + picks) % picks
    const across = 1 - (2 * (y - row) - 1) ** 2, along = 1 - (2 * (x - Math.floor(x)) - 1) ** 2, m = abs(row - (threads - 1) / 2), n = abs(col - (picks - 1) / 2)
    // A row of diamonds with a dot in each, between plain borders.
    const d = m * 1.05 + n * 0.86, edge = m > 10.5, border = m > 8.5 && !edge
    const pale = edge ? false : border ? true : (d > 6.2 && d < 8.7) || d < 2.2, gold = !edge && !border && d > 10.4
    const c = edge ? [38, 52, 84] : pale ? [226, 214, 186] : gold ? [206, 156, 62] : [44, 64, 104], t = 0.62 + 0.4 * sqrt(across * along) + 0.12 * (grain(u, v, 30, 24, 7, 2) - 0.5)
    return { c: c.map((q) => q * t), h: 0.00034 * sqrt(across * (0.35 + 0.65 * along)), r: 0.88, m: 0 }
  })
}

/** Fur: `v` runs from the dark roots to the pale tips. It repeats across. */
export function fur() {
  const size = 256, roll = random(33), light = new Float32Array(size * size).fill(0.42), high = new Float32Array(size * size), pale = new Float32Array(size * size)
  for (let n = 0; n < 1500; n++) {
    const x0 = roll() * size, tip = x0 + (roll() - 0.5) * 34, root = roll() ** 1.5 * 0.7 - 0.1, end = min(1.02, root + 0.35 + 0.5 * roll()), tone = roll(), up = roll(), wide = 0.8 + 1.5 * roll(), bend = (roll() - 0.5) * 14
    for (let y = max(0, Math.floor(root * size)); y < min(size, end * size); y++) {
      const t = (y / size - root) / (end - root), x = lerp(x0, tip, t * t) + sin(t * 2.6) * bend, w = max(0.5, wide * (1 - t ** 3))
      for (let i = Math.floor(x - w); i <= x + w + 1; i++) {
        const cover = clamp(w - abs(i - x) + 0.5) * 0.85, k = y * size + (((i % size) + size) % size)
        light[k] = lerp(light[k], tone, cover)
        high[k] = lerp(high[k], up, cover)
        pale[k] = lerp(pale[k], t, cover)
      }
    }
  }
  return surface('fur', { size: [size, size], metres: [0.045, 0.045], quality: 78, plain: true }, (u, v) => {
    const k = Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size)), t = light[k]
    const c = mix(mix([66, 45, 30], [142, 106, 72], ease(v, 0.1, 0.7)), [232, 210, 176], ease(v + (t - 0.5) * 0.6 + (pale[k] - 0.5) * 0.3, 0.55, 1))
    return { c: c.map((x) => x * (0.5 + 0.66 * t)), h: 0.0005 * high[k], r: 0.86, m: 0 }
  })
}
