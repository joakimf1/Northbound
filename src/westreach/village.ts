// Fossavik as it is seen: the houses, the jetty, the bridge, racks and boats
// on the strand, the fold, the ricks, the beacon on its hill, and the smoke
// and lights that show that people live here.
import * as T from 'three'
import { crafted } from '../world/craft.ts'
import { lamps } from '../world/daylight.ts'
import { Yard, materials } from '../world/fjord-carpentry.ts'
import { jetty as decked } from '../world/jetty.ts'
import { palette, type Joinery } from '../world/joinery.ts'
import { boatOnStocks, lantern } from '../world/workpieces.ts'
import { n } from '../world/cove.ts'
import { beacon, boats, bridge, common, fold, hay, houses, jetty, racks, ramp } from './fossavik.ts'
import type { Ground } from './ground.ts'
import { panes, smokeHole, turfHouse } from './turf-house.ts'
import type { Vapour } from './waters.ts'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const driftwood = 0x8b8070

/** A place in a house's own frame, in the world. */
export function fromHouse(h: (typeof houses)[number], x: number, y: number, z: number) {
  const c = Math.cos(h.yaw), s = Math.sin(h.yaw)
  return { x: h.x + x * c + z * s, y: h.y + y, z: h.z - x * s + z * c }
}
/** Where hearth smoke leaves the roofs, for waters.ts vapours. */
export const smokes = (): Vapour[] => houses.filter((h) => h.kind !== 'boats').map((h) => {
  const hole = smokeHole(h)
  return { ...fromHouse(h, hole.x, hole.y, hole.z), spread: 0.12, size: h.kind === 'hall' ? 1.5 : 1.1, rise: 0.85, life: 6.5, dense: h.kind === 'cell' ? 0.12 : 0.24, count: h.kind === 'hall' ? 26 : 18, smoke: true }
})

function crossing(j: Joinery) {
  const { long, wide, y, run, x, z } = bridge, across = { x: -run.z, z: run.x }
  const at = (u: number, s: number, h: number) => v(x + run.x * u + across.x * s, h, z + run.z * u + across.z * s)
  const top = (u: number) => y + 0.16 * (1 - (u / (long / 2)) ** 2), count = Math.round(long / (j.plain ? 0.8 : 0.25)), step = long / count
  const along = v(run.x, 0, run.z)
  for (let i = 0; i < count; i++) {
    const u = -long / 2 + (i + 0.5) * step, h = top(u) - 0.035
    j.piece('wood', at(u, -wide / 2 - 0.05 * j.rng(), h), at(u, wide / 2 + 0.05 * j.rng(), h), along, v(0, 1, 0), [step / 2 - 0.008, 0.035], j.tone(j.rng() < 0.15 ? 0xa08a68 : 0x7b6d59, 0.16), { rough: 0.004 })
  }
  for (const s of [-1, 1]) {
    // Two driftwood trunks carry it, and a rail leans on posts.
    j.log(at(-long / 2 - 0.5, s * 0.62, y - 0.32), at(0, s * 0.62, y - 0.14), 0.17, j.tone(0x6d6152), { sides: 10, joints: 3 })
    j.log(at(0, s * 0.62, y - 0.14), at(long / 2 + 0.5, s * 0.62, y - 0.32), 0.17, j.tone(0x6d6152), { sides: 10, joints: 3 })
    for (const u of [-0.46, -0.16, 0.16, 0.46]) j.log(at(u * long, s * (wide / 2 + 0.02), y - 0.3), at(u * long, s * (wide / 2 + 0.06), top(u * long) + 0.98), 0.055, j.tone(palette.dark, 0.2), { sides: 7, joints: 2 })
    for (const [a, b] of [[-0.5, 0], [0, 0.5]] as const) j.log(at(a * long, s * (wide / 2 + 0.06), top(a * long) + 0.92), at(b * long, s * (wide / 2 + 0.06), top(b * long) + 0.92), 0.045, j.tone(driftwood, 0.1), { sides: 7, joints: 3 })
    // Stones built up under both ends.
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 5; k++) {
        const p = at(s * (long / 2 - 0.1 - 0.1 * row + 0.1 * j.rng()), (k - 2 + (row % 2) * 0.5) * 0.52, 0)
        j.rock(p.x, y - 0.56 - 0.27 * row, p.z, 0.56 + 0.16 * j.rng(), 0.3, 0.52 + 0.2 * j.rng(), j.rng() < 0.35 ? 0x5f6049 : j.rng() < 0.4 ? 0x5a5955 : 0x74716a, j.rng() * 3)
      }
  }
}

