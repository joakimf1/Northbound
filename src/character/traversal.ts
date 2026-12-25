import { below, waterline } from '../hollows/layout.ts'
import type { HitZone } from '../combat/contact.ts'
import { creek } from '../world/cove.ts'
import { river, spring } from '../world/ecology.ts'

export type Stance = 'stand' | 'sneak' | 'crawl'
export type Point = { x: number; y: number; z: number }
export interface Travel {
  sneak: number
  crawl: number
  brush: number
  water: number
  pitch: number
  bank: number
  trip: number
  pain: number
  injury?: HitZone
  climb?: { phase: number; grip: Point }
}
export const saturate = (v: number) => Math.min(1, Math.max(0, v))
export function smoothStep(v: number) {
  const t = saturate(v)
  return t * t * (3 - 2 * t)
}
export function immersion(p: Point) {
  if (below(p)) return Math.max(0,waterline-p.y)
  const level =
    p.z >= 0 && p.z <= spring && Math.abs(p.x - creek(p.z)) < 1.78
      ? river(p.z)
      : 0
  return Math.max(0, level - p.y)
}

// Short-lived effects belong to the traveller, never to the save or the render clock.
export class Footing {
  private injury?: HitZone
  private painTime = 0
  private risk = 0
  private recovery = 0
  private cooldown = 0
  private sneak = 0
  private crawl = 0
  private pitch = 0
  private bank = 0
  private brush = 0
  wound(zone: HitZone) {
    this.injury = zone
    this.painTime = zone === 'legs' ? 9 : 5
  }

  tick(
    dt: number,
    stance: Stance,
    depth: number,
    brush: number,
    slope: number,
    cross: number,
    speed: number,
    grounded: boolean,
  ): Travel {
    this.painTime = Math.max(0, this.painTime - dt)
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.recovery = Math.max(0, this.recovery - dt)
    const low = grounded && depth < 0.16
    const ease = 1 - Math.exp(-10 * dt)
    this.sneak += (Number(low && stance !== 'stand') - this.sneak) * ease
    this.crawl +=
      (Number(low && stance === 'crawl') - this.crawl) * (1 - Math.exp(-7 * dt))
    this.pitch += (slope - this.pitch) * ease
    this.bank += (cross - this.bank) * ease
    this.brush += (brush - this.brush) * ease
    // Accumulate downhill distance on steep ground. Brief changes at a stair
    // edge and walking deliberately should not cost the player their footing.
    if (
      grounded &&
      speed > 2.65 &&
      this.pitch < -0.35 &&
      !this.cooldown &&
      !depth
    ) {
      this.risk += speed * dt * saturate((-this.pitch - 0.35) * 16)
      if (this.risk > 1.05) {
        this.risk = 0
        this.recovery = 0.86
        this.cooldown = 4
      }
    } else this.risk = Math.max(0, this.risk - 3 * dt)
    return {
      sneak: this.sneak,
      crawl: this.crawl,
      pitch: this.pitch,
      bank: this.bank,
      brush: this.brush,
      water: depth,
      trip: this.recovery ? 1 - this.recovery / 0.86 : 0,
      injury: this.painTime ? this.injury : undefined,
      pain: smoothStep(this.painTime / 1.7),
    }
  }
}

export function traction(t: Travel) {
  const wade = 1 - 0.76 * smoothStep(t.water / 0.72)
  const hurt = 1 - t.pain * (t.injury === 'legs' ? 0.61 : 0.16)
  const stumble = 1 - 0.72 * Math.sin(Math.PI * t.trip)
  return wade * hurt * stumble * (1 - 0.29 * t.brush)
}

export function motion(t?: Travel) {
  if (!t) return
  if (t.climb) return 'Climb'
  if (t.trip) return 'Stumble'
  if (t.water > 0.055) return 'Wade'
  if (t.crawl > 0.45) return 'Crawl'
  if (t.sneak > 0.45) return 'Sneak'
  if (t.injury === 'legs') return 'Limp'
}
