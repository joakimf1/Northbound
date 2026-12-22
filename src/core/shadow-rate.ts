// The shadow map costs up to a quarter of a frame. A computer that already
// draws fewer than about 22 pictures a second redraws it every other time;
// the last one still fits, since it keeps the box it was drawn with.
export function shadowRate(slow = 1 / 22, jump = 2) {
  let fresh = false,
    x = Infinity,
    z = Infinity
  /** Whether to redraw the shadows now. `ready`: there is a map to reuse. */
  return (dt: number, at: { x: number; z: number }, ready: boolean) => {
    fresh = !(ready && fresh && dt > slow && Math.hypot(at.x - x, at.z - z) < jump)
    if (fresh) ({ x, z } = at)
    return fresh
  }
}
