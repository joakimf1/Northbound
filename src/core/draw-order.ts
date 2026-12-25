/**
 * What hides the rest is drawn first, so that little is shaded in vain: solid
 * things (0), then grass and trees (1), the ground they stand on, the land far
 * off (2) and the mountains (3). The fjord and the sky cost the most a pixel.
 * They come last and fill only what is left.
 */
export const late = { ground: 1.5, sea: 4, sky: 5 } as const

/** What three.js knows about each thing it is about to draw. */
export interface Drawn {
  id: number
  groupOrder: number
  renderOrder: number
  /** Metres ahead of the lens. */
  z: number
  material: { id: number }
}

/** The distance in steps that double: 4, 8, 16 metres and so on. */
const step = (z: number) => 31 - Math.clz32(Math.max(4, z))

/**
 * Nearest first. Within a step, things of one material stay together, since a
 * change of shader costs time as well.
 */
export function nearestFirst(a: Drawn, b: Drawn) {
  return (
    a.groupOrder - b.groupOrder ||
    a.renderOrder - b.renderOrder ||
    step(a.z) - step(b.z) ||
    a.material.id - b.material.id ||
    a.z - b.z ||
    a.id - b.id
  )
}
