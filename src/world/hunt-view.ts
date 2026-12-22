// The game in the woods: draws the hunted and the hunting animals (beasts.ts)
// where hunt.ts has them, with their trails of prints and snapped twigs.
import * as T from 'three'
import { trailMarks } from './traces.ts'
import { woodlandDetails } from './woodland-view.ts'
import { snowOnGround } from './weather.ts'
import { beast, still } from './beasts.ts'
import type { BeastName } from './beast-kinds.ts'
import type { Quarry } from './hunt.ts'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** A pressed print, toe up: a cloven hoof or a pad with four toes. */
function print(cloven: boolean) {
  const size = 64, data = new Uint8Array(size * size * 4)
  const lobes = cloven
    ? [[-0.24, 0.05, 0.2, 0.62, 0.12], [0.24, 0.05, 0.2, 0.62, -0.12]]
    : [[0, -0.34, 0.42, 0.34, 0], [-0.5, 0.2, 0.17, 0.26, 0.3], [-0.18, 0.5, 0.17, 0.28, 0.1], [0.18, 0.5, 0.17, 0.28, -0.1], [0.5, 0.2, 0.17, 0.26, -0.3]]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1, v = ((y + 0.5) / size) * 2 - 1
      let d = 9
      for (const [cx, cy, rx, ry, tilt] of lobes as number[][]) {
        const a = u - cx!, b = v - cy!, c = Math.cos(tilt!), s = Math.sin(tilt!)
        // Hooves narrow towards the tip.
        const narrow = cloven ? 1 + 0.5 * Math.max(0, b) : 1
        d = Math.min(d, Math.hypot(((a * c + b * s) / rx!) * narrow, (b * c - a * s) / ry!))
      }
      const press = 1 - Math.min(1, Math.max(0, (d - 0.72) / 0.36))
      data.set([22, 16, 10, press * 200], (y * size + x) * 4)
    }
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
}
/** Half the length of a print, metres. */
const printSize: Record<string, number> = { hare: 0.035, fox: 0.036, wolf: 0.06, bear: 0.13, boar: 0.045, stag: 0.055, elk: 0.085 }

