// The smallholding's sheep and hens: where each one stands, walks or runs,
// and what its head and legs are doing. Pure (no three.js); the renderer
// (animals.ts) reads the state, and tests run it on its own.
import { barleyPlot, bench, chest, house, shed, timberPile } from './homestead-layout.ts'

export interface Circle {
  x: number
  z: number
  r: number
}

export interface Species {
  kind: 'sheep' | 'chicken'
  /** Pasture outline (counter-clockwise or clockwise, closed implicitly). */
  area: readonly (readonly [number, number])[]
  /** Things to walk round: rocks, tree trunks, walls (as circles). */
  obstacles: readonly Circle[]
  walk: number
  run: number
  /** Gap kept from the others. */
  spacing: number
  /** Flees from a walking player this close, or a running one this close. */
  shy: number
  wary: number
  /** Metres of ground per leg cycle at walking pace. */
  stride: number
  /** Where hens go for the night (their coop door); sheep lie down instead. */
  roost?: { x: number; z: number }
  /** Hours (0–24) of rest. */
  night: readonly [number, number]
}

const box = (b: { x: number; z: number; w: number; d: number }, pad: number): Circle[] => {
  // A row of circles along the longer side covers a box well enough.
  const long = Math.max(b.w, b.d),
    short = Math.min(b.w, b.d)
  const r = short / 2 + pad
  const n = Math.max(1, Math.ceil(long / short))
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5
    const along = t * (long - short)
    return b.w >= b.d
      ? { x: b.x + along, z: b.z, r }
      : { x: b.x, z: b.z + along, r }
  })
}

/**
 * West of the house, on the open slope between the barley plot and the edge
 * of the wood (rocks and trunks from createLand, checked in tests).
 */
export const sheepKind: Species = {
  kind: 'sheep',
  area: [
    [-28, 61.6],
    [-17.2, 61.6],
    [-16.4, 64.2],
    [-17.4, 68.6],
    [-20.6, 72.2],
    [-27.6, 72.4],
  ],
  obstacles: [
    { x: -22.4, z: 66.5, r: 0.55 },
    { x: -16.9, z: 66.0, r: 0.7 },
    { x: -16.2, z: 70.6, r: 1.1 },
    { x: -15.6, z: 70.9, r: 0.8 },
    { x: -27.3, z: 60.7, r: 1.3 },
    { x: -29.5, z: 65.3, r: 1.2 },
    ...box(barleyPlot, 0.6),
  ],
  walk: 0.55,
  run: 2.7,
  spacing: 1.05,
  shy: 3.6,
  wary: 7,
  stride: 0.62,
  night: [21.5, 5.5],
}

/** The yard in front of the house and shed; the shed is their coop. */
export const henKind: Species = {
  kind: 'chicken',
  area: [
    [-11.6, 61.2],
    [-1.6, 61.2],
    [-1.2, 65.9],
    [-5.0, 66.3],
    [-11.8, 64.4],
  ],
  obstacles: [
    ...box(house, 0.25),
    ...box(shed, 0.2),
    ...box(bench, 0.25),
    ...box(timberPile, 0.25),
    ...box(chest, 0.2),
  ],
  walk: 0.32,
  run: 1.9,
  spacing: 0.32,
  shy: 1.7,
  wary: 3.4,
  stride: 0.16,
  // The shed door faces the yard (south, -z).
  roost: { x: shed.x, z: shed.z - shed.d / 2 - 0.35 },
  night: [20.75, 6],
}

export type Mode = 'graze' | 'walk' | 'flee' | 'watch' | 'rest' | 'roost'

