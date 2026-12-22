// Attacks with a drawn weapon, kept free of three.js so they can be tested.
// From presses of the attack button and the frame time this decides which
// stroke plays (forms.ts), where in its clip, how strongly it shows, when the
// blade can hit, when the player is committed to it, how far the body is
// turned to aim it and how fast the feet carry it forward. A press while
// sheathed draws first. A press during a stroke is remembered and takes over
// as soon as the blade is through; one soon after it carries on the string.
import type { Sheath } from './draw.ts'
import { choose, forms, type Form, type FormId, type Way } from './forms.ts'
import { advanceStroke, type Style } from './weapon-motion.ts'

/** Seconds to fade a stroke out to rest. */
const fadeOut = 0.3
/** A press this long after a stroke still carries the string on. */
const memory = 0.55
/** Metres further than its own footwork a stroke reaches for an opponent. */
const closing = 0.75

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A blow as the one who is hit feels it. */
export interface Blow {
  /** 0–1: how hard. */
  force: number
  /** Wounds twice and goes through a guard. */
  mighty: boolean
  /** Part of a string: more came before it. */
  following: boolean
}

export type Attack = 'light' | 'heavy' | 'bash' | 'throw' | 'counter' | 'kick'

/** How much weight is behind the edge, beside a sword's. */
const heft = { seax: 0.85, sword: 1.05, axe: 1.14, dane: 1.32, spear: 1.02, longSpear: 1.16 } as const

export class Strike {
  id: FormId = 'stab'
  form: Readonly<Form> = forms.stab
  /** The stroke this one took over from, still showing underneath. */
  past?: { form: Readonly<Form>; id: FormId; time: number; weight: number }
  kind: Attack = 'light'
  style?: Style
  /** Strokes before this one in the string. */
  chain = 0
  /** True while a stroke plays. */
  playing = false
  /** Current time in the stroke clip, in clip seconds. */
  time = 0
  /** 0–1: how far the stroke has faded in. */
  weight = 0
  /** Counts strokes, so a target is hit at most once per stroke. */
  count = 0
  /** A press waiting to play. */
  queued = false
  finishing = false
  targetDistance = Infinity
  /** From the fist to the end of the weapon, in metres. */
  length = 0.88
  low = false
  private next: { kind: Attack; pace: number; style?: Style; way?: Way } = { kind: 'light', pace: 1 }
  private pace = 1
  private fadeIn = 0.13
  private since = Infinity
  private contactAge = Infinity
  private caughtAt?: number

  get stroke(): Readonly<Form> {
    return this.form
  }

  /** The opponent the stroke is meant for, told as it begins. */
  focus(distance: number, low: boolean, remaining?: number) {
    this.targetDistance = distance
    this.low = low && this.kind !== 'throw' && this.kind !== 'kick'
    const { kind } = this
    // A heavy attack is still a real sweep. Never award a hit from proximity.
    this.finishing = kind === 'heavy' && remaining !== undefined && remaining <= 2 && distance <= 2.25
    // End a fight with a leap, but stay on the ground over low prey.
    if (this.time > this.form.from) return
    if (this.low) {
      if (this.id === 'leap') this.take('cleave')
    } else if (this.finishing) this.take(this.style === 'longSpear' ? 'lowThrust' : 'leap')
  }

  private take(id: FormId) {
    this.id = id
    this.form = forms[id]
    this.time = this.kind === 'heavy' ? (this.form.wind ?? this.form.from) : this.form.from
  }

  /** Wounds twice, breaks a guard and ends the string. */
  get mighty() {
    return !!this.form.mighty || this.kind === 'heavy'
  }

  /** 0–1: how hard the stroke lands. */
  get force() {
    if (this.finishing) return 1
    const base = this.form.force * (this.kind === 'kick' || this.kind === 'bash' ? 1 : heft[this.style ?? 'seax'])
    return Math.min(0.98, base + (this.kind === 'heavy' ? 0.12 : 0.03 * this.chain))
  }

  // Settle over the back foot, drive through and recover. The clips that
  // swing the weapon have this in them; a thrust gets it here.
  get drive() {
    if (!this.playing || this.kind === 'throw' || this.form.hand === 'clip') return 0
    const t = this.sample
    const wind = smooth(0.15, 0.46, t) * (1 - smooth(0.46, 0.72, t))
    const push = smooth(0.46, 0.91, t) * (1 - smooth(1.12, 1.8, t))
    return (push - 0.53 * wind) * (this.finishing ? 1.35 : this.force) * (1 - this.release)
  }