/** A dry-stone ring for the sheep, with a gap for a hurdle. */
function pen(j: Joinery, ground: Ground) {
  const around = Math.round((Math.PI * 2 * fold.r) / (j.plain ? 0.9 : 0.42))
  for (let k = 0; k < 5; k++)
    for (let i = 0; i < around; i++) {
      const a = ((i + (k % 2) / 2) / around) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a - fold.gate), Math.cos(a - fold.gate))) < 0.11) continue
      if (k === 4 && n(i * 0.4, 3) < -0.05) continue
      const r = fold.r + (j.rng() - 0.5) * 0.08, x = fold.x + Math.cos(a) * r, z = fold.z + Math.sin(a) * r
      j.rock(x, ground.at(x, z) + 0.08 + k * 0.23, z, 0.56 - k * 0.04, 0.29, 0.5 - k * 0.03, j.rng() < 0.3 ? 0x6b6f4f : j.rng() < 0.4 ? 0x5d5b56 : 0x77736a, -a + Math.PI / 2)
    }
  const gate = [-0.1, 0.1].map((d) => { const x = fold.x + Math.cos(fold.gate + d) * fold.r, z = fold.z + Math.sin(fold.gate + d) * fold.r; return v(x, ground.at(x, z), z) })
  for (const p of gate) j.log(p.clone().add(v(0, -0.1, 0)), p.clone().add(v(0, 1.3, 0)), 0.06, j.tone(driftwood), { sides: 7, joints: 2 })
  for (const h of [0.35, 0.75, 1.1]) j.log(gate[0]!.clone().add(v(0, h, 0)), gate[1]!.clone().add(v(0, h, 0)), 0.035, j.tone(driftwood), { sides: 6, joints: 1 })
}

/** Hay under turf, tied down with stones on ropes. */
function ricks(j: Joinery, ground: Ground) {
  const straw = new T.Color(0x9a8a52), dry = new T.Color(0x7d6f45), green = new T.Color(0x62683a)
  for (const r of hay) {
    const y = ground.at(r.x, r.z) - 0.1, sides = j.plain ? 10 : 30, high = j.plain ? 6 : 16, wide = r.h * 0.42
    const swell = (t: number) => wide * (t < 0.55 ? 0.86 + 0.26 * Math.sin((t / 0.55) * 1.6) : 1.12 * Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.46) ** 2)))
    j.sheet('cloth', Array.from({ length: high + 1 }, (_, k) => Array.from({ length: sides + 1 }, (_, i) => {
      const a = (i / sides) * Math.PI * 2, t = k / high, q = Math.max(0.01, swell(t)) * (1 + 0.06 * n(Math.cos(a) * 3 + r.x, t * 6 + Math.sin(a) * 3))
      return v(r.x + Math.cos(a) * q, y + t * r.h + 0.02 * Math.sin(a * 9 + k), r.z + Math.sin(a) * q)
    })), (k, i) => straw.clone().lerp(dry, 0.5 + 0.5 * Math.sin(i * 2.3 + k * 1.9)).lerp(green, k > high * 0.72 ? 0.75 : 0).multiplyScalar(0.72 + 0.28 * Math.min(1, k / 4)), false)
    for (let i = 0; !j.plain && i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, p = (t: number) => v(r.x + Math.cos(a) * (swell(t) + 0.03), y + t * r.h, r.z + Math.sin(a) * (swell(t) + 0.03))
      j.form('cloth', new T.TubeGeometry(new T.CatmullRomCurve3([0.98, 0.85, 0.7, 0.55, 0.42].map(p)), 16, 0.014, 5), new T.Color(0x8a7353))
      const end = p(0.4)
      j.rock(end.x, end.y - 0.06, end.z, 0.2, 0.24, 0.18, 0x68665f, a)
    }
  }
}

