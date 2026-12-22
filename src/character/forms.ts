// The strokes a fighter knows, kept free of three.js so they can be tested.
// Each is a stretch of a recorded clip with its own footwork (the clips are
// on the traveller's model, see docs/ASSET_INTAKE.md). The times were read
// from the path of the blade: when it swings, when it can hit and when the
// next stroke can take over. Strokes are strung together: every weapon has
// its own order of quick strokes, and what a heavy blow becomes depends on
// how many quick ones led up to it. The order is one in which each stroke
// begins about where the last one left the weapon (tests/strokes.test.ts).
import type { Style } from './weapon-motion.ts'

export interface Stroke {
  /** Part of the clip that is played, in clip seconds. */
  from: number
  to: number
  /** Playback rate: clip seconds per real second. */
  rate: number
  /** Clip seconds in which the blade can hit. */
  hit: readonly [number, number]
  /** A stroke that is waiting takes over at this clip time. */
  link: number
  /** Footwork stays in the attack stance until this clip time. */
  commit: number
  /** A press after this clip time is not remembered (too late to chain). */
  buffer: number
  /**
   * The clip swings off to one side; the body is turned by `turn` radians
   * (positive to the right) so that the blade passes straight ahead. A pair
   * of times eases the turn in and out (clip seconds) while the feet move;
   * without them it comes and goes with the stroke.
   */
  turn: number
  turnIn?: readonly [number, number]
  turnOut?: readonly [number, number]
}

/**
 * Who moves the weapon hand: the clip, or prop-pose.ts, which drives the
 * point forward on a middle, high or low line over the clip's lunge.
 */
export type Hand = 'clip' | 'mid' | 'high' | 'low'

export interface Form extends Stroke {
  clip: string
  hand: Hand
  /** Steps in: from and to in clip seconds, and metres forward. */
  step: readonly [number, number, number]
  /** Between the two bodies when the blade meets, in metres. */
  gap: number
  /** 0–1: how hard it lands with a one-handed blade. */
  force: number
  /** Told to the player. */
  name: string
  /** Wounds twice, breaks a guard and ends a string. */
  mighty?: boolean
  /** Where a heavy blow begins, further back in the clip, to be seen coming. */
  wind?: number
  /** The point leads: a knife keeps the grip it was drawn with. */
  point?: boolean
}

const form = (
  name: string,
  clip: string,
  [from, start, end, link, to]: readonly [number, number, number, number, number],
  rate: number,
  more: Partial<Form>,
): Form => ({
  name, clip, from, to, rate, hit: [start, end], link, commit: link, buffer: to - 0.04,
  turn: 0, step: [from, end, 0.3], gap: 1.25, force: 0.55, hand: 'clip', ...more,
})

export const forms = {
  // Seax_Stab: a wind-up, a lunge whose point travels about a metre and a
  // recovery. The lunge heads 47° left of the starting facing.
  stab: form('Thrust', 'Seax_Stab', [0.15, 0.56, 1.2, 1.42, 2.45], 1.7, {
    commit: 1.7, buffer: 2.3, turn: 0.82, turnIn: [0.3, 0.62], turnOut: [1.5, 2.3], step: [0.4, 0.85, 0.22], gap: 1.5, force: 0.46, point: true,
  }),
  // Lunge: the same footwork with a long weapon, on three lines.
  thrust: form('Thrust', 'Seax_Stab', [0.15, 0.56, 1.2, 1.5, 2.45], 1.7, {
    hand: 'mid', commit: 1.7, buffer: 2.3, turn: 0.82, turnIn: [0.3, 0.62], turnOut: [1.5, 2.3], step: [0.4, 0.9, 0.22], gap: 1.5,
  }),
  highThrust: form('High thrust', 'Seax_Stab', [0.15, 0.56, 1.2, 1.5, 2.45], 1.7, {
    hand: 'high', commit: 1.7, buffer: 2.3, turn: 0.82, turnIn: [0.3, 0.62], turnOut: [1.5, 2.3], step: [0.4, 0.9, 0.22], gap: 1.5,
  }),
  lowThrust: form('Driving thrust', 'Seax_Stab', [0.15, 0.56, 1.2, 1.7, 2.45], 1.7, {
    hand: 'low', commit: 1.7, buffer: 2.3, turn: 0.82, turnIn: [0.3, 0.62], turnOut: [1.5, 2.3], step: [0.4, 0.9, 0.34], gap: 1.55, mighty: true, force: 0.7,
  }),
  // From the right shoulder down past the left knee, stepping in.
  hew: form('Hew', 'Weapon_Combo_1', [0.2, 0.46, 0.82, 0.96, 1.1], 1.25, { turn: 0.62, step: [0.2, 0.7, 0.42], gap: 1.3 }),
  // Back from the left at chest height with the next step.
  backhand: form('Backhand', 'Weapon_Combo_1', [1, 1.24, 1.56, 1.66, 1.9], 1.3, { step: [1, 1.42, 0.5], gap: 1.3 }),
  // A hop into an overhead blow that ends on one knee.
  smash: form('Felling blow', 'Weapon_Combo_1', [1.76, 2.4, 2.62, 2.95, 3.4], 1.5, {
    turn: 0.2, step: [1.76, 2.5, 0.2], gap: 1.15, force: 0.8, mighty: true,
  }),
  // Level across the chest from the right, all from the hips.
  sweep: form('Sweep', 'Right_Hand_Sword_Slash', [0.16, 0.43, 0.66, 0.78, 1.3], 1.2, { step: [0.18, 0.55, 0.05], gap: 1.1 }),
  // Up from behind the right hip and out over the left shoulder.
  wide: form('Reaping cut', 'Wide_Slash', [0.28, 0.63, 0.84, 1.02, 1.25], 1.2, { turn: -0.5, step: [0.5, 0.82, 0.1], gap: 1.35, force: 0.66, wind: 0.08 }),
  // The way back: down across the body from the left shoulder.
  hook: form('Hooking cut', 'Wide_Slash', [1.02, 1.2, 1.39, 1.5, 1.85], 1.2, { turn: 0.1, step: [1.02, 1.3, 0.05], gap: 1.05 }),
  // A long lunge with the weapon coming down from behind the head.
  cleave: form('Cleave', 'Axe_Combo', [0.32, 0.6, 0.79, 0.95, 1.2], 1.25, { turn: 0.72, step: [0.34, 0.72, 0.3], gap: 1.4, force: 0.68, wind: 0.04 }),
  // Rising out of the lunge, from the ground up past the right ear.
  riser: form('Rising cut', 'Axe_Combo', [0.98, 1.13, 1.28, 1.44, 1.6], 1.15, { turn: -0.15, step: [0.98, 1.24, 0.2], gap: 1.25, force: 0.6 }),
  // Straight down in front, feet together.
  crash: form('Split', 'Axe_Combo', [1.36, 1.68, 1.84, 2.02, 2.4], 1.25, { turn: -0.15, step: [1.36, 1.72, 0.12], gap: 1.22, force: 0.72 }),
  // A leap with the weapon swung over the head, landing in a crouch.
  leap: form('Leaping blow', 'Sword_Judgment', [0.36, 0.92, 1.08, 1.5, 1.85], 1.35, {
    turn: 0.42, step: [0.62, 0.98, 0], gap: 1, force: 0.92, mighty: true, wind: 0.12,
  }),
  // Shoulder and shield together.
  bash: form('Shove', 'Shield_Push_Left', [0.55, 1.05, 1.26, 1.42, 1.9], 1.5, { step: [0.9, 1.15, 0.2], gap: 0.95, force: 0.5 }),
  // The heel to the chest.
  kick: form('Front kick', 'Front_Kick', [0.36, 0.66, 0.9, 1.12, 1.5], 1.25, { step: [0.36, 0.86, 0.75], gap: 1.05, force: 0.68 }),
} as const satisfies Record<string, Form>

