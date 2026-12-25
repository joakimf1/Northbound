// The Fulmar, the knarr that sails to Westreach: a broad trader of fifteen
// metres, built with joinery.ts. She lies at anchor off Ravnhavn's pier and,
// while the traveller is abroad, alongside the jetty in Fossavik.
//
// Her stem points toward −z, y is 0 at the waterline and +x is starboard.
import * as T from 'three'
import { shipsBoat } from '../seafaring/berths.ts'
import { clinkerHull } from '../seafaring/clinker-hull.ts'
import { oarGeometry } from '../seafaring/oar.ts'
import { crafted } from '../world/craft.ts'
import { palette, type Joinery } from '../world/joinery.ts'
import { surface } from '../world/grain.ts'
import { regionHeight } from '../world/region.ts'
import { swellAt } from '../world/waves.ts'

const { Color, Vector3 } = T
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const half = 6.7, beam = 2.12
/** The top of the planking at `t`, −1 at the stem and 1 at the stern. */
const sheer = (t: number) => 0.98 + 1.2 * Math.abs(t) ** 3
/** A place on her side: `s` from the keel to the sheer, `out` off the skin. */
export function side(t: number, s: number, out = 0) {
  const fine = Math.max(0, 1 - Math.abs(t) ** 2.7) ** 0.72, wide = beam * fine
  const keel = -0.92 + 1.05 * Math.abs(t) ** 5, a = (s * Math.PI) / 2, sharp = Math.abs(t) ** 2.4
  const across = Math.sin(a) ** 0.78 * (1 - sharp) + s * sharp, rise = (1 - Math.cos(a)) ** 1.25 * (1 - sharp) + s * sharp
  const flat = 0.3 + 0.65 * s
  return v(wide * across + out * flat * Math.min(1, fine * 3), keel + (sheer(t) - keel) * rise - out * (1 - flat), t * half * (1 + 0.1 * s * Math.abs(t) ** 3))
}

