import { farmRoute, marketStop } from './market-day.ts'
import { hall, hallDoors, hallSeats } from './hall-layout.ts'
// Who lives in Ravnhavn, where they go and what stands at their posts. Pure
// data: no rendering, so the layout can be tested against the terrain.
// Positions are metres in world space; heights come from the land unless `y`
// is given (the pier deck). Stable ids follow the entity convention in
// AGENTS.md. Personal names are proposals, not approved lore.

export interface RoutineStep {
  /** Clip name inside the NPC's GLB (see docs/ASSET_INTAKE.md). */
  clip: string
  /**
   * Roughly how long the step plays. The game varies it a little on each
   * pass and rounds it to whole loops of the clip, so a step never cuts its
   * clip halfway.
   */
  seconds: number
}

/** A place a resident stands or sits, what they face and what they do. */
export interface Stop {
  x: number
  z: number
  /** Overrides the terrain height, e.g. for the pier deck. Posts only. */
  y?: number
  facing: { x: number; z: number }
  routine: readonly RoutineStep[]
  /**
   * Seated on this furniture id or hall seat (hall-layout.ts `hallSeats`);
   * the routine must use sitting clips.
   */
  seat?: string
  /** A point walked through on the way somewhere, not a post. */
  pass?: boolean
}

export interface Resident {
  id: string
  /** Proposed personal name and role, shown when talking. */
  name: string
  role: string
  /** File name under public/assets/characters/. */
  file: string
  /** Rig id the file must declare (docs/ASSET_INTAKE.md). */
  rig: 'meshy-humanoid-v1' | 'meshy-humanoid-hands-v1'
  /** Standing height in metres; sizes the collider. */
  stature: number
  /**
   * Metres covered by one loop of this resident's Walking clip at its natural
   * pace (tools/analyze-gait.mjs). Residents stroll at that pace.
   */
  walkCycle: number
  /**
   * One stop is a post the resident never leaves. With more, they play the
   * routine once at each stop and then walk straight to the next, looping.
   */
  stops: readonly Stop[]
  /**
   * Goes to the longhouse in the evening: the stop index of their seat there.
   * By day they keep to stop 0. Hours in `eveningHours`.
   */
  evening?: number
}

/** When the hall fills: from 18:00 until midnight. */
export const eveningHours = { from: 18, to: 24 } as const

/** Temporary furniture and work props (labelled as such where drawn). */
export interface Furniture {
  id: string
  kind: 'bench' | 'bucket'
  x: number
  z: number
  /** Overrides the terrain height, e.g. on the pier deck. */
  y?: number
  /** Yaw of the prop; a bench's sitters face along its -Z side. */
  yaw: number
}

const toward = (x: number, z: number) => ({ x, z })
const meshy = 'meshy-humanoid-v1' as const

/**
 * A day post plus the walk to a seat in the longhouse and back: over the
 * footbridge, in at the west door and along the aisle on the seat's side of
 * the hearth. Returns the stops and the seat's index for `evening`.
 */
function hallRoute(
  day: Stop,
  seat: (typeof hallSeats)[keyof typeof hallSeats],
  via: readonly (readonly [number, number])[] = [],
) {
  const pass = (x: number, z: number): Stop => ({
    x,
    z,
    pass: true,
    facing: toward(x + 1, z),
    routine: [{ clip: 'Idle', seconds: 1 }],
  })
  const aisle = seat.z > hall.z ? hall.z + 1.4 : hall.z - 1.4
  const door = hallDoors.west
  const out = [
    ...via.map(([x, z]) => pass(x, z)),
    pass(5, 14.6),
    pass(10.6, 14.6),
    pass(door.x - 0.6, door.z),
    pass(door.x + 1.6, door.z),
    pass(door.x + 3.2, aisle),
    pass(seat.x, aisle),
  ]
  const sit: Stop = {
    x: seat.x,
    z: seat.z,
    y: hall.floor,
    facing: seat.facing,
    seat: seat.id,
    routine: [{ clip: 'Sitting_Talk', seconds: 24 }],
  }
  return {
    stops: [day, ...out, sit, ...out.toReversed()],
    evening: out.length + 1,
  }
}

