import * as T from 'three'
import { hut } from './cove.ts'
import { lamps as lampLevel } from './daylight.ts'
import { crafted } from './craft.ts'
import { Joinery, palette, type Roof } from './joinery.ts'
import { portal } from './longhouse.ts'
import { villageMaterials } from './village-materials.ts'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const stain = 0x40545a

/** The lodge by the trail: crossed logs under a deep turf roof, its gable with
 * the door and two lit windows turned inland, and the lanterns of the village. */
export function lodge() {
  const root = new T.Group()
  const { x, y, z } = hut
  const front = z + 3.53
  // Built with the ridge along x and turned: -x becomes the front (+z), and
  // +z the side toward the trail (+x).
  const frame = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, y, z)
  const w = 6.7, d = 6, h = 2.85, rise = 2.5
  const panes = new Joinery(5)
  root.add(crafted(234, (j) => {
    j.footing(0, 0, w, d, 0.06, () => -0.35, (px, pz) => px < -w / 2 && Math.abs(pz) < 0.7)
    j.logWalls(0, 0, w, d, 0, h, { radius: 0.142, reach: 0.27, tones: [0x6a4c38, 0x86573a] })
    const roof: Roof = { x: 0, y: h + rise + 0.1, z: 0, length: w + 1.6, depth: d + 1.2, drop: (rise * (d / 2 + 0.6)) / (d / 2), sag: 0.07 }
    for (const end of [-1, 1] as const) {
      j.gable((end * w) / 2, 0, d, h, rise + 0.03, end, 0x7a4d33)
      const gx = end * (w / 2 + 0.07), out = v(end, 0, 0)
      j.piece('wood', v(gx, h + 0.02, -d / 2), v(gx, h + 0.02, d / 2), out, v(0, 1, 0), [0.06, 0.11], j.tone(0x9a7044, 0.05))
      for (const s of [-1, 1]) j.piece('wood', v(gx, h + 0.1, s * 1.55), v(gx, h + rise - 0.35, s * 0.12), out, v(0, 0.6, s * 0.8).normalize(), [0.045, 0.07], j.tone(0x9a7044, 0.05))
      for (const [q, r] of [[0, 0.12], [0.5, 0.1], [1, 0.13]] as const)
        for (const s of q ? [-1, 1] : [1]) {
          const py = h + rise * (1 - q) + 0.02 - r * 1.35
          j.log(v(end * (w / 2 - 0.1), py, (s * q * d) / 2), v(end * (w / 2 + 0.72), py, (s * q * d) / 2), r, j.tone(palette.dark, 0.1), { sides: 9, joints: 1 })
        }
    }
    const grass = j.sod(roof, { thick: 0.2, spacing: 0.4 })
    j.bargeboards(roof, { wide: 0.3, cross: 0.55, color: 0x8a6038, cover: 0.27 })
    j.stack(0.65, 1.3, 0.86, 0.82, 4.1, 6.12)
    for (const [dx, dz, a, b] of [[0, -0.31, 0.92, 0.22], [0, 0.31, 0.92, 0.22], [-0.34, 0, 0.2, 0.7], [0.34, 0, 0.2, 0.7]] as const) j.rock(0.65 + dx, 6.16, 1.3 + dz, a, 0.12, b, 0x403b37)

    // The door, its porch, and firewood on either side of it.
    const face = -w / 2 - 0.15
    portal(j, v(face, 0, 0), v(-1, 0, 0), 1.18, 2.08, 0.3, true, false)
    for (let i = 0; i < 6; i++) j.board(face - 0.012, 1.06, (i - 2.5) * 0.197, 0.05, 2.06, 0.19, 0x5b3322)
    for (const t of [0.45, 1.72]) {
      j.board(face - 0.046, t, -0.08, 0.02, 0.07, 0.9, 0x2c2a27, 'plain', 0)
      for (const s of [-1, 1]) j.ring(v(face - 0.05, t + s * 0.05, 0.42), v(-1, 0, 0), v(0, 1, 0), v(0, 0, 1), 0.055, 0.02, new T.Color(0x2c2a27), 'plain')
    }
    j.ring(v(face - 0.05, 1.05, 0.42), v(-1, 0, 0), v(0, 1, 0), v(0, 0, 1), 0.075, 0.02, new T.Color(0x8a7446), 'plain')
    j.rock(face - 0.34, -0.07, 0, 0.6, 0.24, 1.5, 0x85827a)
    for (const s of [-1, 1])
      for (let row = 0; row < 5; row++)
        for (let i = 0; i < 9 - (row % 2); i++) {
          const u = s * (1.2 + i * 0.145 + (row % 2) * 0.07), r = 0.062 + 0.014 * j.rng()
          j.log(v(face - 0.02, 0.05 + row * 0.122, u), v(face - 0.36 - 0.05 * j.rng(), 0.05 + row * 0.122, u), r, j.tone(j.rng() < 0.3 ? 0x8d6d49 : 0x6a5340), { sides: j.rng() < 0.4 ? 4 : 7, joints: 1, groove: 0.2 })
        }

    // Windows: a deep frame round each pane, and shutters on the front.
    const window = (at: T.Vector3, out: T.Vector3, shutters: boolean) => {
      const side = v(0, 1, 0).cross(out), up = v(0, 1, 0)
      const p = (u: number, t: number, q: number) => at.clone().addScaledVector(side, u).addScaledVector(up, t).addScaledVector(out, q)
      if (j.plain) panes.face('plain', [p(-0.36, -0.44, 0.02), p(0.36, -0.44, 0.02), p(0.36, 0.44, 0.02), p(-0.36, 0.44, 0.02)], p(0, 0, -1), new T.Color(1, 1, 1))
      const oak = () => j.tone(0xa2784a, 0.08)
      for (const s of [-1, 1]) {
        j.piece('wood', p(s * 0.41, -0.52, 0.04), p(s * 0.41, 0.52, 0.04), side, out, [0.05, 0.07], oak())
        j.piece('wood', p(-0.52, s * 0.49, 0.05), p(0.52, s * 0.49, 0.05), out, up, [s < 0 ? 0.12 : 0.085, 0.05], oak())
        if (!shutters) continue
        for (let k = 0; k < 3; k++) j.piece('wood', p(s * (0.52 + k * 0.115), -0.46, 0.045), p(s * (0.52 + k * 0.115), 0.46, 0.045), side, out, [0.054, 0.018], j.tone(stain, 0.14))
        for (const t of [-0.3, 0.3]) j.piece('wood', p(s * 0.47, t, 0.075), p(s * 0.8, t, 0.075), out, up, [0.012, 0.032], j.tone(palette.dark, 0.1))
      }
      for (const t of [-0.12, 0.12]) j.piece('wood', p(-0.36, t * 1.25, 0.035), p(0.36, t * 1.25, 0.035), out, up, [0.012, 0.011], new T.Color(palette.tar))
      for (const u of [-0.12, 0.12]) j.piece('wood', p(u, -0.44, 0.035), p(u, 0.44, 0.035), side, out, [0.011, 0.012], new T.Color(palette.tar))
    }
    for (const s of [-1, 1]) {
      window(v(face, 1.49, s * 1.86), v(-1, 0, 0), true)
      window(v(s * 1.61, 1.46, d / 2 + 0.15), v(0, 0, 1), false)
    }
    return grass
  }, { frame, name: 'ravnhavn:lodge' }))
  const hot = new T.MeshBasicMaterial({ color: new T.Color(2.8, 1.26, 0.3) })
  const pane = new T.Mesh(panes.build(frame).get('plain')!, hot)
  root.add(pane)
  // Lamp posts and lantern cages, in the village's own coordinates.
  const posts = new Joinery(235)
  const beam = (px: number, py: number, pz: number, bw: number, bh: number, bd: number, color: number) => posts.board(px, py, pz, bw, bh, bd, color, 'plain', 0)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  // Falls away steeply and ends without an edge.
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    gradient.addColorStop(t, `rgba(255,${Math.round(214 - 96 * t ** 0.5)},${Math.round(150 - 108 * t ** 0.5)},${(0.9 * (1 - t) ** 4 + 0.1 * (1 - t) ** 2).toFixed(4)})`)
  }
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const glow = new T.SpriteMaterial({
    map: new T.CanvasTexture(canvas),
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const lamps: T.PointLight[] = []
  const glass = new T.MeshBasicMaterial({
    color: 0xff902f,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  })
  function lantern(X: number, Y: number, Z: number, intensity: number) {
    const bulb = new T.Mesh(new T.CylinderGeometry(0.107, 0.14, 0.32, 8), glass)
    bulb.position.set(X, Y, Z)
    root.add(bulb)
    for (const sign of [-1, 1])
      beam(X, Y + sign * 0.18, Z, 0.32, 0.055, 0.32, 0x291e18)
    for (const dx of [-0.1, 0.1])
      for (const dz of [-0.1, 0.1])
        beam(X + dx, Y, Z + dz, 0.021, 0.35, 0.021, 0x2d2420)
    const light = new T.PointLight(0xffa35c, intensity * 0.78, 9.5, 1.7)
    light.position.set(X, Y, Z)
    light.userData.power = light.intensity
    lamps.push(light)
    root.add(light)
    const halo = new T.Sprite(glow)
    halo.position.copy(light.position)
    halo.scale.setScalar(2)
    root.add(halo)
  }
  // Hung from the ridge of the porch.
  lantern(x, y + 2.02, front + 0.68, 16)
  beam(x, y + 2.42, front + 0.68, 0.014, 0.44, 0.014, 0x221c17)
  for (const [X, Z] of [
    [-2.25, 6],
    [2.45, 16],
    [-1.21, -5.6],
  ] as const) {
    const Y = Z === 16 ? 3.52 : Z === 6 ? 2.64 : 1.88
    if (Z > 0) {
      posts.log(v(X, Y - 2.4, Z), v(X, Y - 0.2, Z), 0.075, posts.tone(palette.grey, 0.05), { sides: 9, joints: 4, crook: 0.05, groove: 0 })
      for (let i = 0; i < 5; i++) posts.rock(X + 0.15 * Math.sin(i * 1.26), Y - 2.02, Z + 0.15 * Math.cos(i * 1.26), 0.2, 0.17, 0.18, palette.stone)
    }
    lantern(X, Y, Z, 17)
  }
  for (const [finish, geometry] of posts.build()) {
    const mesh = new T.Mesh(geometry, villageMaterials()[finish])
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  return {
    root,
    lamps,
    update(t: number) {
      glow.opacity = lampLevel.value
      hot.color.setRGB(
        0.08 + 2.72 * lampLevel.value,
        0.052 + 1.21 * lampLevel.value,
        0.036 + 0.264 * lampLevel.value,
      )
      glass.opacity = 0.08 + 0.24 * lampLevel.value
      lamps.forEach((l, i) => {
        l.intensity =
          l.userData.power *
          lampLevel.value *
          (1 + 0.075 * Math.sin(8 * t + i) + 0.05 * Math.cos(15 * t))
      })
    },
  }
}
