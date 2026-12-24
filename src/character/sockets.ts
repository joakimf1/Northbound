// Where worn items attach, per rig id. Pure data: the game never asks "is this
// the Meshy model", only "which bone is this rig's main hand". A new rig adds
// an entry here; items declare the rigs they are fitted to (`rigs`).
import type { SlotKind } from '../items/definitions.ts'

type Place = readonly [number, number, number]
export interface Socket<P = Place | 'fist'> {
  /** Regular expression source matched against bone names. */
  bone: string
  /** Offset from the bone in metres, in the bone's own frame, or in the closed hand by its handle. */
  position: P
  /** Euler XYZ in degrees. */
  rotation: Place
}

export type Sockets = Partial<Record<SlotKind, Socket>>

// Mixamo naming, shared by both Meshy rigs. Values tuned by eye against the
// Meshy traveller. What is held lies across the palm: a haft with its head on
// the thumb's side and its edge over the knuckles, a shield before them.
const mixamo: Sockets = {
  mainHand: { bone: 'RightHand$', position: 'fist', rotation: [90, 0, 90] },
  offHand: { bone: 'LeftHand$', position: 'fist', rotation: [0, 90, 0] },
  // Inverse head bind rotation. The joint sits 3 mm to one side of the nose.
  head: { bone: 'Head$', position: [-.003, 0, 0], rotation: [-6.78, 3.4, 3.82] },
  // Across the back, string outward, from the left hip to the right shoulder.
  ranged: { bone: 'Spine2$', position: [0, 0.02, -0.16], rotation: [0, 180, -38] },
  // The quiver on the back, its mouth by the right shoulder.
  quiver: { bone: 'Spine2$', position: [-0.1, -0.2, -0.13], rotation: [0, 0, 18] },
}

/**
 * Where a weapon family's sheath hangs while worn, per rig. The sheath is
 * built in the weapon's own frame (grip at the origin, blade along +Y), so
 * this places the sheathed weapon itself. Mixamo hips: +X is the
 * character's left, +Y up, +Z forward.
 */
export type Holsters = Partial<Record<string, Socket<Place>>>

// Seax: level across the small of the back on the belt, edge up, the grip
// out to the right hip where the draw clip reaches for it.
const mixamoHolsters: Holsters = {
  // The flat of the blade against the leg, so that the guard is upright.
  sword: { bone: 'Hips$', position: [-.247,.115,-.062], rotation: [54,0,176] },
  axe: { bone: 'Hips$', position: [-.273,.065,-.122], rotation: [21,0,174] },
  // Down along the back, which leans forward less than the bone does.
  twoHandedAxe: { bone: 'Spine2$', position: [-.266,.18,-.295], rotation: [-11,0,-151] },
  spear: { bone: 'Spine2$', position: [-.28,.18,-.305], rotation: [-4,0,-147] },
  seax: { bone: 'Hips$', position: [-0.205, 0.23, -0.125], rotation: [90, 0, -90] },
}

/**
 * Per weapon family, a grip that replaces the main-hand socket. A seax slants
 * across the palm, so that its point is ahead of a hand that is held low.
 */
const mixamoGrips: Partial<Record<string, Socket>> = {
  seax: { bone: 'RightHand$', position: 'fist', rotation: [90, -40, 90] },
}

export const grips: Readonly<Record<string, typeof mixamoGrips>> = {
  'meshy-humanoid-v1': mixamoGrips,
  'meshy-humanoid-hands-v1': mixamoGrips,
}

export const holsters: Readonly<Record<string, Holsters>> = {
  'meshy-humanoid-v1': mixamoHolsters,
  'meshy-humanoid-hands-v1': mixamoHolsters,
}

export const sockets: Readonly<Record<string, Sockets>> = {
  'meshy-humanoid-v1': mixamo,
  'meshy-humanoid-hands-v1': mixamo,
}

/** The bone name a socket resolves to, or undefined. */
export function findBone(socket: Socket, boneNames: readonly string[]) {
  const pattern = new RegExp(socket.bone)
  return boneNames.find((name) => pattern.test(name))
}

/** Slots this rig can show items in. */
export const visibleSlots = (rigId: string) =>
  Object.keys(sockets[rigId] ?? {}) as SlotKind[]
