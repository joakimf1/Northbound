// What people have set out of doors in Westreach: the smith's anvil, the
// loom under the eaves, logs the sea has brought, cairns along the way to the
// gully, and the vein of clear stone by the springs.
import * as T from 'three'
import { crafted } from '../world/craft.ts'
import { palette, type Joinery } from '../world/joinery.ts'
import type { Ground } from './ground.ts'
import { ways } from './land.ts'
import { anvil, logs, loom, vein } from './spots.ts'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const grey = 0x8b8070

function smithy(j: Joinery, y: number) {
  const { x, z } = anvil, iron = new T.Color(0x4a4744)
  j.log(v(x, y - 0.15, z), v(x, y + 0.5, z), 0.24, j.tone(palette.dark), { sides: 14, joints: 2 })
  // Anvil: a square block with a horn.
  j.piece('plain', v(x, y + 0.5, z - 0.02), v(x, y + 0.69, z - 0.02), v(0, 0, 1), v(1, 0, 0), [0.11, 0.075], iron, { end: [0.17, 0.085] })
  j.piece('plain', v(x, y + 0.66, z + 0.14), v(x, y + 0.67, z + 0.4), v(1, 0, 0), v(0, 1, 0), [0.07, 0.045], iron, { end: [0.012, 0.012] })
  // The hearth, waist high, with its bellows stone and coals.
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 9; i++) {
      const a = ((i + row / 2) / 9) * Math.PI * 2
      j.rock(x + 0.35 + Math.cos(a) * 0.46, y + 0.1 + row * 0.24, z - 1.35 + Math.sin(a) * 0.4, 0.36, 0.29, 0.28, (i + row) % 3 ? 0x605a52 : 0x4b4641, -a)
    }
  for (let i = 0; i < 14; i++) j.ball('plain', v(x + 0.35 + Math.cos(i * 2.4) * 0.05 * Math.sqrt(i), y + 0.72, z - 1.35 + Math.sin(i * 2.4) * 0.05 * Math.sqrt(i)), 0.055, new T.Color(i % 3 ? 0x241d1a : 0x9c3f16), { sides: 7 })
  j.barrel(x + 0.9, y - 0.02, z + 0.2, 0.62, 0.26)
}

/** An upright loom, leaning on the south wall of the loom house. */
function weaving(j: Joinery, y: number) {
  const { x, z } = loom, top = 1.86, lean = 0.42, at = (u: number, h: number, off = 0) => v(x + u, y + h, z + 0.62 - (lean * h) / top + off)
  for (const s of [-1, 1]) j.log(at(s * 0.86, -0.1), at(s * 0.86, top + 0.14), 0.045, j.tone(palette.warm), { sides: 8, joints: 2 })
  j.log(at(-1.02, top), at(1.02, top), 0.06, j.tone(palette.warm), { sides: 9, joints: 2 })
  for (const h of [0.62, 0.98]) j.log(at(-0.92, h, 0.06), at(0.92, h, 0.06), 0.024, j.tone(palette.warm), { sides: 6, joints: 1 })
  // The finished cloth above, warp threads and their weights below.
  const brown = new T.Color(0x7d6449), band = new T.Color(0x7c3424), pale = new T.Color(0xb3a283), rows = j.plain ? 5 : 26
  j.sheet('cloth', Array.from({ length: rows + 1 }, (_, k) => Array.from({ length: 13 }, (_, i) => at((i / 12 - 0.5) * 1.5, top - (k / rows) * 0.78, 0.055 + 0.006 * Math.sin(k + i)))),
    (k) => (k % 9 === 4 ? band : k % 9 === 3 || k % 9 === 5 ? pale : brown).clone(), false)
  if (!j.plain) for (let i = 0; i < 30; i++) {
    const u = (i / 29 - 0.5) * 1.48
    j.log(at(u, top - 0.77, 0.055), at(u, 0.3, i % 2 ? 0.14 : 0.02), 0.0045, new T.Color(0xa8977a), { sides: 4, joints: 1, crook: 0, groove: 0, caps: false })
    if (i % 3 !== 1) continue
    const w = at(u, 0.25, i % 2 ? 0.14 : 0.02)
    j.turned('stone', w.x, w.y, w.z, [[0.02, -0.04], [0.055, -0.02], [0.055, 0.03], [0.02, 0.045]], new T.Color(0x8b7a66), 10)
  }
}