function plan(j: Joinery) {
  const rows = j.plain ? 5 : 12, stations = j.plain ? 18 : 52, edge = 0.024
  const tarred = [0x33251b, 0x3a2a1e, 0x413022, 0x4a3726]
  const ts = Array.from({ length: stations + 1 }, (_, i) => Math.sin(((i / stations) * 2 - 1) * (Math.PI / 2)) * 0.992)
  for (const hand of [-1, 1] as const) {
    const place = (t: number, s: number, out: number) => { const p = side(t, s, out); p.x *= hand; return p }
    for (let row = 0; row < rows; row++) {
      // Every strake laps the one below; two up by the rail are painted.
      const low = row / rows - (row ? 0.012 : 0), high = (row + 1) / rows, base = j.tone(row === rows - 2 ? 0x7c3424 : row === rows - 1 ? 0x6b5135 : tarred[row % 4]!, 0.08)
      const line = (s: number, out: number) => ts.map((t) => place(t, s, out))
      const shade = ts.map((_, i) => base.clone().multiplyScalar(0.92 + 0.1 * Math.sin(i * 1.7 + row * 3) + (Math.floor(i / 9 + row * 0.37) % 2) * 0.08))
      j.sheet('wood', [line(low, edge * 2), line((low + high) / 2, edge * 1.4), line(high, edge)], (_, i) => shade[i]!, hand > 0)
      if (row && !j.plain) j.sheet('wood', [line(low, edge * 2), line(low, 0)], (_, i) => shade[i]!.clone().multiplyScalar(0.5), hand < 0)
    }
    // Inside, and the rail with its cap.
    j.sheet('wood', Array.from({ length: 6 }, (_, k) => ts.map((t) => place(t * 0.985, 0.35 + (0.65 * k) / 5, -0.03))), (k) => new Color(0x6a4e35).multiplyScalar(0.55 + 0.09 * k), hand < 0)
    const rail = ts.filter((_, i) => i % 2 === 0).map((t) => place(t, 1, 0.01).add(v(0, 0.03, 0)))
    j.form('wood', new T.TubeGeometry(new T.CatmullRomCurve3(rail), j.plain ? 14 : 70, 0.055, j.plain ? 4 : 8), new Color(0x7b5c3e))
    // Frames stand up inside to the rail, every metre.
    if (!j.plain) for (let k = -5; k <= 5; k++) {
      const t = k * 0.15
      j.form('wood', new T.TubeGeometry(new T.CatmullRomCurve3([0.55, 0.7, 0.85, 1].map((s) => place(t, s, -0.07))), 8, 0.045, 6), j.tone(0x5d4530))
    }
    // Shrouds with their toggles, and the holes for the sweeps.
    for (const z of [-0.5, 0.5, 1.5]) {
      const foot = place(z / half, 1, 0.02)
      j.log(foot.clone().add(v(0, -0.1, 0)), v(hand * 0.08, 7.5, 0.2), 0.016, new Color(0x6d5a42), { sides: 5, joints: 1, crook: 0, groove: 0 })
      j.board(foot.x, foot.y + 0.28, foot.z, 0.05, 0.22, 0.05, palette.dark)
    }
    if (!j.plain) for (const t of [-0.72, -0.62, 0.62, 0.72]) {
      const p = place(t, 0.93, 0.03)
      j.board(p.x, p.y, p.z, 0.05, 0.11, 0.16, 0x120e0b, 'plain', 0)
    }
  }
  // Keel and stems in one sweep, the stem ending in a carved curl.
  const spine = (end: 1 | -1) => {
    const line = Array.from({ length: 12 }, (_, i) => side((end * (i + 0.2)) / 11.2, i < 11 ? 0 : 0, 0).setX(0))
    const foot = side(end * 0.992, 0).setX(0), head = side(end * 0.992, 1).setX(0)
    line.push(foot.clone().lerp(head, 0.5).add(v(0, 0, end * 0.2)), head.clone().add(v(0, 0.12, end * 0.24)))
    const tall = end < 0 ? 1.5 : 0.95
    for (let k = 1; k <= 4; k++) line.push(head.clone().add(v(0, 0.12 + (tall * k) / 4, end * (0.24 + 0.3 * Math.sin((k / 4) * 1.4)))))
    return line
  }
  for (const end of [-1, 1] as const) {
    const line = spine(end)
    for (const x of [-0.05, 0.05]) j.form('wood', new T.TubeGeometry(new T.CatmullRomCurve3(line.map((p) => p.clone().setX(x))), j.plain ? 16 : 60, 0.085, j.plain ? 4 : 9), new Color(0x4a3524))
    const tip = line.at(-1)!
    if (end < 0) j.dragon(tip.clone().add(v(0, -0.12, 0)), v(0, 1, 0), v(0, 0, -1), 0.62, new Color(0x7a5533), 0.1)
    else j.ball('wood', tip, 0.13, new Color(0x7a5533), { sides: 9 })
  }
  // Decks fore and aft; the hold between them is open and full.
  const deck = 0.42
  for (const [from, to] of [[-5.5, -1.9], [2.4, 5.5]] as const) {
    const count = Math.round((to - from) / (j.plain ? 0.8 : 0.24)), step = (to - from) / count
    for (let i = 0; i < count; i++) {
      const z = from + (i + 0.5) * step, wide = Math.max(0.3, inside(z / half, deck) - 0.05)
      j.board(0, deck - 0.02, z, wide * 2, 0.045, step - 0.012, j.rng() < 0.2 ? 0x9a7f5c : 0x7f6a50)
    }
  }
  j.board(0, -0.28, 0.25, 2.7, 0.05, 4.4, 0x4c3a29)
  for (const z of [-1.88, 2.38]) j.board(0, deck - 0.08, z, inside(z / half, deck) * 2, 0.16, 0.14, 0x5d4530)
  cargo(j)
  // The mast, its partner beam and the yard with the sail made fast to it.
  j.board(0, deck, 0.2, 3.7, 0.16, 0.3, 0x5d4530)
  j.log(v(0, -0.6, 0.2), v(0, 8.2, 0.2), 0.135, j.tone(0x8a6a47, 0.06), { sides: 12, joints: 5, crook: 0.03 })
  j.ball('wood', v(0, 8.26, 0.2), 0.12, new Color(0x7a5533), { sides: 9 })
  const yard = 6.9
  j.log(v(-4.1, yard, -0.02), v(4.1, yard, -0.02), 0.085, j.tone(0x8a6a47, 0.06), { sides: 9, joints: 5, crook: 0.03 })
  furled(j, yard - 0.17)
  const rope = new Color(0x6d5a42), line = (a: T.Vector3, b: T.Vector3, r = 0.015) => j.log(a, b, r, rope, { sides: 5, joints: 1, crook: 0, groove: 0 })
  line(v(0, 7.6, 0.2), v(0, 2.4, -7.1))
  line(v(0, 7.6, 0.2), v(0, 2, 6.7))
  for (const s of [-1, 1]) {
    line(v(s * 4, yard, -0.02), v(s * 0.9, 1.5, 4.9), 0.011)
    line(v(s * 0.1, 7.7, 0.2), v(s * 4, yard + 0.06, -0.02), 0.011)
  }
  // The steering oar hangs on the starboard quarter.
  const rudder = side(0.72, 1, 0.12)
  j.log(v(rudder.x + 0.02, 2.05, rudder.z - 0.1), v(rudder.x + 0.12, -0.5, rudder.z + 0.3), 0.055, j.tone(0x8a6a47), { sides: 8, joints: 2 })
  j.piece('wood', v(rudder.x + 0.09, 0.35, rudder.z + 0.2), v(rudder.x + 0.14, -1.15, rudder.z + 0.42), v(0, 0, 1), v(1, 0, 0), [0.26, 0.035], j.tone(0x6d5236), { end: [0.17, 0.03] })
  j.log(v(rudder.x - 0.02, 1.96, rudder.z - 0.08), v(rudder.x - 1.1, 1.9, rudder.z - 0.02), 0.028, j.tone(0x8a6a47), { sides: 6, joints: 1 })
  // Sweeps stowed on crutches, an anchor by the stem and water casks.
  for (let k = 0; k < 4; k++) j.log(v(-1.02 + k * 0.1, 1.42 + 0.05 * (k % 2), -4.4), v(-1.06 + k * 0.1, 1.42 + 0.05 * (k % 2), 1.6), 0.034, j.tone(0x94744e), { sides: 6, joints: 2 })
  for (const z of [-3.9, 1.1]) j.board(-0.88, 1.0, z, 0.5, 0.75, 0.07, 0x5d4530)
  j.barrel(0.85, deck, 3.1, 0.82, 0.3)
  j.barrel(0.2, deck, 3.35, 0.82, 0.3)
  if (!j.plain) {
    const iron = new Color(0x2e2b28)
    j.form('plain', new T.TubeGeometry(new T.CatmullRomCurve3([v(-0.42, 0.86, -5.05), v(-0.2, 0.52, -5.0), v(0.05, 0.47, -4.98), v(0.3, 0.56, -4.96), v(0.5, 0.9, -4.95)]), 18, 0.035, 7), iron)
    j.log(v(0.05, 0.5, -4.98), v(0.12, 0.62, -3.5), 0.032, iron, { sides: 7, joints: 1, crook: 0, groove: 0 })
  }
}
/** Half her width inside at `t`, at this height. */
function inside(t: number, y: number) {
  let s = 0.5
  for (let k = 0, step = 0.25; k < 9; k++, step /= 2) s += side(t, s).y < y ? step : -step
  return side(t, s).x - 0.05
}

