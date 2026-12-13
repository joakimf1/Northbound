// Ravens that sit on roofs and stones around Ravnhavn and take off when the
// traveller comes close, flying to another perch. Pure (no three.js): the
// renderer (animals.ts) finds each perch's height and draws the birds.

export interface Perch {
  id: string
  x: number
  z: number
  /** Top of the roof, stone or post; filled in by the renderer. */
  y?: number
  /** Which way a bird sitting here faces (radians, 0 = +z). */
  yaw: number
}

/**
 * Ridge ends, the memorial stone, the smallholding's shed and the boatyard.
 * The renderer drops a ray at each to find the surface.
 */
export const perches: readonly Perch[] = [
  { id: 'hall-west', x: 15.2, z: 15, yaw: -1.4 },
  { id: 'hall-east', x: 32.6, z: 15, yaw: 1.6 },
  { id: 'hearth-house', x: -15.4, z: 33, yaw: -1.2 },
  { id: 'netmakers', x: 4.4, z: 31.6, yaw: 0.4 },
  { id: 'upper-farmhouse', x: -21, z: 57, yaw: -2.2 },
  { id: 'holding-shed', x: -3.9, z: 67.8, yaw: 2.8 },
  { id: 'memorial-stone', x: 86, z: 2, yaw: -2.4 },
  { id: 'forge', x: -13.4, z: 19.6, yaw: -0.6 },
]

export type Flight = 'perched' | 'flying'

export interface Raven {
  id: number
  state: Flight
  perch: number
  x: number
  y: number
  z: number
  yaw: number
  /** Wing beat phase 0–1 and how open the wings are (0 folded … 1 spread). */
  beat: number
  spread: number
  /** How hard the wings beat (0 gliding … 1 climbing). */
  flap: number
  /** Downward pitch of the body in flight (radians). */
  pitch: number
  /** Flight path and progress. */
  path?: { from: P3; up: P3; down: P3; to: P3; length: number; t: number }
  /** Seconds until the next caw, hop or head turn. */
  idle: number
  /** Head turn while perched (radians). */
  look: number
  /** Events this tick, for sounds. */
  cawed: boolean
  tookOff: boolean
}

type P3 = { x: number; y: number; z: number }

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

const bezier = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}

export const flightSpeed = 8.5

export class Rookery {
  readonly birds: Raven[]
  private readonly random: () => number

  readonly spots: Perch[]
  /** Fallback height until a perch's surface is known. */
  readonly ground: (x: number, z: number) => number

  constructor(
    spots: Perch[],
    count = 3,
    seed = 71,
    ground: (x: number, z: number) => number = () => 0,
  ) {
    this.spots = spots
    this.ground = ground
    this.random = seeded(seed)
    const taken = new Set<number>()
    this.birds = Array.from({ length: count }, (_, id) => {
      let perch = Math.floor(this.random() * spots.length)
      while (taken.has(perch)) perch = (perch + 1) % spots.length
      taken.add(perch)
      const p = spots[perch]!
      return {
        id,
        state: 'perched' as Flight,
        perch,
        x: p.x,
        y: this.height(p),
        z: p.z,
        yaw: p.yaw,
        beat: 0,
        spread: 0,
        flap: 0,
        pitch: 0,
        idle: 2 + this.random() * 8,
        look: 0,
        cawed: false,
        tookOff: false,
      }
    })
  }

  private height(p: Perch) {
    return p.y ?? this.ground(p.x, p.z) + 0.1
  }

  /** The perch to fly to: free, away from the player, not too far. */
  private choose(from: Raven, player: { x: number; z: number }) {
    const taken = new Set(this.birds.filter((b) => b !== from).map((b) => b.perch))
    let best = -1,
      score = -Infinity
    this.spots.forEach((p, i) => {
      if (i === from.perch || taken.has(i)) return
      const fromPlayer = Math.hypot(p.x - player.x, p.z - player.z)
      const trip = Math.hypot(p.x - from.x, p.z - from.z)
      if (fromPlayer < 14) return
      // Prefer a perch 25–70 m away, well away from the player.
      const s = Math.min(fromPlayer, 40) - Math.abs(trip - 45) * 0.6 + this.random() * 12
      if (s > score) {
        score = s
        best = i
      }
    })
    return best
  }

