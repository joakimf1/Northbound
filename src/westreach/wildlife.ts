// Finn's and Ulfhild's sheep on the home pasture, and gulls over the cliffs,
// the stacks and the jetty. Bodies and habits are those of home (herd.ts,
// beasts.ts, birds.ts).
import * as T from 'three'
import { animalSounds, type AnimalSound } from '../world/animal-sounds.ts'
import type { Listener } from '../world/animals.ts'
import { beast, still } from '../world/beasts.ts'
import { flock } from '../world/birds.ts'
import { Herd, sheepKind } from '../world/herd.ts'
import { fold, hay } from './fossavik.ts'
import type { Ground } from './ground.ts'
import { places, stacks } from './land.ts'

const fleeces = [0x6d5241, 0xece5d6, 0x2c2724, 0x8a7a66, 0xf2ede2, 0x4a3a30, 0x9a948b, 0xe8e2d4, 0x5d4636]
/** Each gull keeps to a circle of its own. */
interface Gull { x: number; z: number; r: number; y: number; speed: number; from: number; size: number }

function gulls(): Gull[] {
  const list: Gull[] = []
  const ring = (x: number, z: number, y: number, r: number, count: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const w = (n: number) => { const s = Math.sin((seed + i * 7.3 + n) * 12.9898) * 43758.5453; return s - Math.floor(s) }
      list.push({ x: x + (w(1) - 0.5) * r, z: z + (w(2) - 0.5) * r, r: r * (0.45 + 0.6 * w(3)), y: y + (w(4) - 0.4) * 9, speed: (w(5) < 0.5 ? -1 : 1) * (5.5 + 2.5 * w(6)), from: w(7) * 6.3, size: 0.9 + 0.25 * w(8) })
    }
  }
  ring(places.jetty.x, 74, 11, 20, 4, 3)
  ring(places.cliffs.x + 6, places.cliffs.z + 16, 26, 26, 9, 40)
  for (const s of stacks) ring(s.x, s.z, s.h + 5, 13, 3, s.x)
  return list
}

export function wildlife(ground: Ground) {
  const root = new T.Group()
  root.name = 'westreach:animals'
  // Grazing on the slope between the ricks and the fold.
  const herd = new Herd({
    ...sheepKind,
    area: [[-92, -14], [-76, -6], [-64, 8], [-66, 24], [-84, 26], [-98, 10]],
    obstacles: [{ x: fold.x, z: fold.z, r: fold.r + 0.9 }, ...hay.map((r) => ({ x: r.x, z: r.z, r: r.h * 0.5 + 0.4 }))],
  }, 9, 61, 2)
  const sheep = herd.beasts.map((_, i) => {
    const animal = beast(i === 3 ? 'ram' : 'sheep', i)
    animal.coat.tint.value.set(fleeces[i % fleeces.length]!).convertSRGBToLinear()
    root.add(animal.root)
    return { animal, yaw: 0, turn: 0, look: 0 }
  })
  const flying = gulls(), birds = flock('gull', flying.length, false)
  root.add(birds.root)
  const stance = still(), call = animalSounds(), body = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), at = new T.Vector3(), size = new T.Vector3()
  let clock = 0, last = -1
  const hear = (kind: AnimalSound, x: number, y: number, z: number, ears: Listener, strength: number) => {
    const dx = x - ears.x, dz = z - ears.z
    call(kind, Math.hypot(dx, y - ears.y, dz), (dx * Math.cos(ears.yaw) - dz * Math.sin(ears.yaw)) / (Math.hypot(dx, dz) || 1), strength)
  }
  return {
    root,
    update(dt: number, seconds: number, player: { x: number; y: number; z: number; speed: number }, ears: Listener) {
      const hour = (seconds % 86400) / 3600
      if (last < 0 || Math.abs(seconds - last) > 900) herd.seek(hour)
      last = seconds
      clock += dt
      const near = Math.hypot(player.x + 80, player.z - 6) < 130
      if (near) herd.step(dt, player, hour)
      herd.beasts.forEach((b, i) => {
        const s = sheep[i]!, { animal } = s, away = Math.hypot(b.x - player.x, b.z - player.z)
        animal.root.visible = near && away < 100
        if (!animal.root.visible) return
        const y = ground.at(b.x, b.z), c = Math.cos(b.yaw), sin = Math.sin(b.yaw), k = b.scale
        stance.speed = b.speed / k ** 0.5
        stance.phase = animal.stride((b.speed * dt) / k, stance.speed)
        stance.time = seconds
        stance.seed = b.id * 1.37
        stance.graze = b.head * (1 - b.rest)
        stance.lie = b.rest
        const spun = Math.atan2(Math.sin(b.yaw - s.yaw), Math.cos(b.yaw - s.yaw))
        s.yaw = b.yaw
        if (dt > 0) s.turn += (spun / dt - s.turn) * Math.min(1, dt * 6)
        const toward = Math.atan2(player.x - b.x, player.z - b.z) - b.yaw, glance = Math.atan2(Math.sin(toward), Math.cos(toward))
        const look = b.mode === 'watch' && Math.abs(glance) < 1.6 ? glance : 0.3 * Math.sin(seconds * 0.23 + b.id * 2) * (1 - b.head)
        s.look += (look - s.look) * Math.min(1, dt * 4)
        stance.turn = s.turn
        stance.look = s.look
        stance.ground = (left, front) => (ground.at(b.x + (left * c + front * sin) * k, b.z + (front * c - left * sin) * k) - y) / k
        animal.root.position.set(b.x, y, b.z)
        animal.root.rotation.y = b.yaw
        animal.root.scale.setScalar(k)
        animal.update(stance, away)
        if (b.startled && Math.random() < 0.6) hear(k < 0.8 ? 'lamb' : 'bleat', b.x, y + 0.6, b.z, ears, 1)
        else if (b.called) hear(k < 0.8 ? 'lamb' : 'bleat', b.x, y + 0.6, b.z, ears, 0.7)
      })
      // They come to rest for the night.
      const out = hour > 4 && hour < 21.5
      birds.begin()
      if (out) for (const g of flying) {
        const a = g.from + (clock * g.speed) / g.r, x = g.x + Math.cos(a) * g.r, z = g.z + Math.sin(a) * g.r
        if (Math.hypot(x - player.x, z - player.z) > 240) continue
        const y = g.y + 1.4 * Math.sin(clock * 0.31 + g.from * 3), way = Math.sign(g.speed), beat = Math.max(0, Math.sin(clock * 0.4 + g.from * 5))
        q.setFromEuler(e.set(-0.05 * Math.cos(clock * 0.31 + g.from * 3), Math.atan2(-Math.sin(a) * way, Math.cos(a) * way), 0.34 * way * Math.min(1, 14 / g.r), 'YXZ'))
        birds.add(body.compose(at.set(x, y, z), q, size.setScalar(g.size)), { open: 1, beat: clock * 2.6 + g.from, flap: 0.12 + 0.55 * beat, look: 0.3 * Math.sin(clock * 0.7 + g.from), nod: 0.1 })
      }
      birds.end()
    },
  }
}