/** Bales, sacks and boards under a hide in the hold. */
function cargo(j: Joinery) {
  const lash = new Color(0x6d5a42)
  const top = (x: number, z: number) => 0.72 + 0.34 * Math.exp(-(((z - 0.4) / 1.7) ** 4)) * (1 - 0.35 * (x / 1.5) ** 2) + 0.07 * Math.sin(x * 4.1 + z * 2.3) + 0.05 * Math.sin(z * 5.3 - x * 2)
  const across = j.plain ? 6 : 26, along = j.plain ? 8 : 34
  j.sheet('cloth', Array.from({ length: along + 1 }, (_, k) => {
    const z = 0.42 - 1.42 + (k / along) * 3.2
    return Array.from({ length: across + 1 }, (_, i) => {
      const u = (i / across) * 2 - 1, x = u * 1.62, hang = Math.max(0, Math.abs(u) - 0.82) / 0.18
      return v(x, top(x, z) - 0.62 * hang ** 2, z)
    })
  }), (k, i) => new Color(0x8b7550).multiplyScalar(0.78 + 0.16 * Math.sin(k * 0.7 + i * 0.4) + (k % 9 === 0 ? -0.18 : 0)), true)
  for (const z of [-0.5, 0.5, 1.5])
    j.form('cloth', new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const x = -1.55 + (i / 12) * 3.1; return v(x, top(x, z) + 0.012, z) })), j.plain ? 6 : 30, 0.016, 5), lash)
  // Long boards on top, for a land that has none.
  for (let k = 0; k < 7; k++) j.board(0.62 + (k % 4) * 0.2 - 0.06 * Math.floor(k / 4), 1.16 + 0.05 * Math.floor(k / 4), 0.5, 0.18, 0.04, 4, 0xb0905f)
}

