// Shared dimensions for rendering and collision. The pier has detailed art.
export const deck = 0.9
export const posts = [-1.21, 1.21].flatMap((x) =>
  [2, -1.75, -5.6].map((z) => ({ x, z })),
)
/** On the pier's planking (walkers keep to the deck there). */
export const onPierDeck = (x: number, z: number) =>
  Math.abs(x) < 1.3 && z > -6.2 && z < 4.1
export const spawn = { x: 0, z: 3 }
export const lab = { x: 0, z: 21 }
function block(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  pitch = 0,
) {
  return { x, y, z, w, h, d, color, pitch }
}
// Ramps start at Z=16 and ascend towards the fjord. Rotate about X.
function ramp(x: number, degrees: number) {
  const pitch = (degrees * Math.PI) / 180
  const length = 4,
    rise = length * Math.sin(pitch),
    run = length * Math.cos(pitch)
  return [
    block(
      x,
      deck + rise / 2 - 0.1 * Math.cos(pitch),
      16 - run / 2 - 0.1 * Math.sin(pitch),
      2.8,
      0.2,
      length,
      degrees > 40 ? 0x854127 : 0x837665,
      pitch,
    ),
    block(x, deck + rise / 2, 15 - run, 2.8, rise, 2, 0x59473b),
  ]
}
export const course = [
  block(0, 0.4, 14.075, 22, 1, 19.85, 0x675344),
  ...ramp(-5, 22),
  ...ramp(5, 50),
  ...Array.from({ length: 8 }, (_, i) =>
    block(
      0,
      deck + 0.085 * (i + 1),
      15.8 - 0.4 * i,
      2.8,
      0.17 * (i + 1),
      0.4,
      i % 2 ? 0x896545 : 0x755238,
    ),
  ),
  block(0, deck + 0.68, 11.8, 2.8, 1.36, 2, 0x59473b),
  block(3, deck + 1.5, 7, 1, 3, 3, 0x463831),
  block(-3, deck + 0.48, 7, 1, 0.96, 1, 0x8b5f40),
]
