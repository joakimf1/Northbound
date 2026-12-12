// Who lives in Ravnhavn and where they stand. Pure data: no rendering, so the
// layout can be tested against the terrain. Positions are metres in world
// space; heights come from the land unless `y` is given (the pier deck).
// Stable ids follow the entity convention in AGENTS.md.

export interface RoutineStep {
  /** Clip name inside the NPC's GLB (see docs/ASSET_INTAKE.md). */
  clip: string
  /** How long the step plays, looping the clip, before the next one starts. */
  seconds: number
}

export interface Resident {
  id: string
  name: string
  /** File name under public/assets/characters/. */
  file: string
  /** Standing height in metres (docs/ASSET_INTAKE.md); sizes the collider. */
  stature: number
  x: number
  z: number
  /** Overrides the terrain height, e.g. for the pier deck. */
  y?: number
  /** The point this resident looks at. */
  facing: { x: number; z: number }
  routine: readonly RoutineStep[]
}

const toward = (x: number, z: number) => ({ x, z })

export const residents: readonly Resident[] = [
  {
    id: 'ravnhavn:npc/chieftain',
    name: 'Chieftain',
    file: 'npc-chieftain.glb',
    stature: 1.9,
    x: -1.6,
    z: 20.2,
    facing: toward(-4.6, 17.4),
    routine: [
      { clip: 'Talk', seconds: 9 },
      { clip: 'Idle', seconds: 5 },
    ],
  },
  {
    id: 'ravnhavn:npc/wise-woman',
    name: 'Wise woman',
    file: 'npc-wise-woman.glb',
    stature: 1.6,
    x: -4.6,
    z: 17.4,
    facing: toward(-1.6, 20.2),
    routine: [
      { clip: 'Idle', seconds: 6 },
      { clip: 'Talk', seconds: 8 },
    ],
  },
  {
    id: 'ravnhavn:npc/guard',
    name: 'Guard',
    file: 'npc-guard.glb',
    stature: 1.83,
    x: 0.9,
    z: 9.5,
    facing: toward(0, 26),
    routine: [
      { clip: 'Idle', seconds: 14 },
      { clip: 'Shield_Push', seconds: 2 },
    ],
  },
  {
    id: 'ravnhavn:npc/smith',
    name: 'Smith',
    file: 'npc-smith.glb',
    stature: 1.8,
    x: -11,
    z: 19.5,
    facing: toward(-14, 19.5),
    routine: [
      { clip: 'Hammer', seconds: 10 },
      { clip: 'Wipe_Brow', seconds: 4 },
      { clip: 'Idle_Alt', seconds: 5 },
    ],
  },
  {
    id: 'ravnhavn:npc/shipwright',
    name: 'Shipwright',
    file: 'npc-shipwright.glb',
    stature: 1.75,
    x: 3.2,
    z: 5.5,
    facing: toward(6, 5.5),
    routine: [
      { clip: 'Hammer', seconds: 12 },
      { clip: 'Wipe_Brow', seconds: 4 },
    ],
  },
  {
    id: 'ravnhavn:npc/fisherman',
    name: 'Fisherman',
    file: 'npc-fisherman.glb',
    stature: 1.75,
    // At the east edge between two bollards, fishing over the side, so the
    // walkway past him stays two metres wide.
    x: 0.95,
    z: -3.7,
    y: 0.9,
    facing: toward(8, -3.7),
    routine: [
      { clip: 'Idle', seconds: 12 },
      { clip: 'Wipe_Brow', seconds: 4 },
    ],
  },
  {
    id: 'ravnhavn:npc/merchant',
    name: 'Merchant',
    file: 'npc-merchant.glb',
    stature: 1.83,
    x: 3.6,
    z: 14,
    facing: toward(2.4, 16.4),
    routine: [
      { clip: 'Talk', seconds: 8 },
      { clip: 'Idle', seconds: 5 },
    ],
  },
  {
    id: 'ravnhavn:npc/farmer-woman',
    name: 'Farmer',
    file: 'npc-farmer-woman.glb',
    stature: 1.63,
    x: 2.4,
    z: 16.4,
    facing: toward(3.6, 14),
    routine: [
      { clip: 'Idle', seconds: 5 },
      { clip: 'Talk', seconds: 8 },
    ],
  },
  {
    id: 'ravnhavn:npc/hunter',
    name: 'Hunter',
    file: 'npc-hunter.glb',
    stature: 1.87,
    x: -9,
    z: 22,
    facing: toward(0, 26),
    routine: [{ clip: 'Idle', seconds: 10 }],
  },
]

/** Yaw (about Y) that makes a body whose forward is -Z look at a point. */
export function yawToward(
  from: { x: number; z: number },
  to: { x: number; z: number },
) {
  return Math.atan2(from.x - to.x, from.z - to.z)
}

/** The routine step playing `time` seconds in, wrapping around the loop. */
export function stepAt(routine: readonly RoutineStep[], time: number) {
  const total = routine.reduce((sum, step) => sum + step.seconds, 0)
  let t = ((time % total) + total) % total
  for (const step of routine) {
    if (t < step.seconds) return step
    t -= step.seconds
  }
  return routine[routine.length - 1]!
}

/** A stable 0–1 value from an id, so residents do not move in lockstep. */
export function offsetFor(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}