  // Draw a long point back through the palm when the opponent gets inside
  // the normal thrust. The actual collision edge follows the weapon.
  get shortGrip() {
    if (!this.playing || this.kind === 'throw' || this.form.hand === 'clip') return 0
    const t = this.sample
    return (
      (1 - smooth(1.42, 2.36, this.targetDistance)) *
      smooth(0.15, 0.56, t) *
      (1 - smooth(1.18, 1.8, t)) *
      (1 - this.release)
    )
  }

  /** 0–1: how far the fighter stoops to reach low prey. */
  get dip() {
    if (!this.low || !this.playing) return 0
    const { from, hit, link } = this.form
    return (
      smooth(from, hit[0] + 0.12, this.sample) *
      (1 - smooth(hit[1] - 0.05, Math.max(link, hit[1] + 0.3), this.sample)) *
      (1 - this.release)
    )
  }

  /**
   * The attack button. Draws a sheathed weapon first (and strikes once it
   * is out). Returns false when the press is ignored.
   */
  press(sheath: Sheath, kind: Attack = 'light', pace = 1, style?: Style, way?: Way) {
    if (sheath.state === 'sheathing') return false
    if (this.playing && this.time > this.form.buffer) return false
    if (sheath.state === 'sheathed') sheath.toggle()
    if (this.playing && (this.kind === 'throw' || kind === 'throw')) return false
    this.next = { kind, pace, way, style: kind === 'light' || kind === 'heavy' || kind === 'counter' ? style : undefined }
    this.queued = true
    return true
  }

  /** Stops at once (sheathed, unequipped, reset). */
  reset() {
    this.playing = this.finishing = this.low = this.queued = false
    this.targetDistance = this.since = Infinity
    this.next = { kind: 'light', pace: 1 }
    this.kind = 'light'
    this.style = this.past = undefined
    this.chain = 0
    this.clearContact()
    this.time = 0
    this.weight = 0
  }

  /** Lets go of the recovery once the blade is through, to walk on. */
  leave() {
    if (!this.playing || this.committed || this.queued) return
    this.playing = false
    this.since = 0
  }

  private clearContact() {
    this.contactAge = Infinity
    this.caughtAt = undefined
  }

  // A yielding target gives a small kick. A guard catches the blade and
  // closes its damage window, while the recovery clock keeps running.
  contact(blocked = false) {
    if (!this.cutting || (!blocked && !this.style)) return
    if (blocked) this.caughtAt = this.time
    if (blocked || this.contactAge === Infinity) this.contactAge = 0
  }

  get caught() {
    return this.caughtAt !== undefined
  }
  get recoil() {
    const age = this.contactAge
    return (
      smooth(0, 0.053, age) *
      (1 - smooth(0.053, this.caught ? 0.35 : 0.21, age)) *
      (this.caught ? 1 : 0.32)
    )
  }
  get sample() {
    return this.caughtAt === undefined
      ? this.time
      : this.caughtAt - 0.11 * smooth(0, 0.13, this.contactAge)
  }
  get release() {
    return this.caught ? smooth(0.06, 0.36, this.contactAge) : 0
  }
  /** 0–1 share of the whole pose the stroke supplies. */
  get bodyWeight() {
    return smooth(0, 1, this.weight) * (1 - this.release)
  }
  /** The same for the weapon hand, where a clip swings it. */
  get swing() {
    return this.share((form) => form.hand === 'clip')
  }
  /** The same for a knife, which only turns in the fist for a cut. */
  get slash() {
    return this.share((form) => form.hand === 'clip' && !form.point)
  }
  private share(counts: (form: Readonly<Form>) => boolean) {
    const now = this.bodyWeight
    const before = this.past && counts(this.past.form) ? this.past.weight : 0
    return (counts(this.form) ? now : 0) + (1 - now) * before
  }

  /** True while the blade can hit. */
  get cutting() {
    const [a, b] = this.form.hit
    return !this.caught && this.kind !== 'throw' && this.playing && this.time >= a && this.time <= b
  }

