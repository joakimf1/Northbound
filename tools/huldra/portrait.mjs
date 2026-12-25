import {
  abs,
  sin,
  cos,
  tau,
  PI,
  smooth,
  bell,
  rand,
  tone,
  head,
  eyes,
  grid,
  oval,
  profile,
  strand,
} from './mesh.mjs'

// Height above eye line, half width, depth at centre, depth at temple.
const skull = [
  [-105, 2, 66, 64],
  [-102, 19, 84, 45],
  [-91, 35, 92, 19],
  [-71, 51, 94, -1],
  [-39, 63, 94, -6],
  [-17, 70, 93, -7],
  [0, 72, 91, -8],
  [20, 73, 97, -9],
  [53, 74, 90, -10],
  [80, 66, 74, -10],
  [102, 44, 47, -9],
  [113, 2, -6, -8],
]
const lips = (x) => -68 + 4.7 * (abs(x) / 25) ** 2 + 0.66 * bell((abs(x) - 7) / 4)
function surface(x, y) {
  const [w, z, center] = profile(skull, y)
  const a = abs(x),
    b = (a - 32) / 18
  const lower = smooth(-12, -98, y)
  const base = center + (z - center) * Math.max(0, 1 - (x / w) ** 2) ** (0.27 + 0.13 * lower)
  const cheek = 5 * bell((a - 40) / 23, (y + 22) / 17) - 3 * bell((a - 45) / 18, (y + 55) / 21)
  const brow = 2 * bell(b, (y - 15) / 8) - 6.5 * bell(b, (y - 0.1 * (a - 32)) / 11)
  const nose =
    11.6 * bell(x / 10, (y + 16) / 31) + 12 * bell(x / 11, (y + 32) / 10) + 9 * bell((a - 11) / 6, (y + 37) / 6)
  const philtrum = 1.8 * bell((a - 4) / 3, (y + 51) / 9) - 1.5 * bell(x / 4, (y + 49) / 11)
  const mouth = 5 * bell(x / 19, (y + 66) / 13) - 2 * bell((a - 23) / 5, (y + 64) / 6)
  const jaw = 4 * bell(x / 19, (y + 91) / 9)
  return base + (cheek + brow + nose + philtrum + mouth + jaw) * smooth(w, w * 0.86, a)
}
const pale = 0xffcfb5
export function portrait() {
  grid('Face', 132, 108, (u, t) => {
    const y = t * 218 - 105,
      [w, z, c] = profile(skull, y)
    const a = tau * u - 0.69 * sin(tau * u)
    const x = w * sin(a),
      dx = abs(x)
    const blush = bell((dx - 45) / 19, (y + 24) / 16)
    const shadow =
      0.41 * bell((dx - 32) / 22, (y - 4) / 10) +
      0.24 * bell(x / 17, (y + 42) / 4) +
      0.22 * bell((dx - 22) / 4, (y + 64) / 5)
    const skin = tone(pale)
      .lerp(tone(0xdc644c), 0.52 * blush + 0.24 * bell(x / 13, (y + 33) / 13))
      .lerp(tone(0x824338), shadow)
    skin.multiplyScalar(
      (0.97 + rand() * 0.05) * (0.76 + 0.24 * smooth(-95, -70, y)) * (1 - 0.22 * smooth(50, 76, y)),
    )
    return [
      x,
      y + 1580,
      cos(a) >= 0 ? surface(x, y) : c + (z - c) * cos(a),
      skin,
      head,
      0.5 + x / 160,
      0.5 + y / 160,
    ]
  })
  for (const s of [-1, 1]) {
    oval('Skin', [s * 71, 1557, 1], [10, 27, 15], 0xe7987a, head)
    oval('Bronze', [s * 74, 1525, 12], [4, 9, 4], 0xe8b454, head)
    strand(
      'Skin',
      (t) => {
        const x = s * (5 + 9 * t),
          y = -40 + 2 * sin(t * PI)
        return [x, 1580 + y, surface(x, y) + 0.65]
      },
      (t) => 1.07 * sin(PI * t) + 0.04,
      0x783d31,
      head,
      10,
    )
    // Almond shaped eye openings. The iris follows the corneal curvature.
    function eye(t, h) {
      const x = 32 + 15 * t,
        y = 1.9 * t - 0.33 + h
      const dome = Math.max(0.01, 1 - t * t)
      return [s * x, 1580 + y, surface(x, y) + 0.52 + 4.1 * dome - 0.043 * h * h]
    }
    const lid = (t, top) => Math.max(0, 1 - t * t) ** 0.72 * (top ? 5.35 - 0.78 * t : -3.91)
    grid(
      'Eye',
      32,
      12,
      (u, v) => {
        const t = 2 * u - 1,
          h = lid(t, false) * (1 - v) + lid(t, true) * v
        return [...eye(t, h), tone(0xf8e9df, 0.84 - 0.32 * v ** 4 - 0.33 * t ** 4), eyes]
      },
      false,
      s < 0,
    )
    grid(
      'Eye',
      48,
      10,
      (u, v) => {
        const a = tau * u,
          r = 5.69 * v + 0.001,
          t = (sin(a) * r - 1.3) / 16
        const h = Math.max(lid(t, false), Math.min(lid(t, true), cos(a) * r + 0.28))
        const [x, y, z] = eye(t, h)
        const col = tone(0x548e6b, 0.8 + 0.28 * sin(a * 18) + 0.2 * cos(a * 29) - 0.3 * cos(a))
          .lerp(tone(0xc78d39), 0.55 * bell((v - 0.56) / 0.1))
          .lerp(tone(0x13221d), smooth(0.77, 0.97, v))
          .lerp(tone(0x101615), smooth(0.53, 0.4, v))
        return [x, y, z + 0.49, col, eyes]
      },
      true,
      s < 0,
    )
    const [ex, ey, ez] = eye(-0.08, 0)
    oval('Eye', [ex - 1.78, ey + 1.93, ez + 0.72], [0.98, 0.94, 0.55], 0xffffff, eyes, 10, 6)
    for (const top of [false, true]) {
      grid(
        'Skin',
        36,
        7,
        (u, v) => {
          const t = 2 * u - 1
          const h = lid(t, top) + (top ? 1 : -1) * v * (4 + 2 * (1 - t * t))
          const [x, y, z] = eye(t, h)
          const depth = surface(x, y - 1580) + (1 - v) * (z - surface(x, y - 1580) + 1.58)
          return [x, y, depth, tone(top ? 0xd78d73 : 0xffc6ab, 0.87 + 0.13 * sin(v * PI)), eyes]
        },
        false,
        s < 0 === top,
      )
      strand(
        'Skin',
        (u) => {
          const t = u * 2 - 1,
            [x, y, z] = eye(t, lid(t, top))
          return [x, y, z + 1.72]
        },
        (u) => 0.06 + (top ? 1.12 : 0.42) * sin(PI * u) ** 0.55,
        top ? 0x38211d : 0x7f5140,
        eyes,
        24,
      )
    }
    for (let k = 0; k < 19; k++) {
      const t = k / 12 - 0.62
      const [x, y, z] = eye(t, lid(t, true))
      strand(
        'Skin',
        (v) => [x + s * v * (1 + 2 * t), y + v * v * (2.3 + t), z + 1.5 + 4 * v],
        (v) => 0.32 * (1 - v) + 0.02,
        0x493126,
        eyes,
        5,
        4,
      )
    }
    for (let k = 0; k < 9; k++) {
      const path = (t) => {
        const x = 11 + 45 * t + 2.2 * cos(k),
          y = 14 + 5.3 * sin(t * PI * 0.98) - 4 * t + (k - 4) * 0.62 * (1 - t * t)
        return [s * x, y + 1580, surface(x, y) + 0.44]
      }
      strand(
        'Flax',
        path,
        (t) => 0.03 + 0.46 * sin(PI * t) ** 0.4,
        tone(0x8f572f, 0.65 + rand() * 0.6),
        head,
        16,
        5,
      )
    }
  }
  for (const upper of [false, true]) {
    grid(
      'Skin',
      46,
      10,
      (u, t) => {
        const x = 50 * u - 25,
          q = 1 - (x / 25) ** 2
        const y = lips(x) + t * q * (upper ? 5.4 + 1.68 * bell((abs(x) - 6) / 4) : -7.7)
        return [
          x,
          y + 1580,
          surface(x, y) + 0.2 + q * (1 - t * t) * (2.5 + 2 * sin(t * PI)),
          tone(upper ? 0xc3655b : 0xe08275, 0.51 + 0.49 * smooth(0, 0.26, t)),
          head,
        ]
      },
      false,
      !upper,
    )
  }
}