export function huntView(scene: T.Scene, herd: Quarry[], ground: (x: number, z: number) => number) {
  const details = woodlandDetails(scene, ground)
  const hoof = print(true), paw = print(false)
  // Toes towards +x, the way every trail runs into the trees and back.
  const sole = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).rotateY(Math.PI / 2)
  const stamp = new T.Object3D()
  const bark = new T.MeshStandardMaterial({ color: 0x503420, roughness: 0.9 })
  const twig = new T.CylinderGeometry(0.007, 0.014, 0.23, 9)
  const models = herd.map((q, seed) => {
    const kind = q.site.kind as BeastName
    const hoofed = ['stag', 'boar', 'elk'].includes(kind)
    const animal = beast(kind, seed)
    animal.root.name = q.site.id
    const prints = new T.InstancedMesh(sole, hoofed ? hoof : paw, 60)
    prints.layers.set(1)
    let n = 0
    const twigs = new T.InstancedMesh(twig, bark, 12)
    twigs.count = 0
    twigs.layers.set(1)
    prints.add(twigs)
    const size = printSize[kind] ?? 0.05
    for (const [i, { x, z }] of trailMarks(q.site).entries()) {
      if (i % 5 === 1)
        for (const side of [-1, 1]) {
          stamp.position.set(x + side * 0.13, ground(x + side * 0.13, z + 0.08) + 0.021, z + 0.08)
          stamp.rotation.set(0, 0.22 * side, Math.PI / 2 + Math.atan2(ground(x + 0.12, z) - ground(x - 0.12, z), 0.24), 'YXZ')
          stamp.scale.setScalar(1)
          stamp.updateMatrix()
          twigs.setMatrixAt(twigs.count++, stamp.matrix)
        }
      for (const side of [-1, 1]) {
        const w = z + side * (0.03 + size * 0.7), u = x + side * size * 1.1
        stamp.position.set(u, ground(u, w) + 0.012, w)
        stamp.rotation.set(0, side * -0.08, Math.atan2(ground(u + 0.1, w) - ground(u - 0.1, w), 0.2), 'YXZ')
        stamp.scale.set(size, 1, size * (hoofed ? 0.8 : 0.95))
        stamp.updateMatrix()
        prints.setMatrixAt(n++, stamp.matrix)
      }
    }
    prints.count = n
    scene.add(animal.root, prints)
    return {
      q, animal, prints, hunter: q.site.danger || kind === 'fox',
      x: q.x, z: q.z, yaw: q.yaw, time: q.time, speed: 0, turn: 0, graze: 0, look: 0, strike: 0,
    }
  })
  const stance = still()
  return (at: { x: number; z: number }, outside: boolean) => {
    details(at, outside, herd[0]!.time)
    for (const m of models) {
      const { q, animal, prints } = m
      const distance = Math.hypot(at.x - q.x, at.z - q.z)
      animal.root.visible = outside && q.state !== 'taken' && !q.away && distance < 65
      prints.visible = animal.root.visible && distance < 32
      const dt = Math.max(0, Math.min(0.1, q.time - m.time))
      // The gait follows the ground covered; stepping back runs it backwards.
      const ahead = (q.x - m.x) * Math.cos(q.yaw) + (q.z - m.z) * Math.sin(q.yaw)
      const spun = wrap(q.yaw - m.yaw)
      m.x = q.x
      m.z = q.z
      m.yaw = q.yaw
      m.time = q.time
      if (!animal.root.visible) continue
      const ease = (rate: number) => 1 - Math.exp(-rate * dt)
      if (dt > 0) {
        m.speed += ((Math.abs(ahead) < 1 ? Math.abs(ahead) / dt : q.speed) - m.speed) * ease(9)
        m.turn += (-spun / dt - m.turn) * ease(5)
      }
      const calm = !q.alert && !q.chasing && m.speed < 0.15
      // Deer feed long and look up now and then; hunters only sniff about.
      const feeding = calm && Math.sin(q.time * 0.42 + q.site.z) > (m.hunter ? 0.72 : -0.45) ? 1 : 0
      m.graze += (feeding - m.graze) * ease(q.alert ? 7 : 1.7)
      const towards = -wrap(Math.atan2(at.z - q.z, at.x - q.x) - q.yaw)
      const look = q.alert || q.chasing ? (Math.abs(towards) < 2 ? towards : 0) : 0.5 * Math.sin(q.time * 0.37 + q.site.x) * (1 - m.graze)
      m.look += (look - m.look) * ease(4)
      const wind = q.site.kind === 'bear' ? 0.84 : 0.6
      m.strike = q.windup > 0 ? 1 - q.windup / wind : 0

      stance.speed = q.state === 'live' ? m.speed : 0
      stance.phase = animal.stride(Math.abs(ahead) < 1 ? ahead : 0, m.speed)
      stance.time = q.time
      stance.seed = q.site.z % 7
      stance.graze = m.graze
      stance.look = m.look
      stance.turn = m.turn
      stance.strike = m.strike
      stance.flinch = q.recoil > 0 ? Math.sin((Math.PI * q.recoil) / 0.32) * (1 - q.fall) : 0
      stance.fall = q.fall
      const c = Math.cos(q.yaw), s = Math.sin(q.yaw)
      stance.ground = (left, front) => ground(q.x + left * s + front * c, q.z - left * c + front * s) - q.y
      animal.root.position.set(q.x, q.y, q.z)
      animal.root.rotation.y = Math.PI / 2 - q.yaw
      // The mountain hare turns white for the winter.
      animal.coat.winter.value = q.site.kind === 'hare' && snowOnGround.value ? 1 : 0
      animal.update(stance, distance)
    }
  }
}