export const residents: readonly Resident[] = [
  {
    id: 'ravnhavn:npc/chieftain',
    name: 'Hallvard',
    role: 'Chieftain',
    file: 'npc-chieftain.glb',
    rig: meshy,
    stature: 1.9,
    walkCycle: 1.18,
    // In the evening he takes the high seat in the longhouse.
    ...hallRoute(
      {
        x: -1.6,
        z: 20.2,
        facing: toward(-4.2, 19),
        routine: [
          { clip: 'Talk', seconds: 9 },
          { clip: 'Idle', seconds: 5 },
        ],
      },
      hallSeats.high,
      [[0.8, 17.6]],
    ),
  },
  {
    // Sits on the bench by the gathering place, talking with the chieftain.
    id: 'ravnhavn:npc/wise-woman',
    name: 'Ragnhild',
    role: 'Wise woman',
    file: 'npc-wise-woman.glb',
    rig: meshy,
    stature: 1.6,
    walkCycle: 0.96,
    ...hallRoute(
      {
        x: -4.2,
        z: 19,
        facing: toward(-1.6, 20.2),
        seat: 'ravnhavn:prop/bench-gathering',
        routine: [{ clip: 'Sitting_Talk', seconds: 20 }],
      },
      hallSeats.north,
      [
        [-3.2, 17.4],
        [0.6, 16.4],
      ],
    ),
  },
  {
    // Walks the path between the shore and the meadow above the village.
    id: 'ravnhavn:npc/guard',
    name: 'Ulf',
    role: 'Guard',
    file: 'npc-guard.glb',
    rig: meshy,
    stature: 1.83,
    walkCycle: 1.17,
    stops: [
      {
        x: 0.9,
        z: 9.5,
        facing: toward(0.9, 0),
        routine: [
          { clip: 'Idle', seconds: 9 },
          { clip: 'Shield_Push', seconds: 2 },
          { clip: 'Idle', seconds: 4 },
        ],
      },
      {
        x: 1.6,
        z: 23.5,
        facing: toward(0.3, 40),
        routine: [{ clip: 'Idle', seconds: 12 }],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/smith',
    name: 'Torstein',
    role: 'Smith',
    file: 'npc-smith.glb',
    rig: meshy,
    stature: 1.8,
    walkCycle: 1.25,
    stops: [
      {
        // At the anvil in front of the forge (waterfront.ts, x -12.28).
        x: -11.45,
        z: 19.5,
        facing: toward(-14, 19.5),
        routine: [
          { clip: 'Hammer', seconds: 10 },
          { clip: 'Wipe_Brow', seconds: 4 },
          { clip: 'Idle_Alt', seconds: 5 },
        ],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/shipwright',
    name: 'Eirik',
    role: 'Shipwright',
    file: 'npc-shipwright.glb',
    rig: meshy,
    stature: 1.75,
    walkCycle: 1.16,
    stops: [
      {
        // Beside the keel on its trestles in the boatyard (sites.ts).
        x: 3.45,
        z: 5.5,
        facing: toward(6, 5.5),
        routine: [
          { clip: 'Hammer', seconds: 12 },
          { clip: 'Wipe_Brow', seconds: 4 },
        ],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/fisherman',
    name: 'Ottar',
    role: 'Fisherman',
    file: 'npc-fisherman.glb',
    rig: meshy,
    stature: 1.75,
    walkCycle: 1.17,
    stops: [
      {
        // At the east edge between two bollards, looking over the side, so
        // the walkway past him stays two metres wide.
        x: 0.95,
        z: -3.7,
        y: 0.9,
        facing: toward(8, -3.7),
        routine: [
          { clip: 'Idle', seconds: 12 },
          { clip: 'Wipe_Brow', seconds: 4 },
        ],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/merchant',
    name: 'Asmund',
    role: 'Merchant',
    file: 'npc-merchant.glb',
    rig: meshy,
    stature: 1.83,
    walkCycle: 1.16,
    // Closes the stall at dusk and sits by the hearth.
    ...hallRoute(
      {
        x: 3.6,
        z: 14,
        facing: toward(2.4, 16.4),
        routine: [
          { clip: 'Talk', seconds: 8 },
          { clip: 'Idle', seconds: 5 },
        ],
      },
      hallSeats.south,
    ),
  },
  {
    id: 'ravnhavn:npc/farmer-woman',
    name: 'Sigrid',
    role: 'Farmer',
    file: 'npc-farmer-woman.glb',
    rig: meshy,
    stature: 1.63,
    walkCycle: 0.99,
    stops: farmRoute.map((at, i) => ({
      ...at,
      facing:
        i === 1
          ? toward(-6.55, 47)
          : i === marketStop
            ? toward(3.6, 14)
            : toward(at.x, at.z - 1),
      routine:
        i === 1
          ? [
              { clip: 'Kneel', seconds: 12 },
              { clip: 'Wipe_Brow', seconds: 3 },
            ]
          : [{ clip: 'Idle', seconds: 12 }],
    })),
  },
  {
    // Goes to the edge of the western wood to look for tracks, then back.
    id: 'ravnhavn:npc/hunter',
    name: 'Ketil',
    role: 'Hunter',
    file: 'npc-hunter.glb',
    rig: meshy,
    stature: 1.87,
    walkCycle: 1.17,
    stops: [
      {
        x: -9,
        z: 22,
        facing: toward(0, 26),
        routine: [{ clip: 'Idle', seconds: 10 }],
      },
      {
        x: -15.5,
        z: 25,
        facing: toward(-22, 26),
        routine: [
          { clip: 'Idle', seconds: 3 },
          { clip: 'Kneel', seconds: 5 },
          { clip: 'Idle', seconds: 3 },
        ],
      },
    ],
  },
  {
    // Does the rounds: the pier head, a word with the guard by the cabin,
    // then the gathering place to listen in.
    id: 'ravnhavn:npc/labourer',
    name: 'Gunnar',
    role: 'Labourer',
    file: 'npc-peasant.glb',
    rig: 'meshy-humanoid-hands-v1',
    stature: 1.73,
    walkCycle: 1.44,
    stops: [
      {
        x: -0.5,
        z: 4.4,
        facing: toward(-0.5, -10),
        routine: [{ clip: 'Idle_02', seconds: 8 }],
      },
      {
        x: -2,
        z: 11.2,
        facing: toward(0.9, 9.5),
        routine: [{ clip: 'Idle_02', seconds: 6 }],
      },
      {
        x: -3,
        z: 21.6,
        facing: toward(-1.6, 20.2),
        routine: [{ clip: 'Idle_02', seconds: 12 }],
      },
    ],
  },
]

export const furniture: readonly Furniture[] = [
  // Behind the wise woman: her sitting clip holds the hips 0.23 m behind her
  // root at 0.49 m, so the seat (0.42 m) sits under them; she takes the
  // southern half.
  {
    id: 'ravnhavn:prop/bench-gathering',
    kind: 'bench',
    x: -4.57,
    z: 19.22,
    yaw: -1.98,
  },
  {
    id: 'ravnhavn:prop/bucket',
    kind: 'bucket',
    x: 0.72,
    z: -4.35,
    y: 0.9,
    yaw: 0.4,
  },
]

/**
 * Footprint of each furniture kind in metres: width along the prop's local X,
 * height, depth along its local Z. Temporary blockouts until Meshy props exist.
 */
export const furnitureSize: Record<
  Furniture['kind'],
  { w: number; h: number; d: number }
> = {
  bench: { w: 1.8, h: 0.42, d: 0.36 },
  bucket: { w: 0.34, h: 0.36, d: 0.34 },
}

/** Yaw (about Y) that makes a body whose forward is -Z look at a point. */
export function yawToward(
  from: { x: number; z: number },
  to: { x: number; z: number },
) {
  return Math.atan2(from.x - to.x, from.z - to.z)
}

/** Total length of a routine in seconds. */
export const routineLength = (routine: readonly RoutineStep[]) =>
  routine.reduce((sum, step) => sum + step.seconds, 0)

/**
 * The routine step playing `time` seconds in, wrapping around the loop, with
 * the routine time at which that step began (in the same wrapped loop).
 */
export function stepAt(routine: readonly RoutineStep[], time: number) {
  const total = routineLength(routine)
  const t0 = ((time % total) + total) % total
  let t = t0
  let start = time - t0
  for (let index = 0; index < routine.length; index++) {
    const step = routine[index]!
    if (t < step.seconds) return { ...step, index, start }
    t -= step.seconds
    start += step.seconds
  }
  const index = routine.length - 1
  const last = routine[index]!
  return { ...last, index, start: start - last.seconds }
}

/**
 * Rounds each step to a whole number of loops of its clip (at least one), so
 * a step ends exactly where its clip does. Clips without a known length keep
 * their seconds. `scale` stretches the wanted seconds first (variation).
 */
export function fitRoutine(
  routine: readonly RoutineStep[],
  durations: ReadonlyMap<string, number>,
  scale: (index: number) => number = () => 1,
): RoutineStep[] {
  return routine.map((step, i) => {
    const seconds = step.seconds * scale(i)
    const length = durations.get(step.clip)
    if (!length || length <= 0) return { clip: step.clip, seconds }
    const loops = Math.max(1, Math.round(seconds / length))
    return { clip: step.clip, seconds: loops * length }
  })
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
