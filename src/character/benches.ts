// Where people strike (src/character/hammer-work.ts). Plain numbers, so the
// roster of the outposts can name a bench without loading any model.
export type Point = readonly [x: number, y: number, z: number]
export interface Bench {
  /** The place that is worked on, metres from between the actor's feet: right +x, up +y, ahead −z. */
  at: Point
  /** Which way the chisel stands out of it, toward its struck end. A smith has none: tongs hold the bar. */
  chisel?: Point
}
export type Trade = 'smith' | 'shipwright'

/** Ravnhavn's forge and boatyard (src/world/waterfront.ts). Every anvil is as high as this one. */
export const benches: Readonly<Record<Trade, Bench>> = {
  smith: { at: [0.1, 0.84, -0.57] },
  shipwright: { at: [0.02, 0.9, -0.52], chisel: [0.1, 0.7, 0.7] },
}
