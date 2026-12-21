import {separate} from './spacing.ts'
// A sparring partner's mind, kept free of three.js so it can be tested.
// A bout is fought to three touches. The partner waits until the player
// comes close with a drawn blade, then keeps a guard facing them, closes the
// distance, attacks after shorter or longer pauses and sometimes raises the
// shield as the player strikes. A touch makes him flinch; three and he
// yields. Three touches on the player and he wins the bout. The player can
// guard against his swing when facing him, and a guard raised just in time
// is a parry that staggers him and leaves him open. After a touch either
// way he steps back for a moment; now and then he follows one swing with
// another at once. He steps round walls and sheds rather than into them.
// Nobody dies:
// defeat in Northbound is never death (docs/GAME_DESIGN.md).

import { guardCovers, type HitZone } from './contact.ts'

export type SparState =
  | 'waiting' // idle at his spot, not fighting
  | 'guard' // facing the player, keeping distance
  | 'attack' // swinging
  | 'block' // shield up against the player's stroke
  | 'flinch' // struck
  | 'stagger' // his swing was parried; open to a stroke
  | 'yielded' // the player won the bout
  | 'won' // the partner won the bout

export interface SparTiming {
  /** The attack clip: seconds played, and when it can touch the player. */
  attack: { length: number; hit: readonly [number, number] }
  flinch: number
  /** Seconds off balance after a parried swing. */
  stagger: number
  /** Seconds after a bout ends before another can start. */
  rest: number
}

/** Timings for the raider's clips (docs/ASSET_INTAKE.md). */
export const raiderTiming: SparTiming = {
  attack: { length: 2.1, hit: [0.66, 0.9] },
  flinch: 0.95,
  stagger: 1.5,
  rest: 6,
}

export interface Spot {
  x: number
  z: number
}

/** What the player is doing this tick, as the partner sees it. */
export interface Opponent extends Spot {
  /** True while the player holds a drawn blade. */
  armed: boolean
  /** True on the tick the player starts a stroke. */
  strikes: boolean
  /** True while the player's stroke can still land. */
  striking: boolean
  /** Facing as a yaw (forward is (-sin, -cos)); needed for guarding. */
  yaw?: number
  /** The player's guard: up, or up and just raised (a parry). */
  guard?: 'none' | 'up' | 'parry'
  /** Developer immortality (src/dev/tools.ts): every blow is taken on the guard. */
  untouchable?: boolean
}

export type SparEvent =
  | { kind: 'challenge' }
  | { kind: 'swing' }
  | { kind: 'touch-player'; zone?: HitZone }
  | { kind: 'guarded' }
  | { kind: 'parried' }
  | { kind: 'won' }
  | { kind: 'reset' }