function cairn(j: Joinery, x: number, y: number, z: number, seed: number) {
  for (let row = 0; row < 5; row++) {
    const count = Math.max(1, 6 - row * 1.4 | 0), r = 0.34 * (1 - row / 5)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + row + seed
      j.rock(x + Math.cos(a) * r, y + 0.1 + row * 0.2, z + Math.sin(a) * r, 0.42 - row * 0.04, 0.24, 0.36 - row * 0.03, (i + row) % 3 ? 0x6b6963 : 0x57564f, a + seed)
    }
  }
}

function spar(j: Joinery, ground: Ground) {
  const { x, z } = vein
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = 0.32 * Math.sqrt(i), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.7
    j.rock(px, ground.at(px, pz) + 0.22 - r * 0.12, pz, 1 - r * 0.3, 0.8 - r * 0.28, 0.85 - r * 0.2, i % 3 ? 0x5a5550 : 0x6e6157, a)
  }
  // Slanting blocks of clear stone in the cracks.
  for (let i = 0; i < (j.plain ? 6 : 17); i++) {
    const a = i * 2.13, r = 0.16 + 0.05 * i, px = x + Math.cos(a) * r, pz = z + 0.2 + Math.sin(a) * r * 0.75, y = ground.at(px, pz) + 0.7 - r * 0.62, s = 0.07 + 0.05 * j.rng()
    const up = v(0.5 * Math.cos(a * 3), 1, 0.5 * Math.sin(a * 2)).normalize(), side = v(Math.cos(a), 0.3, Math.sin(a)).cross(up).normalize()
    j.piece('plain', v(px, y - s, pz), v(px, y - s, pz).addScaledVector(up, s * 2.4), side, up.clone().cross(side), [s, s * 0.8], new T.Color(i % 4 ? 0xdfe9ea : 0xf4efe2), { rough: 0 })
  }
}

export function sites(ground: Ground) {
  const root = new T.Group()
  root.name = 'westreach:sites'
  root.add(crafted(8301, (j) => smithy(j, ground.at(anvil.x, anvil.z)), { name: 'westreach:smithy', reach: 26 }))
  root.add(crafted(8302, (j) => weaving(j, ground.at(loom.x, loom.z + 0.5)), { name: 'westreach:loom', reach: 26 }))
  root.add(crafted(8303, (j) => {
    for (const l of logs) {
      const c = Math.cos(l.yaw) * l.long * 0.5, s = Math.sin(l.yaw) * l.long * 0.5, a = v(l.x - c, 0, l.z - s), b = v(l.x + c, 0, l.z + s)
      for (const p of [a, b]) p.y = ground.at(p.x, p.z) + 0.12
      j.log(a, b, 0.2, j.tone(0x9c948a, 0.1), { sides: 14, joints: 5 })
      // A stub of root still on it.
      for (let k = 0; k < 4; k++) j.log(b, b.clone().add(v(Math.cos(l.yaw + k * 1.7 - 2.4) * 0.5, 0.1 + 0.2 * Math.sin(k * 2), Math.sin(l.yaw + k * 1.7 - 2.4) * 0.5)), 0.07, j.tone(grey, 0.1), { sides: 7, joints: 2 })
    }
  }, { name: 'westreach:driftwood', reach: 30 }))
  // Cairns mark the way up through the gully, where snow would hide it.
  root.add(crafted(8304, (j) => {
    ways.gully!.forEach(([x, z], i) => {
      if (i < 5 || i % 2) return
      const px = x + 1.7, pz = z + 0.6
      cairn(j, px, ground.at(px, pz) - 0.06, pz, i)
    })
  }, { name: 'westreach:cairns', reach: 60 }))
  root.add(crafted(8305, (j) => spar(j, ground), { name: 'westreach:vein', reach: 30 }))
  return root
}
