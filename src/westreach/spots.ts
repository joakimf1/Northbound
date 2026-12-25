// Where things are done in Westreach, and where one takes ship for it. Only
// numbers, shared by the picture, the people, the prompts and the map.
import { shipsBoat } from '../seafaring/berths.ts'
import { springs } from './land.ts'

/** Before the forge: the anvil; along the loom house: the loom. */
export const anvil = { x: -12.6, z: 6.6 }
export const loom = { x: -9, z: 25.35 }
/** The vein of clear spar, and the logs on the strand. */
export const vein = { x: springs[0]!.x - 7.4, z: springs[0]!.z + 2.2 }
export const logs = [{ x: -84, z: 47.6, yaw: 0.35, long: 5.2 }, { x: -88.6, z: 49.2, yaw: -0.2, long: 3.8 }, { x: 58, z: 48, yaw: 1.1, long: 4.4 }] as const
/** Where Hjalti waits for passengers, by the ship's boat on the beach west of
 * the pier at Ravnhavn, and where the boat puts the traveller ashore. */
export const beach = { x: shipsBoat.x + 1.9, z: shipsBoat.z + 1.5 }
export const ashore = { x: beach.x + 1.5, z: beach.z + 0.7 }
/** At Fossavik he keeps to the jetty, by the ship. */
export const gangway = { x: -13.1, z: 63.4 }