const engage = 4.5 // a drawn blade this close starts a bout
const leave = 12 // walking this far away ends it
const close = 1.55 // he keeps about this distance
const reach = 2.05 // his attack touches within this distance …
const cone = 1.15 // … and this angle off his facing (radians)
// His axe head only reaches about 1.2 m ahead in the clip, so he steps in
// as he swings; a player who steps back makes him miss (when swept).
const lunge = { from: 0.45, to: 0.8, speed: 1.0, nearest: 0.95 }
const regroupDistance = 2.5 // he backs off to this distance after a touch …
const regroupTime = 1.3 // … for this long
const doubleChance = 0.3 // chance to follow a swing at once with another
const lookAhead = 0.5 // metres checked ahead of each step for walls …
const probes = [0.08, 0.16, 0.3, 0.5, 0.75, 1] // … at these fractions
const walkSpeed = 1.3
const turnRate = 6

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Sparring {
  state: SparState = 'waiting'
  /** Seconds in the current state. */
  time = 0
  x: number
  z: number
  /** Facing as a yaw: forward is (-sin, -cos), like the player. */
  yaw: number
  /** 0–1 how fast he walks, for the gait. */
  pace = 0
  readonly score = { player: 0, partner: 0 }
  /** Which flinch clip to show next (0 or 1). */
  flinchVariant = 0
  /**
   * True when the game sweeps his axe against the player and reports
   * contact with `axeLanded`; otherwise a touch is judged by reach and
   * angle in his swing's time window.
   */
  swept = false
  readonly home: Readonly<Spot & { yaw: number }>
  readonly timing: SparTiming
  private pause = 1.2
  private shove = 0
  private side = 1
  private orbit = 0
  private held = 0
  fallen = 0
  disarmed = 0

  get opening() {
    return (
      this.state === 'stagger' ||
      this.state === 'flinch' ||
      (this.state === 'attack' && this.time > this.timing.attack.hit[1])
    )
  }
  clash() {
    if (!this.cutting || this.touchedThisSwing) return false
    this.touchedThisSwing = true
    this.enter('stagger')
    this.nextPause()
    return true
  }
  catchHold(kind: 'push' | 'throw' | 'strip') {
    if (!this.fighting || this.fallen || this.disarmed || this.held || this.cutting) return false
    if (kind !== 'push' && !this.opening) return false
    this.enter('stagger')
    this.held = kind === 'push' ? 0.04 : 0.48
    this.nextPause()
    return true
  }
  releaseHold(kind: 'push' | 'throw' | 'strip') {
    this.held = 0
    if (kind === 'push') this.shove = 0.26
    if (kind === 'throw') this.fallen = Math.max(this.fallen, 1.92)
    if (kind === 'strip') this.disarmed = 3.1
  }

  private touchedThisSwing = false
  private regroup = 0
  private readonly random: () => number
  private readonly blocked: (x: number, z: number) => boolean
  constructor(
    home: Spot & { yaw: number },
    timing = raiderTiming,
    random: () => number = Math.random,
    /** True where he cannot stand (walls, sheds); none by default. */
    blocked: (x: number, z: number) => boolean = () => false,
  ) {
    this.home = home
    this.timing = timing
    this.random = random
    this.blocked = blocked
    this.x = home.x
    this.z = home.z
    this.yaw = home.yaw
  }

  /** Touches needed to win a bout. */
  static readonly touches = 3

  get fighting() {
    return this.state !== 'waiting' && this.state !== 'yielded' && this.state !== 'won'
  }

  /** True while his swing can touch the player. */
  get cutting() {
    const [a, b] = this.timing.attack.hit
    return this.state === 'attack' && this.time >= a && this.time <= b
  }

  private enter(state: SparState) {
    if (state === 'waiting') this.held = this.shove = this.fallen = this.disarmed = 0
    this.state = state
    this.time = 0
  }

  private nextPause() {
    // Shorter or longer pauses between attacks: 0.7–2.6 s.
    this.pause = 0.7 + 1.9 * this.random()
  }

  /**
   * The player's blade reached him. Returns 'blocked', 'touched' or
   * 'yielded' (the third touch), or undefined when he is not in a bout.
   */
  struck(zone?: HitZone, breakGuard = false, force = 0): 'blocked' | 'touched' | 'yielded' | undefined {
    if (!this.fighting || this.fallen > 0) return undefined
    if (this.state === 'block' && !breakGuard) return 'blocked'
    this.score.player++
    this.flinchVariant = zone ? Number(zone !== 'body') : 1 - this.flinchVariant
    this.nextPause()
    this.regroup = regroupTime
    if (this.score.player >= Sparring.touches) {
      this.fallen = 2.22
      this.enter('yielded')
      return 'yielded'
    }
    if (force) this.shove = .095 + .14 * force
    this.enter('flinch')
    return 'touched'
  }

  /**
   * His axe reached the player (swept by the game; see `swept`). Counts
   * once per swing, only while the swing can cut.
   */
  axeLanded(player: Opponent): SparEvent[] {
    if (!this.cutting || this.touchedThisSwing) return []
    return this.land(player)
  }

  /** A blow reaching the player: guarded, parried or a touch. */
  private land(player: Opponent): SparEvent[] {
    this.touchedThisSwing = true
    // Facing him with the guard up, the player takes it on the arm.
    const guard = player.guard ?? 'none'
    const bearing = Math.atan2(player.x - this.x, player.z - this.z)
    const facing = player.yaw !== undefined && guardCovers(player.yaw, bearing, false)
    if ((guard !== 'none' && facing) || player.untouchable) {
      if (guard === 'parry' && facing && guardCovers(player.yaw!, bearing, true)) {
        this.enter('stagger')
        this.nextPause()
        return [{ kind: 'parried' }]
      }
      return [{ kind: 'guarded' }]
    }
    this.score.partner++
    this.regroup = regroupTime
    if (this.score.partner >= Sparring.touches) {
      this.enter('won')
      return [{ kind: 'touch-player' }, { kind: 'won' }]
    }
    return [{ kind: 'touch-player' }]
  }

  update(dt: number, player: Opponent): SparEvent[] {
    const events: SparEvent[] = []
    const step = Math.max(0, Math.min(dt, 0.1))
    this.time += step
    this.fallen = Math.max(0, this.fallen - step)
    this.disarmed = Math.max(0, this.disarmed - step)
    this.held = Math.max(0, this.held - step)
    if (this.fallen || this.held) {
      this.pace = 0
      return events
    }
    const dx = player.x - this.x,
      dz = player.z - this.z
    const distance = Math.hypot(dx, dz)
    const toward = Math.atan2(-dx, -dz)
    let wantYaw = toward
    let move = 0, circle = 0
    switch (this.state) {
      case 'waiting': {
        wantYaw = this.home.yaw
        // Walk back to his spot if a bout ended elsewhere.
        const hx = this.home.x - this.x,
          hz = this.home.z - this.z
        if (Math.hypot(hx, hz) > 0.1) {
          wantYaw = Math.atan2(-hx, -hz)
          move = Math.min(walkSpeed, Math.hypot(hx, hz) / step)
        }
        if (player.armed && distance < engage) {
          this.score.player = this.score.partner = 0
          this.enter('guard')
          this.nextPause()
          events.push({ kind: 'challenge' })
        }
        break
      }
      case 'guard': {
        if (distance > leave || !player.armed) {
          this.enter('waiting')
          events.push({ kind: 'reset' })
          break
        }
        // Keep his distance: close in, or back off for a moment after a touch.
        this.regroup = Math.max(0, this.regroup - step)
        const keep = this.regroup > 0 ? regroupDistance : close
        if (distance > keep + 0.25) move = walkSpeed
        else if (distance < keep - 0.45) move = -walkSpeed * (this.regroup > 0 ? 0.9 : 0.6)
        this.orbit += step
        if(!move && this.pause>.32 && !this.disarmed && !this.regroup) {
          circle=this.side*Math.sin(this.orbit*2.5)*.63
        }
        if (!this.disarmed) this.pause -= step
        const facing = Math.abs(wrap(toward - this.yaw)) < 0.5
        if (player.strikes && distance < reach + 0.6 && this.random() < 0.4) {
          this.enter('block')
        } else if (!this.disarmed && this.pause <= 0 && distance < reach && facing) {
          this.side *= -1
          this.enter('attack')
          this.touchedThisSwing = false
          events.push({ kind: 'swing' })
        }
        break
      }
      case 'block':
        // Shield up for as long as the player's stroke can land.
        if (!player.striking && this.time > 0.45) this.enter('guard')
        break
      case 'attack': {
        // Committed: he turns a little toward the player while winding up.
        if (this.time > this.timing.attack.hit[0]) wantYaw = this.yaw
        if (this.time >= lunge.from && this.time <= lunge.to && distance > lunge.nearest)
          move = lunge.speed
        if (this.cutting && !this.touchedThisSwing && !this.swept) {
          const off = Math.abs(wrap(toward - this.yaw))
          if (distance < reach && off < cone) {
            events.push(...this.land(player))
            if (this.state !== 'attack') break
          }
        }
        if (this.time >= this.timing.attack.length) {
          this.enter('guard')
          this.nextPause()
          // Now and then a second swing follows at once.
          if (this.regroup <= 0 && this.random() < doubleChance) this.pause = 0.2
        }
        break
      }
      case 'flinch':
        wantYaw = this.yaw
        if (this.time >= this.timing.flinch) this.enter('guard')
        break
      case 'stagger':
        wantYaw = this.yaw
        if (this.time >= this.timing.stagger) this.enter('guard')
        break
      case 'yielded':
      case 'won':
        if (this.time >= this.timing.rest && (!player.armed || distance > engage)) {
          this.enter('waiting')
          events.push({ kind: 'reset' })
        }
        break
    }
    // Keep the dropped weapon on the ground until he can recover it.
    if (this.disarmed) {
      move = 0
      wantYaw = this.yaw
    }
    if (this.shove > 0) {
      move = -4.6 * (this.shove / 0.26)
      this.shove = Math.max(0, this.shove - step)
    }
    // Turn, then step along the facing (backing off keeps the facing).
    this.yaw += Math.max(-turnRate * step, Math.min(turnRate * step, wrap(wantYaw - this.yaw)))
    this.yaw = wrap(this.yaw)
    // Step along the facing (waiting) or toward the player (backing off
    // when negative), bending round anything in the way.
    let along = this.state === 'waiting' ? this.yaw : toward
    if (move < 0) along += Math.PI
    if(circle && this.state==='guard'){
      along+=Math.sign(circle)*Math.PI/2
      move=Math.abs(circle)
    }
    let speed = Math.abs(move)
    if (speed > 0) {
      const bend = [0, 0.5, -0.5, 1, -1, 1.5, -1.5].find(
        (b) =>
          !probes.some((f) =>
            this.blocked(
              this.x - Math.sin(along + b) * lookAhead * f,
              this.z - Math.cos(along + b) * lookAhead * f,
            ),
          ),
      )
      if (bend === undefined) speed = 0
      else {
        along += bend
        speed *= Math.cos(bend * 0.5)
      }
    }
    this.x += -Math.sin(along) * speed * step
    this.z += -Math.cos(along) * speed * step
    if(this.fighting)separate(this,player,.78,(x,z)=>!this.blocked(x,z),Math.PI/2-this.yaw)
    this.pace = speed / walkSpeed
    return events
  }
}