export interface Beast {
  id: number
  kind: Species
  x: number
  z: number
  yaw: number
  /** Ground speed this tick, m/s. */
  speed: number
  mode: Mode
  /** Seconds left in this mode. */
  timer: number
  target: { x: number; z: number }
  /** 0 head up … 1 muzzle in the grass (sheep) or beak on the ground (hens). */
  head: number
  /** Leg cycle 0–1. */
  gait: number
  /** 0 standing … 1 lying down (sheep) or tucked away (hens in the coop). */
  rest: number
  /** Hidden in the coop. */
  inside: boolean
  /** Size: 1 for grown animals, less for lambs. */
  scale: number
  /** Something startled it this tick (for a bleat or a cackle). */
  startled: boolean
  /** Seconds until the next call, and whether it called this tick. */
  call: number
  called: boolean
}

export interface Player {
  x: number
  z: number
  /** Ground speed, m/s. */
  speed: number
}

/** A seeded generator, so a herd is the same on every load. */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export function inside(area: Species['area'], x: number, z: number) {
  let hit = false
  for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
    const [xi, zi] = area[i]!,
      [xj, zj] = area[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
      hit = !hit
  }
  return hit
}

/** The nearest point of the area's outline to (x, z). */
function edgePoint(area: Species['area'], x: number, z: number) {
  let best = { x, z, d: Infinity }
  for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
    const [ax, az] = area[j]!,
      [bx, bz] = area[i]!
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const px = ax + dx * t,
      pz = az + dz * t
    const d = Math.hypot(x - px, z - pz)
    if (d < best.d) best = { x: px, z: pz, d }
  }
  return best
}

/** Keeps (x, z) inside the area (by `margin`) and outside every obstacle. */
export function settle(kind: Species, x: number, z: number, margin = 0.3) {
  for (const o of kind.obstacles) {
    const d = Math.hypot(x - o.x, z - o.z)
    if (d < o.r) {
      const k = d > 1e-6 ? o.r / d : 1
      x = o.x + (x - o.x) * k + (d > 1e-6 ? 0 : o.r)
      z = o.z + (z - o.z) * k
    }
  }
  const edge = edgePoint(kind.area, x, z)
  if (!inside(kind.area, x, z) || edge.d < margin) {
    // Step back in, towards the area's centre.
    const c = centre(kind.area)
    const dx = c.x - edge.x,
      dz = c.z - edge.z,
      l = Math.hypot(dx, dz) || 1
    x = edge.x + (dx / l) * margin
    z = edge.z + (dz / l) * margin
  }
  return { x, z }
}