/** Wood ready to burn on the hill, on a hearth of stones. */
function balefire(j: Joinery, ground: Ground) {
  const y = ground.at(beacon.x, beacon.z)
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 15 - k; i++) {
      const a = ((i + k / 2) / (15 - k)) * Math.PI * 2, r = 1.55 - k * 0.12, x = beacon.x + Math.cos(a) * r, z = beacon.z + Math.sin(a) * r
      j.rock(x, Math.min(y, ground.at(x, z)) + 0.1 + k * 0.27, z, 0.66, 0.34, 0.5, k % 2 ? 0x605e5a : 0x74716a, -a + Math.PI / 2)
    }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, low = 1.05 - 0.02 * i
    j.log(v(beacon.x + Math.cos(a) * low, y + 0.55, beacon.z + Math.sin(a) * low), v(beacon.x - Math.cos(a) * 0.12, y + 2.5 + 0.35 * j.rng(), beacon.z - Math.sin(a) * 0.12), 0.05 + 0.03 * j.rng(), j.tone(i % 3 ? driftwood : palette.warm, 0.25), { sides: 6, joints: 2 })
  }
}

export function* village(ground: Ground) {
  const root = new T.Group()
  root.name = 'westreach:fossavik'
  const mat = materials(), yard = new Yard()
  for (const [i, house] of houses.entries()) {
    root.add(turfHouse(house, i))
    yard.origin(house.x, house.y, house.z, house.yaw)
    for (const [x, y, z, w, h] of panes(house)) yard.box(x, y, z, w, h, 0.03, 0xf6b76a, 'pane')
    yield
  }
  for (const r of racks) {
    yard.origin(r.x, ground.at(r.x, r.z) - 0.05, r.z, r.yaw)
    yard.rack(0, 0)
  }
  yield
  const [store] = houses.filter((h) => h.kind === 'boats'), inside = store!
  for (const b of [...boats, { x: inside.x, z: inside.z - 0.4, yaw: 0 }]) {
    yard.origin(b.x, ground.at(b.x, b.z) + 0.04, b.z, b.yaw)
    // On two rollers, keel down.
    for (const z of [-1.3, 1.3]) yard.beam([-0.7, -0.02, z], [0.7, -0.02, z], 0.06, driftwood)
    boatOnStocks(yard)
    yield
  }
  yard.origin(jetty.x, jetty.top, 0)
  yard.barrel(-0.95, 75.5, 0.86)
  yard.barrel(-0.9, 74.6, 0.8)
  // A horn lantern on a post where the jetty meets the land.
  yard.beam([1.24, -1.2, 58.6], [1.24, 2.15, 58.6], 0.06, 0x5b4636)
  yard.beam([1.24, 2.05, 58.6], [0.72, 2.12, 58.6], 0.035, 0x5b4636)
  lantern(yard, 0.74, 1.86, 58.6, 0.11, 0.28, 0x35302d)
  const batch = yard.finish(mat)
  batch.traverse((node) => node.layers.set(1))
  root.add(batch)
  yield
  root.add(crafted(8201, (j) => {
    decked(j, { x: jetty.x, width: jetty.width, south: jetty.north, north: jetty.south, top: jetty.top, piles: [56.5, 60.6, 64.7, 68.8, 72.9, 77.5], spread: jetty.width / 2 - 0.12, rise: 0.7, roped: true }, ground.at)
    // Boards slope up to it from the sand, on two beams.
    const run = jetty.north - ramp.north, slope = v(0, jetty.top - ramp.y, run), long = slope.length(), up = v(0, run, ramp.y - jetty.top).normalize(), count = j.plain ? 5 : 13
    const at = (t: number, x: number, h: number) => v(jetty.x + x, ramp.y, ramp.north).addScaledVector(slope, t).addScaledVector(up, h)
    for (let i = 0; i < count; i++) {
      const wide = jetty.width / 2 + 0.03 + 0.05 * j.rng(), t = (i + 0.5) / count
      j.piece('wood', at(t, -wide, -0.035), at(t, wide, -0.035), slope.clone().normalize(), up, [long / count / 2 - 0.008, 0.035], j.tone(j.rng() < 0.2 ? 0x9a866a : 0x7a6b57, 0.16), { rough: 0.005 })
    }
    for (const s of [-1, 1]) j.log(at(-0.02, s * 0.95, -0.14), at(1, s * 0.95, -0.14), 0.075, j.tone(0x6d6152), { sides: 8, joints: 2 })
  }, { name: 'westreach:jetty' }))
  root.add(crafted(8202, (j) => crossing(j), { name: 'westreach:bridge' }))
  yield
  root.add(crafted(8203, (j) => {
    pen(j, ground)
    ricks(j, ground)
  }, { name: 'westreach:fold', reach: 34 }))
  root.add(crafted(8204, (j) => balefire(j, ground), { name: 'westreach:beacon', reach: 40 }))
  // A long fire pit with benches of stone and driftwood where people meet.
  const y = ground.at(common.x, common.z)
  root.add(crafted(8205, (j) => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      j.rock(common.x + Math.cos(a) * 0.95, y + 0.08, common.z + Math.sin(a) * 0.62, 0.34, 0.26, 0.28, i % 3 ? 0x605e5a : 0x4b4641, -a)
    }
    for (let i = 0; i < 9; i++) j.log(v(common.x - 0.6 + 0.12 * i, y + 0.1 + 0.05 * (i % 3), common.z - 0.3 + 0.1 * (i % 2)), v(common.x - 0.3 + 0.1 * i, y + 0.14, common.z + 0.34), 0.045, new T.Color(i % 2 ? 0x2a211b : 0x4a3a2c), { sides: 6, joints: 1 })
    for (const s of [-1, 1]) {
      const z = common.z + s * 1.75
      j.log(v(common.x - 1.2, y + 0.4, z), v(common.x + 1.2, y + 0.42, z), 0.17, j.tone(driftwood), { sides: 10, joints: 4 })
      for (const e of [-0.85, 0.85]) j.rock(common.x + e, y + 0.12, z, 0.42, 0.34, 0.42, 0x68665f)
    }
  }, { name: 'westreach:common' }))
  // One lamp by the hall door and one on the jetty; lamplight.ts lends them
  // the light of whichever real lamps are near enough to matter.
  const glow = [
    { at: fromHouse(houses[0]!, 0, 2.5, -houses[0]!.d / 2 - 0.9), power: 9, reach: 10 },
    { at: { x: jetty.x + 0.74, y: jetty.top + 1.86, z: 58.6 }, power: 8, reach: 9 },
  ].map(({ at, power, reach }) => {
    const light = new T.PointLight(0xffa055, 0, reach, 1.7)
    light.position.set(at.x, at.y, at.z)
    root.add(light)
    return { light, power }
  })
  yield
  const hearth = { value: 0 }
  return {
    root, hearth,
    /** The fire on the common burns when it is dark. */
    fire: v(common.x, y + 0.2, common.z),
    update(time: number) {
      mat.pane.color.setScalar(0.057 + lamps.value * 1.48)
      glow.forEach(({ light, power }, i) => (light.intensity = lamps.value * (power + 0.4 * Math.sin(time * 8 + i * 2) + 0.3 * Math.sin(time * 13 + i))))
    },
  }
}