  private takeOff(b: Raven, player: { x: number; z: number }) {
    const next = this.choose(b, player)
    if (next < 0) return
    const to = this.spots[next]!
    const ty = this.height(to)
    const dx = to.x - b.x,
      dz = to.z - b.z
    const flat = Math.hypot(dx, dz)
    // Up and away from the player first, then a long glide in.
    const ax = b.x - player.x,
      az = b.z - player.z,
      al = Math.hypot(ax, az) || 1
    const lift = 4 + flat * 0.12
    const up = {
      x: b.x + (ax / al) * 3 + dx * 0.25,
      y: Math.max(b.y, ty) + lift,
      z: b.z + (az / al) * 3 + dz * 0.25,
    }
    const down = { x: to.x - dx * 0.2, y: ty + lift * 0.6, z: to.z - dz * 0.2 }
    const path = { from: { x: b.x, y: b.y, z: b.z }, up, down, to: { x: to.x, y: ty, z: to.z }, length: 0, t: 0 }
    // Length by sampling the curve.
    let last = path.from
    for (let i = 1; i <= 16; i++) {
      const p = this.at(path, i / 16)
      path.length += Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z)
      last = p
    }
    b.path = path
    b.perch = next
    b.state = 'flying'
    b.tookOff = true
    b.cawed = this.random() < 0.8
  }

  private at(path: NonNullable<Raven['path']>, t: number): P3 {
    const { from, up, down, to } = path
    return {
      x: bezier(from.x, up.x, down.x, to.x, t),
      y: bezier(from.y, up.y, down.y, to.y, t),
      z: bezier(from.z, up.z, down.z, to.z, t),
    }
  }

  step(dt: number, player: { x: number; z: number; speed: number; y?: number }) {
    for (const b of this.birds) {
      b.cawed = b.tookOff = false
      if (b.state === 'perched') {
        const p = this.spots[b.perch]!
        b.y = this.height(p)
        b.x = p.x
        b.z = p.z
        b.spread += (0 - b.spread) * Math.min(1, dt * 6)
        b.pitch *= 1 - Math.min(1, dt * 4)
        const near = Math.hypot(b.x - player.x, b.z - player.z) - Math.max(0, b.y - (player.y ?? b.y) - 2) * 0.5
        if (near < (player.speed > 3.2 ? 11 : 7)) {
          this.takeOff(b, player)
          continue
        }
        b.idle -= dt
        if (b.idle <= 0) {
          const r = this.random()
          if (r < 0.3) b.cawed = true
          else if (r < 0.75) b.look = (this.random() - 0.5) * 2.2
          else b.yaw = p.yaw + (this.random() - 0.5) * 1.2
          b.idle = 1.5 + this.random() * 7
        }
        continue
      }
      const path = b.path!
      const t = Math.min(1, path.t + (flightSpeed * dt) / Math.max(1, path.length))
      const prev = { x: b.x, y: b.y, z: b.z }
      path.t = t
      const p = this.at(path, t)
      b.x = p.x
      b.y = p.y
      b.z = p.z
      const vx = b.x - prev.x,
        vy = b.y - prev.y,
        vz = b.z - prev.z
      if (Math.hypot(vx, vz) > 1e-4) b.yaw = Math.atan2(vx, vz)
      b.pitch = -Math.atan2(vy, Math.hypot(vx, vz) || 1e-4)
      // Beat hard climbing, glide on the way down, flare to land.
      const climbing = vy > 0
      b.beat = (b.beat + dt * (climbing ? 4.2 : 1.6)) % 1
      b.spread += (1 - b.spread) * Math.min(1, dt * 8)
      const flap = climbing || t < 0.12 || t > 0.9 ? 1 : 0.12
      b.flap += (flap - b.flap) * Math.min(1, dt * 3)
      if (t > 0.92) b.pitch = -0.5
      if (t >= 1) {
        b.state = 'perched'
        b.path = undefined
        b.yaw = this.spots[b.perch]!.yaw
        b.idle = 2 + this.random() * 4
        b.beat = 0
        b.flap = 0
      }
      if (this.random() < dt * 0.08) b.cawed = true
    }
  }
}