export function centre(area: Species['area']) {
  let x = 0,
    z = 0
  for (const [px, pz] of area) {
    x += px
    z += pz
  }
  return { x: x / area.length, z: z / area.length }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Hour (0–24) inside a rest window that may wrap past midnight. */
export function resting(night: Species['night'], hour: number) {
  const [from, to] = night
  return from > to ? hour >= from || hour < to : hour >= from && hour < to
}

export class Herd {
  readonly beasts: Beast[]
  private readonly random: () => number

  readonly kind: Species

  constructor(kind: Species, count: number, seed: number, young = 0) {
    this.kind = kind
    this.random = seeded(seed)
    const c = centre(kind.area)
    this.beasts = Array.from({ length: count }, (_, id) => {
      const at = this.spot(c, 3)
      return {
        id,
        kind,
        x: at.x,
        z: at.z,
        yaw: this.random() * Math.PI * 2,
        speed: 0,
        mode: 'graze' as Mode,
        timer: 2 + this.random() * 8,
        target: at,
        head: 1,
        gait: this.random(),
        rest: 0,
        inside: false,
        scale: id >= count - young ? 0.62 : 0.92 + this.random() * 0.16,
        startled: false,
        call: 6 + this.random() * 30,
        called: false,
      }
    })
  }

  /** A free spot near `near`, within `radius`. */
  private spot(near: { x: number; z: number }, radius: number) {
    for (let tries = 0; tries < 12; tries++) {
      const a = this.random() * Math.PI * 2,
        r = radius * Math.sqrt(this.random())
      const x = near.x + Math.cos(a) * r,
        z = near.z + Math.sin(a) * r
      if (inside(this.kind.area, x, z) && edgePoint(this.kind.area, x, z).d > 0.6)
        return settle(this.kind, x, z, 0.6)
    }
    return settle(this.kind, near.x, near.z, 0.6)
  }

  /** Puts everyone where they would be at `hour` (a load or a clock jump). */
  seek(hour: number) {
    const night = resting(this.kind.night, hour)
    for (const b of this.beasts) {
      b.speed = 0
      if (night && this.kind.roost) {
        b.mode = 'roost'
        b.inside = true
        b.rest = 1
        b.x = this.kind.roost.x
        b.z = this.kind.roost.z
      } else if (night) {
        b.mode = 'rest'
        b.rest = 1
        b.timer = 60
      } else {
        b.mode = 'graze'
        b.rest = 0
        b.inside = false
        b.timer = this.random() * 6
        if (this.kind.roost && Math.hypot(b.x - this.kind.roost.x, b.z - this.kind.roost.z) < 0.5) {
          const at = this.spot(centre(this.kind.area), 3)
          b.x = at.x
          b.z = at.z
        }
      }
    }
  }

  step(dt: number, player: Player | undefined, hour: number) {
    // The first frame, and a paused one, take no time.
    if (!(dt > 0)) return
    const k = this.kind
    const night = resting(k.night, hour)
    const out = this.beasts.filter((b) => !b.inside)
    const group = out.length ? centre(out.map((b) => [b.x, b.z] as const)) : centre(k.area)
    for (const b of this.beasts) {
      b.startled = b.called = false
      b.call -= dt
      const away = player ? Math.hypot(b.x - player.x, b.z - player.z) : Infinity
      const reach = player && player.speed > 3.2 ? k.wary : k.shy
      const near = !b.inside && away < reach * b.scale ** 0.3
      let wanted = 0
      let face: number | undefined

      if (near && b.mode !== 'flee') {
        b.startled = b.mode !== 'watch' || away < k.shy * 0.7
        b.mode = 'flee'
        b.timer = 1.2 + this.random() * 1.4
        b.rest = Math.min(b.rest, 0.6)
      }
      switch (b.mode) {
        case 'flee': {
          // Away from the player, bent a little towards the herd and back
          // into the pasture if the edge is close.
          const px = player ? b.x - player.x : 0,
            pz = player ? b.z - player.z : 1
          const l = Math.hypot(px, pz) || 1
          let dx = px / l + (group.x - b.x) * 0.08,
            dz = pz / l + (group.z - b.z) * 0.08
          const ahead = settle(k, b.x + dx * 2, b.z + dz * 2, 0.8)
          dx = ahead.x - b.x
          dz = ahead.z - b.z
          b.target = { x: ahead.x, z: ahead.z }
          face = Math.atan2(dx, dz)
          wanted = k.run * (near ? 1 : 0.6)
          b.timer -= dt
          if (b.timer <= 0 && !near) {
            b.mode = 'watch'
            b.timer = 2.5 + this.random() * 3
          }
          break
        }
        case 'watch':
          // Stands still, head up, an eye on the player.
          if (player) face = Math.atan2(player.x - b.x, player.z - b.z)
          b.timer -= dt
          if (b.timer <= 0) {
            b.mode = 'graze'
            b.timer = 3 + this.random() * 6
          }
          break
        case 'graze':
          b.timer -= dt
          if (night) {
            if (k.roost) {
              b.mode = 'roost'
              b.target = { ...k.roost }
            } else {
              b.mode = 'rest'
              b.timer = 30
            }
          } else if (b.timer <= 0) {
            // A few steps on to fresh grass, keeping with the others.
            const towards = Math.hypot(group.x - b.x, group.z - b.z) > 3.5 ? group : b
            b.target = this.spot(towards, k.kind === 'sheep' ? 2.4 : 1.4)
            b.mode = 'walk'
            b.timer = 12
          }
          break
        case 'walk': {
          const dx = b.target.x - b.x,
            dz = b.target.z - b.z
          const left = Math.hypot(dx, dz)
          face = Math.atan2(dx, dz)
          wanted = k.walk * Math.min(1, left / 0.4 + 0.2)
          b.timer -= dt
          if (left < 0.08 || b.timer <= 0) {
            b.mode = 'graze'
            b.timer = (k.kind === 'sheep' ? 5 : 2) + this.random() * (k.kind === 'sheep' ? 12 : 5)
          }
          break
        }
        case 'rest':
          b.timer -= dt
          if (!night && b.timer <= 0) {
            b.mode = 'graze'
            b.timer = 4
          }
          break
        case 'roost': {
          const roost = k.roost!
          if (!night) {
            if (b.inside) {
              // Out again, a few at a time.
              if (this.random() < dt * 0.25) {
                b.inside = false
                b.mode = 'walk'
                b.target = this.spot(centre(k.area), 2.5)
                b.timer = 12
              }
            } else b.mode = 'graze'
            break
          }
          if (b.inside) break
          const dx = roost.x - b.x,
            dz = roost.z - b.z
          const left = Math.hypot(dx, dz)
          face = Math.atan2(dx, dz)
          wanted = k.walk * 1.4
          if (left < 0.12) b.inside = true
          break
        }
      }

      // Turn, then move; a hen also hops in short spurts.
      if (face !== undefined) {
        const turn = wrap(face - b.yaw)
        const rate = (b.mode === 'flee' ? 7 : 3) * dt
        b.yaw = wrap(b.yaw + Math.max(-rate, Math.min(rate, turn)))
        wanted *= Math.max(0, Math.cos(Math.min(Math.PI / 2, Math.abs(turn) * 1.2)))
      }
      const accel = (b.mode === 'flee' ? 9 : 2) * dt
      b.speed += Math.max(-accel, Math.min(accel, wanted - b.speed))
      if (b.inside) b.speed = 0
      let x = b.x + Math.sin(b.yaw) * b.speed * dt,
        z = b.z + Math.cos(b.yaw) * b.speed * dt
      // Keep apart from the others.
      for (const o of this.beasts) {
        if (o === b || o.inside) continue
        const ox = x - o.x,
          oz = z - o.z,
          d = Math.hypot(ox, oz)
        const gap = k.spacing * (b.scale + o.scale) * 0.5
        if (d < gap && d > 1e-6) {
          x += (ox / d) * (gap - d) * 0.5
          z += (oz / d) * (gap - d) * 0.5
        }
      }
      if (b.mode !== 'roost' || !k.roost) ({ x, z } = settle(k, x, z))
      b.speed = Math.hypot(x - b.x, z - b.z) / dt
      b.x = x
      b.z = z
      b.gait = (b.gait + (b.speed * dt) / (k.stride * b.scale)) % 1

      // Head and posture.
      const down =
        b.mode === 'graze' ? (k.kind === 'chicken' ? peck(b) : 1) : b.mode === 'rest' ? 0.35 : 0
      b.head += (down - b.head) * Math.min(1, dt * (k.kind === 'chicken' ? 14 : 2.5))
      const lie = b.mode === 'rest' ? 1 : 0
      b.rest += (lie - b.rest) * Math.min(1, dt * 0.8)

      if (b.call <= 0) {
        b.called = !b.inside && b.mode !== 'rest'
        b.call = (k.kind === 'sheep' ? 14 : 5) + this.random() * 40
      }
    }
  }
}

/** Hens peck in quick bursts while they graze. */
function peck(b: Beast) {
  const t = b.timer * 3.1 + b.id * 1.7
  return Math.sin(t) > 0.15 ? (Math.sin(t * 5.3) > 0 ? 1 : 0.35) : 0.1
}
