import {
  abs,
  sin,
  cos,
  tau,
  PI,
  sqrt,
  smooth,
  bell,
  tone,
  root,
  head,
  hips,
  chest,
  mix,
  joint,
  grid,
  oval,
  profile,
  strand,
} from './mesh.mjs'

const linen = 0xffefd0,
  sea = 0x326966,
  amber = 0xffc360,
  rust = 0x903c21,
  skin = 0xf6bd9c
const gown = [
  [97, 302, 241, 0],
  [231, 270, 218, 0],
  [604, 217, 168, 0],
  [858, 196, 149, -11],
  [970, 166, 128, -9],
  [1060, 141, 101, 0],
  [1135, 148, 106, 2],
  [1240, 177, 138, 16],
  [1287, 178, 128, 14],
  [1351, 182, 98, 0],
  [1388, 180, 88, -5],
  [1412, 145, 77, -8],
  [1445, 64, 58, -10],
  [1455, 41, 42, -9],
]
const bind = (y) => (y < 900 ? mix(root, hips, smooth(120, 891, y)) : mix(hips, chest, smooth(1010, 1230, y)))
function cloth(a, y, lift = 0) {
  const [w, d, c] = profile(gown, y)
  const pleat =
    sin(17 * a + sin(a * 4 + y * 0.004)) + 0.68 * sin(27 * a - 0.004 * y) + 0.48 * sin(37 * a + 2 * sin(a * 7))
  const ripple = (9 * smooth(990, 160, y) + 1.5) * pleat + 2 * sin(0.034 * y + 4 * a)
  const x = (w + ripple + lift) * sin(a)
  const relief = 10 * bell((abs(x) - 75) / 50, (y - 1253) / 55) * smooth(0, 0.8, cos(a))
  let z = c + (d + ripple + lift) * cos(a) + relief
  const hollow =
    cos(a) < 0 ? sqrt((x / 92) ** 2 + ((y - 1238) / 174) ** 2) + 0.026 * sin(0.096 * y + 0.024 * x) : 2
  if (hollow < 1.13) z += smooth(1.07, 0.52, hollow) * 116
  return [x, y + smooth(510, 100, y) * (12 * sin(a * 5) + 24 * cos(a)), z, hollow, pleat]
}
export function linenDress() {
  grid('Linen', 132, 94, (u, v) => {
    const a = tau * u,
      y = 105 + 1350 * v,
      [x, h, z, r, p] = cloth(a, y)
    const shade = (0.88 + 0.067 * p) * (0.69 + 0.31 * smooth(0, 145, h))
    const col = tone(y > 1305 ? linen : sea, shade)
    if (r < 1.09) col.lerp(tone(0x160f0b, 0.32 + 0.76 * r), smooth(1.09, 0.94, r))
    return [x, h, z, col, bind(y)]
  })
  // Tablet woven border. A row of gold lozenges between two madder bands.
  function border(y, width, repeat, base) {
    grid('Linen', repeat * 10, 10, (u, v) => {
      const h = y + v * width
      const [x, yy, z, r] = cloth(tau * u, h, 5)
      const lozenge = abs(((u * repeat) % 1) - 0.5) + abs(0.5 - v) * 1.44
      const edge = abs(v - 0.5)
      const color =
        edge > 0.42
          ? 0x45261b
          : edge > 0.36 || abs(lozenge - 0.4) < 0.075
            ? amber
            : lozenge < 0.16
              ? linen
              : base
      return [x, yy, z, r < 1.03 ? 0x130c09 : color, bind(h)]
    })
  }
  border(123, 49, 38, rust)
  border(1044, 49, 26, 0x65341d)
  border(1285, 32, 23, rust)
  for (const s of [-1, 1]) {
    // Apron straps, bronze pins and a string of glass beads.
    grid(
      'Linen',
      10,
      20,
      (u, t) => {
        const a = s * (0.54 + 0.38 * t + (u - 0.5) * 0.29)
        const [x, y, z] = cloth(a, 1298 + 124 * t, 5)
        return [x, y, z, abs(u - 0.5) === 0.4 ? amber : sea, chest]
      },
      false,
      s < 0,
    )
    const [x, y, z] = cloth(s * 0.585, 1315, 10)
    oval('Bronze', [x, y, z], [22, 33, 12], 0xb57436, chest, 24)
    oval('Bronze', [x, y, z + 10], [14, 23, 6], amber, chest)
    oval('Eye', [x, y, z + 15], [8, 14, 4], 0x35716c, chest)
    for (let k = 0; k < 12; k++)
      oval(
        'Bronze',
        [x + 17 * sin((tau * k) / 12), y + 25 * cos((tau * k) / 12), z + 9],
        [2, 2, 2],
        amber,
        chest,
        7,
        4,
      )
  }
  for (let k = 0; k <= 26; k++) {
    const t = k / 26
    const [x, y, z] = cloth((t - 0.5) * 1.13, 1288 - 41 * sin(PI * t), 14)
    const r = k === 13 ? 8 : 4
    oval(k % 2 ? 'Eye' : 'Bronze', [x, y, z], [r, r * 1.33, r], k % 2 ? 0x548a83 : amber, chest, 10, 6)
  }
  // Neck and collar.
  grid('Skin', 40, 12, (u, t) => {
    const a = u * tau,
      r = 42 + 9 * (1 - t) ** 3
    return [
      r * sin(a),
      1417 + t * 131,
      r * cos(a) + t * 13,
      tone(skin, 0.73 + 0.22 * sin(t * PI)),
      mix(chest, head, smooth(0.37, 1, t)),
    ]
  })
  border(1421, 11, 14, rust)
  grid('Linen', 54, 6, (u, t) => [
    sin(tau * u) * (68 - 22 * t),
    1437 + t * 27,
    cos(tau * u) * (69 - 23 * t) - 5 + 5 * t,
    tone(linen, 0.95 - 0.23 * sin(t * 10)),
    chest,
  ])
  for (let i = 0; i < 3; i++) oval('Bronze', [0, 1396 - i * 22, 90 + i * 6], [5, 5, 5], amber, chest, 12, 6)
  for (const s of [-1, 1]) {
    sleeve(s)
    foot(s)
  }
}
function sleeve(s) {
  const arm = joint(s === 1 ? 'ArmL' : 'ArmR', chest, s * 172, 1367, 0)
  const elbow = joint(s === 1 ? 'ElbowL' : 'ElbowR', arm, s * 224, 1098, -8)
  const rows = [
    [791, 246, 31, 77],
    [822, 246, 35, 68],
    [865, 248, 54, 48],
    [1030, 234, 51, 1],
    [1098, 224, 59, -8],
    [1215, 210, 52, -4],
    [1331, 181, 65, 0],
    [1379, 174, 55, 0],
    [1409, 152, 13, 0],
  ]
  grid('Linen', 40, 51, (u, v) => {
    const y = 791 + 618 * v,
      a = tau * u
    const [x, r, z] = profile(rows, y)
    const fold =
      sin(a * 10 + y * 0.011) + 0.61 * sin(a * 6 - y * 0.073) + sin(a * 2 + y * 0.12) * bell((y - 1077) / 65)
    const w = r + fold * (y < 840 ? 1 : 3.6)
    const band = v < 0.078
    const color = band ? (v < 0.016 || v > 0.058 || cos(a * 10) > 0.5 ? amber : rust) : linen
    return [
      s * x + w * sin(a),
      y,
      z + w * cos(a) * 1.14,
      tone(color, 0.85 + 0.12 * fold),
      y > 1200 ? mix(chest, arm, smooth(1400, 1280, y)) : mix(arm, elbow, smooth(1165, 1032, y)),
    ]
  })
  const palm = [
    [696, 6, 22, 87],
    [705, 16, 34, 87],
    [729, 19, 38, 89],
    [758, 18, 31, 87],
    [779, 19, 28, 82],
    [805, 24, 31, 77],
  ]
  grid('Skin', 22, 15, (u, t) => {
    const y = 696 + t * 109,
      [w, d, z] = profile(palm, y)
    return [s * 247 + w * sin(tau * u), y, z + d * cos(tau * u), tone(skin, 0.86 + 0.12 * t), elbow]
  })
  for (let i = 0; i < 4; i++) {
    const len = [70, 77, 72, 56][i]
    const path = (t) => [s * (247 - 23 * t * t + i * 1.3), 718 - len * t, 115 - i * 17 - 15 * t * t]
    strand(
      'Skin',
      path,
      (t) => 9.2 - 2.5 * t + 0.47 * sin(t * 15),
      (u, t) => tone(skin, 0.91 + 0.06 * cos(t * 18)),
      elbow,
      12,
      10,
    )
    oval('Skin', path(1), [7, 7, 7], skin, elbow, 10, 6)
    const [x, y, z] = path(0.94)
    oval('Skin', [x + s * 5.2, y - 3, z], [2, 5, 4], 0xffd0b0, elbow, 10, 6)
  }
  const thumb = (t) => [s * (241 - 19 * t), 760 - 60 * t, 101 + 28 * sin(t * 1.9)]
  strand('Skin', thumb, (t) => 14 - 5 * t, skin, elbow, 10, 10)
  oval('Skin', thumb(1), [9, 10, 9], skin, elbow)
}
function foot(s) {
  const x = s * 97,
    z = s === 1 ? 23 : -32
  const ankle = joint(s === 1 ? 'FootL' : 'FootR', root, x, 52, z)
  oval('Skin', [x, 143, z - 24], [43, 133, 43], skin, ankle)
  grid(
    'Skin',
    32,
    22,
    (u, t) => {
      const a = tau * u,
        [w, h, d] = profile(
          [
            [-80, 4, 4, 33],
            [-52, 34, 35, 36],
            [10, 40, 39, 44],
            [88, 48, 26, 28],
            [132, 42, 17, 18],
            [145, 3, 4, 17],
          ],
          t * 225 - 80,
        )
      return [
        x + w * sin(a) + s * t * 16,
        d + Math.min(d, h) * cos(a),
        z + t * 225 - 80,
        tone(skin, 0.8 + 0.16 * t),
        ankle,
      ]
    },
    true,
    true,
  )
  for (let i = 0; i < 5; i++) {
    const r = 12 - i * 1.25
    oval('Skin', [x + s * (i * 19 - 23), r + 2, z + 149 - 8 * i], [r, r, 28 - 2 * i], skin, ankle, 12, 8)
  }
}
