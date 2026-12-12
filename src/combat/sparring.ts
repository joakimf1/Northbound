// A sparring partner's mind, kept free of three.js so it can be tested.
// A bout is fought to three touches. The partner waits until the player
// comes close with a drawn blade, then keeps a guard facing them, closes the
// distance, attacks after shorter or longer pauses and sometimes raises the
// shield as the player strikes. A touch makes him flinch; three and he
// yields. Three touches on the player and he wins the bout. The player can
// guard against his swing when facing him, and a guard raised just in time
// is a parry that staggers him and leaves him open. Nobody dies:
// defeat in Northbound is never death (docs/GAME_DESIGN.md).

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
}

export type SparEvent =
  | { kind: 'challenge' }
  | { kind: 'swing' }
  | { kind: 'touch-player' }
  | { kind: 'guarded' }
  | { kind: 'parried' }
  | { kind: 'won' }
  | { kind: 'reset' }

const engage = 4.5 // a drawn blade this close starts a bout
const leave = 12 // walking this far away ends it
const close = 1.55 // he keeps about this distance
const reach = 2.05 // his attack touches within this distance …
const cone = 1.15 // … and this angle off his facing (radians)
const guardCone = 1.2 // the player's guard covers blows this far off their facing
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
  readonly home: Readonly<Spot & { yaw: number }>
  readonly timing: SparTiming
  private pause = 1.2
  private touchedThisSwing = false
  private readonly random: () => number
  constructor(
    home: Spot & { yaw: number },
    timing = raiderTiming,
    random: () => number = Math.random,
  ) {
    this.home = home
    this.timing = timing
    this.random = random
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
  struck(): 'blocked' | 'touched' | 'yielded' | undefined {
    if (!this.fighting) return undefined
    if (this.state === 'block') return 'blocked'
    this.score.player++
    this.flinchVariant = 1 - this.flinchVariant
    this.nextPause()
    if (this.score.player >= Sparring.touches) {
      this.enter('yielded')
      return 'yielded'
    }
    this.enter('flinch')
    return 'touched'
  }

  update(dt: number, player: Opponent): SparEvent[] {
    const events: SparEvent[] = []
    const step = Math.max(0, Math.min(dt, 0.1))
    this.time += step
    const dx = player.x - this.x,
      dz = player.z - this.z
    const distance = Math.hypot(dx, dz)
    const toward = Math.atan2(-dx, -dz)
    let wantYaw = toward
    let move = 0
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
        if (distance > close + 0.25) move = walkSpeed
        else if (distance < close - 0.45) move = -walkSpeed * 0.6
        this.pause -= step
        const facing = Math.abs(wrap(toward - this.yaw)) < 0.5
        if (player.strikes && distance < reach + 0.6 && this.random() < 0.4) {
          this.enter('block')
        } else if (this.pause <= 0 && distance < reach && facing) {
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
        if (this.cutting && !this.touchedThisSwing) {
          const off = Math.abs(wrap(toward - this.yaw))
          if (distance < reach && off < cone) {
            this.touchedThisSwing = true
            // Facing him with the guard up, the player takes it on the arm.
            const guard = player.guard ?? 'none'
            const facing =
              player.yaw !== undefined &&
              Math.abs(wrap(Math.atan2(dx, dz) - player.yaw)) < guardCone
            if (guard !== 'none' && facing) {
              if (guard === 'parry') {
                this.enter('stagger')
                this.nextPause()
                events.push({ kind: 'parried' })
              } else events.push({ kind: 'guarded' })
              break
            }
            this.score.partner++
            events.push({ kind: 'touch-player' })
            if (this.score.partner >= Sparring.touches) {
              this.enter('won')
              events.push({ kind: 'won' })
              break
            }
          }
        }
        if (this.time >= this.timing.attack.length) {
          this.enter('guard')
          this.nextPause()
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
    // Turn, then step along the facing (backing off keeps the facing).
    this.yaw += Math.max(-turnRate * step, Math.min(turnRate * step, wrap(wantYaw - this.yaw)))
    this.yaw = wrap(this.yaw)
    const along = this.state === 'waiting' ? this.yaw : toward
    this.x += -Math.sin(along) * move * step
    this.z += -Math.cos(along) * move * step
    this.pace = Math.abs(move) / walkSpeed
    return events
  }
}
