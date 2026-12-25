// The view in a fight. From straight behind, the traveller's own back hides
// the one they fight, so the view comes round to one side of the line between
// the two, the side it is nearer to. It turns no more than it must and stands
// still as long as both are well seen. The keys follow the opponent and not
// the picture: W goes to him, A and D go round him.

/** Half the breadth of the traveller, cloak and arms and a little air, in metres. */
const breadth = 0.5
/** The same on the left with a shield on the arm. */
const shielded = 0.72
/** Radians an opponent may drift outwards before the view follows him. */
const slack = 0.2
/** Radians he may cross over to the other side before the view changes sides. */
const crosses = 0.2

/** An angle brought within half a turn either way. */
export const within = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const ease = (dt: number, rate: number) => 1 - Math.exp(-Math.max(0, dt) * rate)

/**
 * How far round (radians) the view must stand from the line between the two
 * to see an opponent `gap` metres off beside the traveller, from `boom`
 * metres behind: the nearer he is, the farther round.
 */
export function roundTo(gap: number, boom: number, wide = breadth) {
  const apart = Math.atan(wide / Math.max(0.5, boom))
  return apart + Math.asin(Math.min(0.75, (boom * Math.sin(apart)) / Math.max(0.1, gap)))
}

export class FightView {
  /** 0 to 1: how far the view has gone over to a fight. */
  weight = 0
  /** Where the opponent is seen beside the traveller: 1 to the right, -1 to the left. */
  side: 1 | -1 = 1
  /** From the way the view looks to the way "forward" goes, in radians. */
  course = 0
  /** How fast the opponent goes round the traveller, radians a second. */
  private drift = 0
  private last?: number

  reset() {
    this.weight = this.course = this.drift = 0
    this.last = undefined
  }

  /**
   * One frame: returns how far the view turns. `way` is the direction to an
   * opponent `gap` metres off, and the camera is `boom` metres behind. `free`
   * while the player turns the view, `left` if they like it over the left
   * shoulder, `shield` with one on the arm.
   */
  step(
    dt: number, yaw: number, boom: number, opponent?: { way: number; gap: number },
    { free = false, left = false, shield = false } = {},
  ) {
    if (this.weight < 0.02) this.side = left ? -1 : 1
    this.weight += (Number(!!opponent) - this.weight) * ease(dt, 4)
    const off = opponent ? within(opponent.way - yaw) : 0
    const round = opponent && this.last !== undefined && dt > 0 ? within(opponent.way - this.last) / dt : 0
    this.last = opponent?.way
    this.drift += (Math.min(4, Math.max(-4, round)) - this.drift) * ease(dt, 10)
    let turned = 0
    if (opponent && !free) {
      const want = this.wants(off, opponent.gap, boom, shield)
      turned = want * ease(dt, 3)
      // Goes along with one who is on his way out of the picture, or the view
      // would always be a little behind him.
      if (want * this.drift > 0) turned += this.drift * dt * Math.min(1, Math.abs(want) / 0.06)
    }
    // One far to the side of the picture, or behind it, is not where the
    // player means by "forward".
    const t = Math.min(1, Math.max(0, (Math.abs(off) - 0.75) / 0.5))
    this.course += (off * (1 - t * t * (3 - 2 * t)) - this.course) * ease(dt, 8) - turned
    return turned
  }

  /** How far the view would like to turn: not at all while both are well seen. */
  private wants(off: number, gap: number, boom: number, shield: boolean) {
    let out = -off * this.side
    if (out < -crosses) {
      this.side = this.side > 0 ? -1 : 1
      out = -out
    }
    const least = roundTo(gap, boom, shield && this.side < 0 ? shielded : breadth), most = least + slack
    return this.side * (out < least ? least - out : out > most ? most - out : 0)
  }
}
