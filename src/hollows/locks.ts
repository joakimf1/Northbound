import * as T from 'three'
import { stele, braid, cofferLid } from './carving.ts'
import { Joinery } from '../world/joinery.ts'
import { villageMaterials } from '../world/village-materials.ts'
import type { GameState } from '../save/session.ts'
import { pillars, coffers, progress } from './trials.ts'
import { bed } from './layout.ts'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
function glyph(i: number) {
  const g = new T.Group(),
    ink = new T.MeshStandardMaterial({ color: 0xe4b576, metalness: 0.37, roughness: 0.54, emissive: 0xff9e45 })
  function line(x: number, y: number, a: number, b: number) {
    const cut = new T.Mesh(new T.CylinderGeometry(0.017, 0.019, Math.hypot(a - x, b - y), 10), ink)
    cut.rotation.z = Math.atan2(b - y, a - x) - Math.PI / 2
    cut.position.set((x + a) / 2, (y + b) / 2, 0)
    g.add(cut)
  }
  if (i === 0) {
    g.add(new T.Mesh(new T.TorusGeometry(0.134, 0.018, 10, 36), ink))
    for (let k = 0; k < 8; k++) {
      const x = Math.sin((k * Math.PI) / 4),
        y = Math.cos((k * Math.PI) / 4)
      line(0.18 * x, 0.18 * y, 0.265 * x, 0.265 * y)
    }
  } else {
    line(-0.1, 0.32, -0.1, -0.32)
    if (i === 1) {
      line(-0.1, 0.19, 0.15, 0)
      line(0.15, 0, -0.1, -0.19)
    } else {
      line(-0.24, 0.19, 0.04, 0.05)
      line(-0.24, -0.05, 0.04, -0.19)
    }
  }
  return { g, ink }
}
export function locks(parent: T.Group) {
  const j = new Joinery(432),
    materials = villageMaterials()
  const trim = braid()
  const runes = pillars.map(({ x, z, i, trial }) => {
    const y = bed(x, z)
    const stone = new T.Mesh(stele(x), materials.stone)
    stone.position.set(x, y + 0.78, z)
    if (trial.side < 0) stone.rotation.y = Math.PI
    parent.add(stone)
    for (let k = 0; k < 13; k++) {
      const a = (k * 2 * Math.PI) / 13
      const px = x + 0.58 * Math.cos(a),
        pz = z + 0.4 * Math.sin(a)
      j.rock(
        px,
        bed(px, pz) + 0.025,
        pz,
        0.18 + j.rng() * 0.18,
        0.12 + j.rng() * 0.17,
        0.19 + j.rng() * 0.14,
        0x5e6056,
        a,
      )
    }
    const { g, ink } = glyph(i)
    g.add(trim.clone())
    g.position.set(x, y + 0.91, z + trial.side * 0.331)
    if (trial.side < 0) g.rotation.y = Math.PI
    parent.add(g)
    return (game: GameState, time: number) => {
      const lit = progress(game, trial) > trial.order.indexOf(i as 0 | 1 | 2)
      ink.emissiveIntensity = lit ? 2.5 + 0.25 * Math.sin(time * 3 + i) : 0.19
    }
  })
  const metal = new T.MeshStandardMaterial({ color: 0xb68747, metalness: 0.63, roughness: 0.37 })
  const lids = coffers.map(({ x, z, trial }) => {
    const y = bed(x, z)
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        j.board(x, y + 0.13 + k * 0.136, z + s * 0.36, 1.47, 0.132, 0.09, 0x764425)
        j.board(x + s * 0.687, y + 0.13 + k * 0.136, z, 0.085, 0.132, 0.66, 0x553824)
      }
      for (const t of [-1, 1]) j.board(x + s * 0.47, y + 0.33, z + t * 0.42, 0.091, 0.62, 0.045, 0x9d7138)
    }
    j.board(x, y + 0.12, z, 1.32, 0.1, 0.7, 0x211508)
    j.board(x, y + 0.49, z + trial.side * 0.431, 0.21, 0.26, 0.07, 0xc7924f)
    const lid = cofferLid(trial.side)
    lid.position.copy(v(x, y + 0.65, z - trial.side * 0.405))
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        j.log(
          v(x + s * 0.47, y + 0.13 + k * 0.136, z + trial.side * 0.428),
          v(x + s * 0.47, y + 0.13 + k * 0.136, z + trial.side * 0.462),
          0.019,
          j.tone(0xc38b45),
          { sides: 16, joints: 1, crook: 0 },
        )
      }
    }
    const pull = new T.Mesh(new T.TorusGeometry(0.072, 0.013, 12, 32), metal)
    pull.position.set(x, y + 0.419, z + trial.side * 0.471)
    parent.add(pull)
    j.log(
      v(x, y + 0.502, z + trial.side * 0.434),
      v(x, y + 0.502, z + trial.side * 0.49),
      0.026,
      j.tone(0xc39155),
      { sides: 20, joints: 1, crook: 0 },
    )
    parent.add(lid)
    return (game: GameState, dt: number) => {
      const n = progress(game, trial)
      const angle = -trial.side * (n === 4 ? 1.68 : n === 3 ? 0.25 : 0)
      lid.rotation.x += (angle - lid.rotation.x) * (1 - Math.exp(-dt * 5))
    }
  })
  for (const [finish, g] of j.build()) parent.add(new T.Mesh(g, materials[finish]))
  return (game: GameState, dt: number, time: number) => {
    runes.forEach((draw) => draw(game, time))
    lids.forEach((draw) => draw(game, dt))
  }
}
