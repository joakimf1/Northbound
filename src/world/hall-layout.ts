// Ravnhavn's longhouse: the chieftain's hall on the meadow east of the creek,
// reached by a footbridge from the market. Pure data shared by the terrain,
// vegetation clearance, Rapier colliders, the camera and the model, which is
// built in Blender by tools/longhouse_model.py with the same numbers.
// Metres; the hall's long axis runs along x. Its floor is at `floor`.

export const hall = {
  id: 'ravnhavn:building/longhouse',
  x: 24,
  z: 15,
  /** Outer length along x and width along z, without the roof overhang. */
  w: 20,
  d: 8,
  /** Eaves and ridge height above the floor. */
  h: 5.4,
  eaves: 2.4,
  floor: 2.45,
  wall: 0.25,
} as const

/** Doorways: the main one in the west gable, a side door toward the harbour. */
export const hallDoors = {
  west: { x: hall.x - hall.w / 2, z: hall.z, width: 1.6, height: 2.1 },
  south: { x: hall.x + 3, z: hall.z - hall.d / 2, width: 1.4, height: 2 },
} as const

export interface Box {
  x: number
  z: number
  w: number
  d: number
  /** Height above the floor. */
  h: number
}

/** Wall pieces with gaps for the doorways (outer faces on the footprint). */
export function hallWalls(): Box[] {
  const { x, z, w, d, eaves, wall } = hall
  const west = x - w / 2 + wall / 2,
    east = x + w / 2 - wall / 2,
    north = z + d / 2 - wall / 2,
    south = z - d / 2 + wall / 2
  const sd = hallDoors.south,
    wd = hallDoors.west
  const southLeft = x - w / 2,
    southRight = x + w / 2,
    doorLeft = sd.x - sd.width / 2,
    doorRight = sd.x + sd.width / 2
  const gableLow = z - d / 2,
    gableHigh = z + d / 2,
    westLow = wd.z - wd.width / 2,
    westHigh = wd.z + wd.width / 2
  return [
    { x, z: north, w, d: wall, h: eaves },
    {
      x: (southLeft + doorLeft) / 2,
      z: south,
      w: doorLeft - southLeft,
      d: wall,
      h: eaves,
    },
    {
      x: (doorRight + southRight) / 2,
      z: south,
      w: southRight - doorRight,
      d: wall,
      h: eaves,
    },
    { x: east, z, w: wall, d, h: eaves },
    {
      x: west,
      z: (gableLow + westLow) / 2,
      w: wall,
      d: westLow - gableLow,
      h: eaves,
    },
    {
      x: west,
      z: (westHigh + gableHigh) / 2,
      w: wall,
      d: gableHigh - westHigh,
      h: eaves,
    },
  ]
}

/** Raised sleeping and sitting platforms along both long walls; the south
 * one stops either side of the side door. */
export const benchGap = 1.1
export const hallBenches: Box[] = (() => {
  const x0 = hall.x - 7.6,
    x1 = hall.x + 8.8,
    d = 1.2,
    h = 0.45,
    offset = hall.d / 2 - hall.wall - d / 2
  const run = (a: number, b: number, z: number): Box => ({
    x: (a + b) / 2,
    z,
    w: b - a,
    d,
    h,
  })
  const door = hallDoors.south.x
  return [
    run(x0, x1, hall.z + offset),
    run(x0, door - benchGap, hall.z - offset),
    run(door + benchGap, x1, hall.z - offset),
  ]
})()

/** The long hearth in the middle of the floor. */
export const hallHearth: Box = {
  x: hall.x,
  z: hall.z,
  w: 4.2,
  d: 1.2,
  h: 0.3,
}

/** Roof posts in two rows at the bench edges. */
export const hallPosts = [-7.5, -2.5, 2.5, 7.5].flatMap((dx) =>
  [-1, 1].map((side) => ({
    x: hall.x + dx,
    z: hall.z + side * (hall.d / 2 - hall.wall - 1.25),
    radius: 0.16,
  })),
)

/** The footbridge over the creek from the market. Deck top at `y`. */
export const hallBridge = { x: 8, z: 14.6, w: 5.2, d: 1.8, y: 1.74 } as const

/** The lane from the market over the bridge to the west door. */
export const hallLane: readonly (readonly [number, number])[] = [
  [4.6, 13.4],
  [5.4, 14.6],
  [10.6, 14.6],
  [hallDoors.west.x - 0.4, hallDoors.west.z],
]

export function hallLaneDistance(x: number, z: number) {
  if (x < 3 || x > hall.x || z < 11 || z > 18) return Infinity
  let best = Infinity
  for (let i = 1; i < hallLane.length; i++) {
    const [ax, az] = hallLane[i - 1]!,
      [bx, bz] = hallLane[i]!
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    )
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return best
}

/** 0 outside the hall, rising to 1 a little inside its walls. */
export function insideHall(x: number, z: number) {
  const edge = Math.max(
    Math.abs(x - hall.x) - hall.w / 2,
    Math.abs(z - hall.z) - hall.d / 2,
  )
  const t = Math.min(1, Math.max(0, (-edge + 1.28) / 1.5))
  return t * t * (3 - 2 * t)
}

/**
 * Seats at the front edge of the benches, where a resident's root stands on
 * the floor and the sitting clip puts the hips on the bench (as on the
 * gathering bench). Sitters face across the hearth.
 */
export const hallSeats = (() => {
  // The sitting clip holds the hips 0.23 m behind the root: a root 5 cm in
  // front of the bench's edge puts the hips about 0.18 m onto the bench.
  const front = hall.d / 2 - hall.wall - 1.2 - 0.05
  const seat = (id: string, dx: number, side: 1 | -1) => ({
    id: 'ravnhavn:hall/' + id,
    x: hall.x + dx,
    z: hall.z + side * front,
    facing: { x: hall.x + dx, z: hall.z },
  })
  // Between the roof posts (at ±2.5 and ±7.5 m from the middle).
  return {
    high: seat('high-seat', 0, 1),
    north: seat('bench-north', -5, 1),
    south: seat('bench-south', -1, -1),
  }
})()

/** The aisle north of the hearth that walkers follow to the seats. */
export const hallAisle = hall.z + 1.4

/**
 * Height under a walker's feet: the footbridge deck over the creek and the
 * hall's floor, otherwise the terrain.
 */
export function walkingHeight(x: number, z: number, ground: number) {
  const b = hallBridge
  if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)
    return Math.max(ground, b.y)
  if (Math.abs(x - hall.x) < hall.w / 2 && Math.abs(z - hall.z) < hall.d / 2)
    return hall.floor
  return ground
}

/** On the footbridge or inside the hall (not on open ground). */
export function onHallFloor(x: number, z: number) {
  const b = hallBridge
  return (
    (Math.abs(x - b.x) < b.w / 2 + 0.3 && Math.abs(z - b.z) < b.d / 2) ||
    (Math.abs(x - hall.x) < hall.w / 2 && Math.abs(z - hall.z) < hall.d / 2)
  )
}