/** The sail, rolled up under the yard and tied with gaskets. */
function furled(j: Joinery, y: number) {
  const along = j.plain ? 10 : 64, round = j.plain ? 6 : 14, ties = 9
  const pale = new Color(0xb9a884), red = new Color(0x8a4231)
  const thick = (u: number) => (0.2 + 0.05 * Math.sin(u * 23) + 0.03 * Math.sin(u * 51 + 1)) * (1 - 0.42 * Math.exp(-(((((u * ties) % 1) - 0.5) * 7) ** 2))) * (1 - 0.6 * Math.abs(u * 2 - 1) ** 9)
  j.sheet('cloth', Array.from({ length: along + 1 }, (_, i) => {
    const u = i / along, r = thick(u)
    return Array.from({ length: round + 1 }, (_, k) => {
      const a = (k / round) * Math.PI * 2, fold = 1 + 0.09 * Math.sin(a * 5 + u * 19)
      return v((u - 0.5) * 7.8, y - 0.1 * Math.sin(u * Math.PI * ties) ** 2 + Math.sin(a) * r * 1.15 * fold, -0.02 + Math.cos(a) * r * fold)
    })
  }), (i, k) => (Math.floor((i / along) * 13) % 2 ? red : pale).clone().multiplyScalar(0.74 + 0.18 * Math.sin((k / round) * Math.PI * 2) + 0.08 * Math.sin(k * 2.1 + i * 0.3)), true)
  if (!j.plain) for (let k = 0; k < ties; k++) j.log(v(((k + 0.5) / ties - 0.5) * 7.8, y - 0.32, 0.02), v(((k + 0.5) / ties - 0.5) * 7.8 + 0.02, y + 0.24, -0.04), 0.016, new Color(0x6d5a42), { sides: 5, joints: 1, groove: 0 })
}

/** The ship in the scene, riding the swell where she lies. */
export function knarrView(at: { x: number; z: number; yaw: number }, wander = 1) {
  const root = new T.Group()
  root.name = 'westreach:ship/fulmar'
  root.add(crafted(8301, plan, { name: 'westreach:ship/fulmar', reach: 34 }))
  root.position.set(at.x, 0, at.z)
  return {
    root,
    update(time: number, wind: number) {
      const yaw = at.yaw + wander * 0.09 * Math.sin(time * 0.11), c = Math.cos(yaw), s = Math.sin(yaw)
      const wet = (x: number, z: number) => swellAt(at.x + x * c + z * s, at.z - x * s + z * c, time, wind)
      root.position.y = 0.5 * wet(0, 0) + 0.02 * Math.sin(time * 0.9)
      root.rotation.set(Math.atan2(wet(0, 4) - wet(0, -4), 8) * -0.6, yaw, Math.atan2(wet(1.6, 0) - wet(-1.6, 0), 3.2) * 0.45 + 0.012 * Math.sin(time * 0.8), 'YXZ')
    },
  }
}

/** Her boat, run up on the beach at Ravnhavn with the oars laid in. */
export function shipsBoatView() {
  const { x, z, yaw, long } = shipsBoat, root = new T.Group(), c = Math.cos(yaw), s = Math.sin(yaw)
  root.name = 'westreach:ship/boat'
  root.add(clinkerHull())
  const wood = new T.MeshStandardMaterial({ color: 0x9c7650, ...surface('wood'), roughness: 0.82 })
  for (const hand of [-1, 1]) {
    const oar = new T.Mesh(oarGeometry(), wood)
    oar.position.set(hand * 0.2, 0.4, -0.85)
    oar.rotation.set(0.05, hand * 0.05, 0)
    oar.castShadow = true
    root.add(oar)
  }
  // Her keel follows the beach from the water's edge up.
  const ground = (along: number) => regionHeight(x + along * s, z + along * c), reach = long * 0.36
  const low = ground(-reach), high = ground(reach)
  root.position.set(x, (low + high) / 2 + 0.17, z)
  root.rotation.set(-Math.atan2(high - low, reach * 2), yaw, 0.09, 'YXZ')
  root.traverse((node) => node.layers.set(1))
  return root
}
