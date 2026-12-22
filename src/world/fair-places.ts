// Where the visiting traders set up on market days (src/npc/fair-time.ts):
// along the trail above Asmund's stall. Pure data shared by the stalls, their
// colliders and the people behind them. In a pitch's own frame x runs along
// the counter and +z points at the customers.
export interface Pitch {
  id: 'gyda' | 'thorgils' | 'kolbein' | 'hroald'
  x: number
  z: number
  yaw: number
  /** Length of the counter. */
  w: number
}

export const pitches: readonly Pitch[] = [
  { id: 'gyda', x: 3.25, z: 20.4, yaw: -Math.PI / 2, w: 2.6 },
  { id: 'thorgils', x: -5, z: 21.9, yaw: Math.PI / 2, w: 2.5 },
  { id: 'kolbein', x: 3, z: 25, yaw: -Math.PI / 2, w: 2 },
  { id: 'hroald', x: -6, z: 32.4, yaw: Math.PI / 2 - 0.18, w: 2.5 },
]
export const counter = { z: 0.55, d: 0.74, h: 0.86 } as const
/** The middle of the market, for sounds and distances. */
export const fairGround = { x: -0.8, z: 24 } as const

export function fromPitch(p: Pitch, x: number, z: number) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  return { x: p.x + x * c + z * s, z: p.z - x * s + z * c }
}

/** Boxes in the pitch's frame that one cannot walk through: middle and full
 * sizes, from the ground up. */
export function solids(p: Pitch): readonly { x: number; z: number; w: number; d: number; h: number }[] {
  const table = { x: 0, z: counter.z, w: p.w, d: counter.d, h: counter.h + 0.1 }
  const poles = [-1, 1].flatMap((s) => [-1.02, 1.12].map((z) => ({ x: s * (p.w / 2 + 0.16), z, w: 0.12, d: 0.12, h: 2.2 })))
  switch (p.id) {
    case 'gyda': return [table, ...poles, { x: -0.95, z: -0.8, w: 0.6, d: 0.6, h: 0.7 }]
    case 'thorgils': return [table, ...poles, { x: 0.86, z: -0.86, w: 0.62, d: 0.62, h: 0.8 }]
    case 'kolbein': return [table, { x: 1.52, z: 0.35, w: 0.6, d: 1.5, h: 1.6 }]
    case 'hroald': return [table, ...poles, { x: -1.72, z: 0.18, w: 0.55, d: 0.55, h: 0.7 }]
  }
}
