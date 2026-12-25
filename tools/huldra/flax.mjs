import { sin, cos, PI, tau, rand, smooth, tone, strand, grid, head, chest, joint, mix } from './mesh.mjs'

const gold = 0xffcc79
// A centre part, two swept temples and tapered locks. Keep the middle of
// the back clear so the bark is visible when she turns.
export function flax() {
  for (const s of [-1, 1]) {
    const end = joint('Curl' + (s < 0 ? 'R' : 'L'), chest, s * 112, 1440, 0)
    function scalp(t, u) {
      const angle = -0.007 + t * 1.88,
        b = u * 3.26 - 1.01 - 0.09 * t
      const r = 1 + 0.025 * sin(u * 98 + angle * 4) + 0.012 * cos(u * 277)
      return [s * 89 * sin(angle) * r, 1584 + 126 * cos(angle) * cos(b) * r, 125 * cos(angle) * -sin(b) * r - 4]
    }
    grid(
      'Flax',
      96,
      30,
      (u, t) => [
        ...scalp(t, u),
        tone(gold, 0.6 + 0.14 * cos(u * 221) + 0.12 * sin(u * 104 + t * 4)),
        head,
        u * 3,
        t,
      ],
      false,
      s === 1,
    )
    for (let i = 0; i < 31; i++) {
      const u = (i + rand()) / 31
      const gloss = 0.5 + 0.43 * rand()
      strand(
        'Flax',
        (t) => scalp(t, u + 0.008 * sin(t * 9 + i)),
        (t) => 0.25 + 6.8 * sin(t * PI) ** 0.55,
        (a, t) =>
          tone(gold, gloss * (0.87 - 0.18 * cos(tau * 3 * a) + 0.14 * sin(t * 14 + i) + 0.1 * sin(a * 29))),
        head,
        23,
        7,
        0.72,
      )
    }
    const fibre = (t) => mix(head, end, smooth(0.08, 0.53, t))
    // Short underlayer along the nape beneath the longer curtains of hair.
    for (let i = 0; i < 11; i++) {
      const a = ((s * (i + 0.16)) / 11) * 1.39
      strand(
        'Flax',
        (t) => [
          (60 + 32 * smooth(0, 0.36, t)) * sin(a + 0.35 * s * t * t),
          1620 - 192 * t - 38 * t * sin(a) ** 2,
          -cos(a) * (102 + 28 * sin(t * PI)) + 7 * sin(i + t * 7),
        ],
        (t) => 15 * smooth(0, 0.32, t) * (1 - t ** 5) + 0.2,
        (u, t) => tone(gold, 0.55 + 0.16 * cos(25 * u) + 0.09 * sin(t * 16 + i)),
        fibre,
        18,
        9,
      )
    }
    for (let i = 0; i < 3; i++) {
      strand(
        'Flax',
        (t) => [
          s * (49 + 25 * sin(t * 3.9) + i * 4 + 17 * t),
          1640 - 205 * t,
          76 + 12 * cos(t * 12 + i * 0.4) + 21 * t,
        ],
        (t) => 0.12 + (3 - i) * sin(t * PI) ** 0.62,
        tone(gold, 0.8 + 0.1 * i),
        fibre,
        28,
        7,
      )
    }
    for (let i = 0; i < 21; i++) {
      const u = i / 20,
        front = i < 7,
        phase = i * 2.14
      const length = 360 + 146 * rand() + 52 * sin(PI * u)
      const path = (t) => {
        const wave = sin(t * 14 + phase * 0.26)
        return [
          s *
            (39 +
              smooth(0, 0.22, t) * 45 +
              smooth(0.2, 0.6, t) * (29 + 12 * wave + 17 * sin(phase) + 14 * sin(t * 6 + phase))),
          1660 - length * t + 9 * sin(phase),
          20 -
            55 * u +
            smooth(0, 0.22, t) * (31 - 97 * u) +
            smooth(0.28, 0.61, t) * (front ? 76 + 12 * cos(phase) : -75 + 14 * sin(phase)) +
            9 * cos(15 * t + phase * 0.29),
        ]
      }
      const gloss = 0.54 + rand() * 0.42
      const width = (t) => (1 - t ** 3) * (15 + 4 * sin(phase + 4 * t)) + 0.19
      strand(
        'Flax',
        path,
        width,
        (a, t) =>
          tone(
            gold,
            gloss *
              (0.78 + 0.17 * sin(6 * t + phase) + 0.14 * cos(a * 31 + 3 * t) + 0.14 * sin(a * 46 - 7 * t)),
          ),
        fibre,
        42,
        12,
        0.87,
      )
      for (let k = 0; k < 2; k++) {
        const rad = rand() * tau
        strand(
          'Flax',
          (t) => {
            const [x, y, z] = path(t),
              a = rad + 3 * t,
              r = width(t) * 1.04 + 3 * sin(PI * t)
            return [x + r * cos(a), y, z + r * sin(a)]
          },
          (t) => 0.78 * (1 - t) + 0.14,
          tone(0xffdf91, gloss),
          fibre,
          21,
          4,
        )
      }
    }
    // Interlaced temple braid.
    for (let i = 0; i < 3; i++) {
      strand(
        'Flax',
        (t) => {
          const f = t * 39 + (tau * i) / 3
          const [x, y, z] = scalp(0.76 * t, 0.044)
          return [x * 1.05 + s * 2 * cos(f), y + 5 * sin(f), z + 6 * cos(f) + 4 - 22 * (1 - smooth(0, 0.17, t))]
        },
        (t) => 0.1 + 4.6 * smooth(0, 0.12, t) * smooth(1, 0.86, t),
        (a, t) => tone(gold, 0.65 + 0.23 * cos(a * 19) + 0.13 * cos(t * 36)),
        head,
        80,
        10,
      )
    }
  }
}
