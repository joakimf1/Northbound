// Drawing and sheathing a weapon, kept free of three.js so it can be tested.
// From a toggle and the frame time it decides which upper-body clip plays,
// where in it, how strongly each layer shows, when the weapon changes hands
// and how strongly the hand reaches for the sheath. The character module
// applies these to its clips; the gear module moves the weapon.

/** One transition clip, in that clip's own seconds. */
export interface Stroke {
  /** Part of the clip that is played. */
  from: number
  to: number
  /** When the hand closes on (drawing) or lets go of (sheathing) the grip. */
  grip: number
  /** Playback rate: clip seconds per real second. */
  rate: number
  /** The reach toward the sheath fades in from `reach[0]`, holds full at
   * `grip` and is gone by `reach[1]`. */
  reach: readonly [number, number]
}

/**
 * Timing for the Meshy traveller's Seax_Draw and Seax_Sheathe clips,
 * measured from the right hand's path (docs/ASSET_INTAKE.md). The draw clip
 * reaches twice; play from the second reach.
 */
export const seaxStrokes: Readonly<Record<'draw' | 'sheathe', Stroke>> = {
  draw: { from: 1.05, to: 2.97, grip: 1.78, rate: 1.45, reach: [1.38, 2.12] },
  sheathe: { from: 0, to: 2.97, grip: 1.35, rate: 1.6, reach: [0.92, 1.68] },
}

export type DrawState = 'sheathed' | 'drawing' | 'drawn' | 'sheathing'

/** Seconds to fade layers in and out. */
const fades = { layer: 0.18, guard: 0.4 }

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const toward = (value: number, target: number, step: number) =>
  value + Math.max(-step, Math.min(step, target - value))

export class Sheath {
  state: DrawState = 'sheathed'
  /** Current time in the playing transition clip, in clip seconds. */
  time = 0
  /** 0–1 weights of the upper-body layers, as shares of the final pose. */
  readonly layers = { draw: 0, sheathe: 0, stance: 0 }
  /** 0–1: how far the legs have settled into the fighting stance at rest. */
  guard = 0
  readonly strokes: Readonly<Record<'draw' | 'sheathe', Stroke>>
  constructor(strokes = seaxStrokes) {
    this.strokes = strokes
  }

  /** Starts drawing or sheathing. Ignored while a transition is playing. */
  toggle() {
    if (this.state === 'sheathed') this.begin('drawing')
    else if (this.state === 'drawn') this.begin('sheathing')
    else return false
    return true
  }

  private begin(state: 'drawing' | 'sheathing') {
    this.state = state
    this.time = this.stroke!.from
  }

  /** Back to sheathed at once (unequipped, new game, loaded save). */
  reset() {
    this.state = 'sheathed'
    this.time = 0
    this.layers.draw = this.layers.sheathe = this.layers.stance = 0
    this.guard = 0
  }

  /** Keep the current blend when changing stance with an already held prop. */
  ready(raised: boolean) {
    this.state = raised ? 'drawn' : 'sheathed'
    this.time = 0
  }

  /** Drawn at once, already in guard (a loaded save). */
  setDrawn() {
    this.state = 'drawn'
    this.time = this.strokes.draw.to
    this.layers.draw = this.layers.sheathe = 0
    this.layers.stance = 1
    this.guard = 1
  }

  /** True while the weapon is in the hand rather than the sheath. */
  get inHand() {
    if (this.state === 'drawn') return true
    if (this.state === 'drawing') return this.time >= this.strokes.draw.grip
    if (this.state === 'sheathing') return this.time < this.strokes.sheathe.grip
    return false
  }

  /** The playing transition's timing, if any. */
  get stroke() {
    return this.state === 'drawing'
      ? this.strokes.draw
      : this.state === 'sheathing'
        ? this.strokes.sheathe
        : undefined
  }

  /** 0–1: how strongly the hand is pulled onto the grip in its sheath. */
  get reach() {
    const s = this.stroke
    if (!s) return 0
    const [start, end] = s.reach
    return this.time <= s.grip
      ? smooth(start, s.grip, this.time)
      : 1 - smooth(s.grip, end, this.time)
  }

  update(dt: number) {
    const step = Math.max(0, dt)
    const s = this.stroke
    if (s) {
      this.time += step * s.rate
      if (this.time >= s.to) {
        this.time = s.to
        this.state = this.state === 'drawing' ? 'drawn' : 'sheathed'
      }
    }
    const drawing = this.state === 'drawing',
      sheathing = this.state === 'sheathing'
    const k = step / fades.layer
    this.layers.draw = toward(this.layers.draw, drawing ? 1 : 0, k)
    this.layers.sheathe = toward(this.layers.sheathe, sheathing ? 1 : 0, k)
    this.layers.stance = toward(
      this.layers.stance,
      this.state === 'drawn' ? 1 : 0,
      k,
    )
    // The legs settle once the blade is out and rise as it goes back.
    const settled =
      this.state === 'drawn' ||
      (drawing && this.time >= this.strokes.draw.grip)
    this.guard = toward(this.guard, settled ? 1 : 0, step / fades.guard)
  }
}