  /** True while the player is committed to the attack line. */
  get committed() {
    return this.playing && this.time < this.form.commit
  }

  /** Radians to turn the body so the stroke goes where the player faces. */
  get turn() {
    return this.playing || this.weight ? turnOf(this.form, this.time) : 0
  }

  /** Metres a second the feet carry the fighter forward now. */
  get lunge() {
    if (!this.playing || this.kind === 'throw' || this.caught) return 0
    const { step, gap, rate } = this.form
    const [a, b, own] = step
    const u = (this.time - a) / (b - a)
    if (u <= 0 || u >= 1) return 0
    // What is left of the step now, so that an opponent who gives ground or
    // comes closer is still met at the right distance.
    const left = 1 - smooth(0, 1, u)
    const most = own + (this.id === 'leap' ? closing * 1.7 : closing)
    const metres =
      this.targetDistance === Infinity
        ? own
        : Math.min(most, Math.max(0, this.targetDistance - gap - this.extent) / left)
    return Math.min(7, ((metres * 6 * u * (1 - u)) / (b - a)) * rate * this.pace)
  }

  /** How much closer or further off this weapon lands than a sword. */
  private get extent() {
    if (this.style === 'dane') return -0.1
    if (this.style === 'longSpear') return 0.2
    return Math.min(0.1, Math.max(-0.33, (this.length - 0.88) * 0.75))
  }

  /** What the stroke does to whoever it lands on. */
  get blow(): Blow {
    return { force: this.force, mighty: this.mighty, following: this.chain > 0 }
  }

  private begin() {
    const { kind, pace, style, way } = this.next
    const linked = (this.playing || this.since < memory) && !this.caught
    const showing = this.bodyWeight
    this.past = showing > 0.02 ? { form: this.form, id: this.id, time: this.sample, weight: showing } : undefined
    const last = linked ? this.id : undefined
    // A mighty blow, or a guard, ends the string.
    this.chain = linked && !this.mighty ? this.chain + 1 : 0
    this.kind = kind
    this.style = style
    this.queued = this.finishing = this.low = false
    this.targetDistance = Infinity
    this.clearContact()
    this.playing = true
    this.weight = 0
    this.since = Infinity
    this.count++
    this.take(
      kind === 'kick' ? 'kick'
        : kind === 'bash' ? 'bash'
        : kind === 'throw' ? 'thrust'
        : choose(style, kind, this.chain, { way, last }),
    )
    // Use half of the wind-up to come out of the last stroke, and more with a
    // long axe or where the weapon turns over between a cut and a thrust.
    const windup = (this.form.hit[0] - this.time) / this.form.rate
    const turned = style === 'dane' || (this.past && (this.past.form.hand === 'clip') !== (this.form.hand === 'clip'))
    this.fadeIn = Math.min(0.22, Math.max(0.11, windup * (turned ? 0.9 : 0.5)))
    this.pace = pace * { light: 1, heavy: 0.86, bash: 1, throw: 1.2, counter: 1.3, kick: 1 }[kind]
  }

  update(dt: number, sheath: Sheath) {
    const step = Math.max(0, dt)
    if (sheath.state !== 'drawn' && sheath.state !== 'drawing') this.reset()
    if (this.playing) {
      const s = this.form
      this.contactAge += step
      this.time = advanceStroke(this.style, this.time, step * s.rate * this.pace, s.hit, this.kind === 'heavy')
      if (this.time >= s.to) {
        this.time = s.to
        this.playing = false
        this.since = 0
      }
    } else this.since += step
    if (this.queued && sheath.state === 'drawn' && (!this.playing || this.time >= this.form.link)) this.begin()
    const showing = this.playing && this.time < this.form.to - 0.12
    this.weight = Math.min(1, Math.max(0, this.weight + (showing ? step / this.fadeIn : -step / fadeOut)))
    if (this.past) {
      this.past.time = Math.min(this.past.form.to, this.past.time + step * this.past.form.rate)
      if (this.weight === 1 || !this.playing) this.past = undefined
    }
  }
}

/** How far a stroke turns the body at clip time `t`. */
export function turnOf({ turn, turnIn, turnOut }: Readonly<Form>, t: number) {
  return turn * (turnIn ? smooth(...turnIn, t) : 1) * (turnOut ? 1 - smooth(...turnOut, t) : 1)
}
