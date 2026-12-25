import { sin, cos, tau, PI, smooth, rand, tone, hips, chest, mix, joint, strand } from './mesh.mjs'

// Bark curls in around the opening, like the rim of a lightning-struck tree.
export function hollow() {
  for (let i = 0; i < 27; i++) {
    const a = (tau * i) / 27,
      length = 0.58 + 0.45 * rand()
    const color = tone(i % 4 === 0 ? 0x977449 : 0x6b4427, 0.6 + rand() * 0.82)
    strand(
      'Bark',
      (t) => {
        const b = a + t * length - 0.5 + 0.021 * sin(15 * t + a)
        const r = 0.87 + 0.12 * sin(i * 3.31) + 0.06 * sin(t * PI * 3)
        return [
          99 * r * sin(b),
          1238 + 177 * r * cos(b),
          -112 + 26 * cos(b) - 10 * sin(i * 1.3) + 54 * (1 - t) ** 3,
        ]
      },
      (t) => 0.5 + 11 * sin(t * PI) ** 0.76,
      color,
      chest,
      16,
      9,
    )
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const depth = 25 * rand()
      strand(
        'Bark',
        (t) => [s * (71 + 18 * sin(i * 2.1) + 13 * cos(t * 7 + i)), 1370 - t * 287, -96 + depth - 22 * t],
        (t) => 0.4 + (8 + 4 * cos(i)) * sin(t * PI),
        tone(0x61432a, 0.68 + 0.45 * rand()),
        chest,
        24,
        9,
      )
    }
}

export function tail() {
  const path = (t) => [-223 * t * t + 67 * sin(t * PI), 927 - 553 * t, -124 - 243 * sin(t * 1.71) + 64 * t ** 3]
  const base = joint('Swish', hips, ...path(0))
  const mid = joint('Sweep', base, ...path(0.43))
  const end = joint('Brush', mid, ...path(0.85))
  const skin = (t) => (t < 0.46 ? mix(base, mid, smooth(0.1, 0.46, t)) : mix(mid, end, smooth(0.53, 0.92, t)))
  strand(
    'Flax',
    path,
    (t) => 20 - 9 * t,
    (a, t) => tone(0x92502b, 0.76 + 0.14 * cos(a * 26) - 0.3 * t),
    skin,
    32,
    16,
  )
  const [x, y, z] = path(0.98)
  for (let i = 0; i < 19; i++) {
    const a = (tau * i) / 19,
      l = 108 + 50 * rand()
    strand(
      'Flax',
      (t) => {
        const r = 10 + 12 * sin(PI * t)
        return [x - 76 * t + r * sin(a), y - l * t, z + 94 * t + r * cos(a)]
      },
      (t) => 9 * (1 - t ** 2) + 0.15,
      tone(0x432b19, 0.66 + rand()),
      end,
      12,
      7,
    )
  }
}