export type FormId = keyof typeof forms

/** What the feet were doing when the stroke was called for. */
export type Way = 'left' | 'right' | 'rush' | 'dodge'

interface Weapon {
  /** Quick strokes in order. The string starts over after the last. */
  light: readonly FormId[]
  /** The heavy blow after none, one, two or more quick strokes. */
  heavy: readonly FormId[]
  /** An opener that goes with the feet. */
  way: Readonly<Record<Way, FormId>>
  counter: FormId
}

export const weapons: Readonly<Record<Style | 'seax', Weapon>> = {
  seax: {
    light: ['stab', 'backhand', 'hew', 'sweep', 'cleave'],
    heavy: ['cleave', 'riser', 'leap'],
    way: { left: 'backhand', right: 'sweep', rush: 'cleave', dodge: 'riser' },
    counter: 'stab',
  },
  sword: {
    light: ['hew', 'sweep', 'backhand', 'smash'],
    heavy: ['cleave', 'riser', 'leap'],
    way: { left: 'backhand', right: 'sweep', rush: 'thrust', dodge: 'riser' },
    counter: 'backhand',
  },
  axe: {
    light: ['cleave', 'riser', 'crash', 'wide', 'smash'],
    heavy: ['wide', 'smash', 'leap', 'leap', 'smash'],
    way: { left: 'hook', right: 'wide', rush: 'leap', dodge: 'riser' },
    counter: 'hook',
  },
  dane: {
    light: ['wide', 'hook', 'smash'],
    heavy: ['cleave', 'leap'],
    way: { left: 'hook', right: 'wide', rush: 'leap', dodge: 'cleave' },
    counter: 'hook',
  },
  spear: {
    light: ['thrust', 'highThrust', 'sweep', 'lowThrust'],
    heavy: ['lowThrust', 'wide', 'leap'],
    way: { left: 'highThrust', right: 'sweep', rush: 'lowThrust', dodge: 'highThrust' },
    counter: 'highThrust',
  },
  longSpear: {
    light: ['thrust', 'highThrust', 'wide', 'hook', 'lowThrust'],
    heavy: ['lowThrust', 'wide', 'lowThrust'],
    way: { left: 'highThrust', right: 'wide', rush: 'lowThrust', dodge: 'highThrust' },
    counter: 'highThrust',
  },
}

/** The stroke for the `chain`th press in a string. */
export function choose(
  style: Style | undefined,
  kind: 'light' | 'heavy' | 'counter',
  chain: number,
  { way, last }: { way?: Way; last?: FormId } = {},
): FormId {
  const weapon = weapons[style ?? 'seax']
  if (kind === 'counter') return weapon.counter
  if (kind === 'heavy') return weapon.heavy[Math.min(chain, weapon.heavy.length - 1)]!
  const next = weapon.light[chain % weapon.light.length]!
  // The feet choose the opener, and later on any stroke but the last of a
  // string, as long as the same one does not come twice in a row.
  if (way && chain < weapon.light.length - 1) {
    const other = weapon.way[way]
    if (other !== last) return other
  }
  return next === last ? weapon.light[(chain + 1) % weapon.light.length]! : next
}

const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Metres the feet have carried the body forward by clip time `t`. */
export const stepped = ({ step: [a, b, metres] }: Form, t: number) => metres * ease(a, b, t)
