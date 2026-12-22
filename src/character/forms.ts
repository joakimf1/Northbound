// The strokes a fighter knows, kept free of three.js so they can be tested.
// How the body moves through each is told in stroke-poses.ts, in seconds from
// its beginning; here is when it can hit, when the next stroke can take over
// and what it does. The kick and the shove are recorded clips on the
// traveller's model instead (docs/ASSET_INTAKE.md). Strokes are strung
// together: every weapon has its own order of quick strokes, and what a heavy
// blow becomes depends on how many quick ones led up to it. The order is one
// in which each stroke begins about where the last one left the weapon.
import { footing, type StrokePose } from './stroke-poses.ts'
import type { Style } from './weapon-motion.ts'

export interface Stroke {
  /** The part that is played, in seconds of the stroke. */
  from: number
  to: number
  /** Playback rate: seconds of the stroke per real second. */
  rate: number
  /** When the blade can hit. */
  hit: readonly [number, number]
  /** A stroke that is waiting takes over at this time. */
  link: number
  /** Footwork stays in the attack stance until this time. */
  commit: number
  /** A press after this is not remembered (too late to chain). */
  buffer: number
}

export interface Form extends Stroke {
  /** The body's way through it, or else the recorded clip. */
  pose?: StrokePose
  clip?: string
  /** Steps in: from and to in seconds, and metres forward. */
  step: readonly [number, number, number]
  /** Between the two bodies when the blade meets, in metres. */
  gap: number
  /** 0–1: how hard it lands with a one-handed blade. */
  force: number
  /** Told to the player. */
  name: string
  /** Wounds twice, breaks a guard and ends a string. */
  mighty?: boolean
}

type Times = readonly [start: number, end: number, link: number, to: number]

/** The motor moves the body while the foot that steps is in the air. */
const told = (name: string, pose: StrokePose, [start, end, link, to]: Times, metres: number, more: Partial<Form> = {}): Form => {
  const { from, to: lands } = footing(pose)!
  return {
    name, pose, from: 0, to, rate: 0.9, hit: [start, end], link, commit: link, buffer: to - 0.1,
    step: [from - 0.04, lands, metres], gap: 1.25, force: 0.55, ...more,
  }
}
const recorded = (name: string, clip: string, from: number, [start, end, link, to]: Times, rate: number, more: Partial<Form>): Form => ({
  name, clip, from, to, rate, hit: [start, end], link, commit: link, buffer: to - 0.04,
  step: [from, end, 0.3], gap: 1.05, force: 0.55, ...more,
})

export const forms = {
  // From the right shoulder down past the left knee.
  hew: told('Hew', 'hew', [0.2, 0.36, 0.44, 0.95], 0.36),
  // Back from the left at the height of the chest.
  backhand: told('Backhand', 'backhand', [0.18, 0.34, 0.41, 0.92], 0.34),
  // Level from the right, low in the knees.
  sweep: told('Sweep', 'sweep', [0.22, 0.38, 0.47, 1], 0.28, { force: 0.6 }),
  // Up from beside the right knee and out over the left shoulder.
  riser: told('Rising cut', 'riser', [0.21, 0.36, 0.45, 0.98], 0.34, { force: 0.6 }),
  // From the left shoulder down past the right knee.
  cross: told('Crossing cut', 'cross', [0.185, 0.35, 0.43, 0.95], 0.34, { force: 0.58 }),
  // Straight down from over the head.
  smash: told('Felling blow', 'smash', [0.315, 0.5, 0.7, 1.3], 0.36, { force: 0.8, mighty: true }),
  // The same out of a jump, landing deep in the knees.
  leap: told('Leaping blow', 'leap', [0.41, 0.58, 0.82, 1.45], 0.6, { force: 0.92, mighty: true }),
  // The point: from the hip, from beside the ear and up from the knee.
  thrust: told('Thrust', 'thrust', [0.23, 0.42, 0.47, 0.92], 0.3, { gap: 1.5, force: 0.5 }),
  highThrust: told('High thrust', 'highThrust', [0.24, 0.43, 0.48, 0.95], 0.3, { gap: 1.5, force: 0.52 }),
  lowThrust: told('Driving thrust', 'lowThrust', [0.31, 0.54, 0.66, 1.15], 0.42, { gap: 1.55, mighty: true, force: 0.7 }),
  // The same with a spear in both hands.
  pike: told('Thrust', 'pike', [0.23, 0.42, 0.48, 0.92], 0.3, { gap: 1.5, force: 0.52 }),
  highPike: told('High thrust', 'highPike', [0.25, 0.44, 0.5, 0.96], 0.3, { gap: 1.5, force: 0.54 }),
  lowPike: told('Driving thrust', 'lowPike', [0.32, 0.55, 0.68, 1.15], 0.42, { gap: 1.55, mighty: true, force: 0.72 }),
  // Lets go of a throwing spear at the first moment it could hit.
  cast: told('Throw', 'cast', [0.5, 0.6, 0.8, 1.25], 0, {}),
  // Shoulder and shield together.
  bash: recorded('Shove', 'Shield_Push_Left', 0.55, [1.05, 1.26, 1.42, 1.9], 1.5, { step: [0.9, 1.15, 0.2], gap: 0.95, force: 0.5 }),
  // The heel to the chest.
  kick: recorded('Front kick', 'Front_Kick', 0.36, [0.66, 0.9, 1.12, 1.5], 1.25, { step: [0.36, 0.86, 0.75], force: 0.68 }),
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
    light: ['thrust', 'hew', 'backhand', 'sweep', 'cross'],
    heavy: ['lowThrust', 'riser', 'leap'],
    way: { left: 'backhand', right: 'sweep', rush: 'lowThrust', dodge: 'riser' },
    counter: 'highThrust',
  },
  sword: {
    light: ['hew', 'backhand', 'sweep', 'cross', 'smash'],
    heavy: ['smash', 'riser', 'leap'],
    way: { left: 'backhand', right: 'sweep', rush: 'thrust', dodge: 'riser' },
    counter: 'cross',
  },
  axe: {
    light: ['hew', 'cross', 'riser', 'backhand', 'smash'],
    heavy: ['smash', 'sweep', 'leap'],
    way: { left: 'cross', right: 'sweep', rush: 'leap', dodge: 'riser' },
    counter: 'riser',
  },
  dane: {
    light: ['hew', 'backhand', 'riser', 'smash'],
    heavy: ['smash', 'backhand', 'leap'],
    way: { left: 'sweep', right: 'backhand', rush: 'leap', dodge: 'riser' },
    counter: 'cross',
  },
  spear: {
    light: ['thrust', 'highThrust', 'sweep', 'backhand', 'lowThrust'],
    heavy: ['lowThrust', 'sweep', 'highThrust'],
    way: { left: 'backhand', right: 'sweep', rush: 'lowThrust', dodge: 'highThrust' },
    counter: 'highThrust',
  },
  longSpear: {
    light: ['pike', 'highPike', 'backhand', 'sweep', 'lowPike'],
    heavy: ['lowPike', 'sweep', 'smash'],
    way: { left: 'sweep', right: 'backhand', rush: 'lowPike', dodge: 'highPike' },
    counter: 'highPike',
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
