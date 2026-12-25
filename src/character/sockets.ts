// Where worn items attach, per rig id. Pure data: the game never asks "is this
// the Meshy model", only "which bone is this rig's main hand". A new rig adds
// an entry here; items declare the rigs they are fitted to (`rigs`).
import type { SlotKind } from '../items/definitions.ts'

export interface Socket {
  /** Regular expression source matched against bone names. */
  bone: string
  /** Offset from the bone in metres, in the bone's own frame. */
  position: readonly [number, number, number]
  /** Euler XYZ in degrees. */
  rotation: readonly [number, number, number]
  /**
   * The same bone of the other side, for what is worn in pairs. A model for
   * such a socket holds two nodes, `<name>_left` for `bone` and `<name>_right`
   * for this one, whose place is the mirror image of the one given here.
   */
  pair?: string
}

/**
 * Something on his back in a strap: over the right shoulder, across the chest
 * and in under the left arm. It stands in its own frame with +Y up and +Z
 * toward him, is moved in until it lies on what he wears, and leans with that.
 */
export interface Carried extends Socket {
  /** What lies against him: places along it, half its breadth there and how far that is from its middle. */
  touches: readonly (readonly [along: number, half: number, inner: number])[]
  /** What the strap is fast to, over his shoulder and by the other side of him. */
  rings: readonly [over: Socket['position'], under: Socket['position']]
  /** Where the strap goes over his shoulder and under his arm, metres from the bone. */
  shoulder: readonly [x: number, y: number]
  side: readonly [x: number, y: number]
}

export type Sockets = Partial<Record<Exclude<SlotKind, 'quiver'>, Socket>> & { quiver?: Carried }

// Mixamo naming, shared by both Meshy rigs. Values tuned by eye against the
// Meshy traveller; held items point their long axis along the bone's +Y.
const mixamo: Sockets = {
  mainHand: { bone: 'RightHand$', position: [0, 0.07, 0.01], rotation: [75, 0, 0] },
  offHand: { bone: 'LeftHand$', position: [0, 0.09, 0.02], rotation: [0, 0, 0] },
  // Inverse head bind rotation. The joint sits 3 mm to one side of the nose.
  head: { bone: 'Head$', position: [-.003, 0, 0], rotation: [-6.78, 3.4, 3.82] },
  // Across the back, string outward, from the left hip to the right shoulder.
  ranged: { bone: 'Spine2$', position: [0, 0.02, -0.16], rotation: [0, 180, -38] },
  // From over the belt on his left to behind the right shoulder, where the
  // hand reaches the arrows.
  quiver: {
    bone: 'Spine2$', position: [.112, -.238, -.165], rotation: [0, 0, 36],
    touches: [[.02, .028, .026], [.1, .03, .0255], [.18, .032, .027], [.254, .034, .0305], [.33, .036, .03], [.41, .038, .031], [.48, .04, .034]],
    rings: [[.0743, .392, .0182], [.0577, .04, .0152]],
    shoulder: [-.1, .15], side: [.168, -.16],
  },
  // Guards are made in the frames of the bones themselves (tools/war-gear/guards.mjs).
  hands: { bone: 'LeftForeArm$', pair: 'RightForeArm$', position: [0, 0, 0], rotation: [0, 0, 0] },
  feet: { bone: 'LeftLeg$', pair: 'RightLeg$', position: [0, 0, 0], rotation: [0, 0, 0] },
}

/** The bow in the left hand while it is out (long axis up, string toward the archer). */
export const bowGrip: Socket = {
  bone: 'LeftHand$',
  position: [0, 0.08, 0.02],
  rotation: [0, 90, 0],
}

/**
 * Where a weapon family's sheath hangs while worn, per rig. The sheath is
 * built in the weapon's own frame (grip at the origin, blade along +Y), so
 * this places the sheathed weapon itself. Mixamo hips: +X is the
 * character's left, +Y up, +Z forward.
 */
export interface Holster extends Socket {
  /** The way out from his body there, a unit vector: the sheath is moved along it until it lies against what he wears. */
  out?: Socket['position']
  /** What must clear his clothes: places along the sheath, with half its breadth and half its thickness there. */
  touches?: readonly (readonly [along: number, half: number, thick: number])[]
  /** The straps it hangs in: from where on the sheath, to which side of his belt (degrees from the right toward the back), and the edges of that. */
  straps?: readonly { along: number; angle: number; belt: readonly [low: number, high: number] }[]
  /** What a cloak falls over: a line through places along the sheath, and how far toward the edge of the blade they are. */
  under?: readonly (readonly [along: number, edge: number])[]
}
export type Holsters = Partial<Record<string, Holster>>

/** Every belt of his is between these, metres above the hips. */
const belt = [.205, .271] as const
const mixamoHolsters: Holsters = {
  // At the right hip, the hilt between his side and his arm and the scabbard
  // down behind him. The flat of the blade is against the leg.
  sword: {
    bone: 'Hips$', position: [-.186, .165, -.02], rotation: [40, 0, 171], out: [-1, 0, 0],
    touches: [[-.135, .022, .018], [-.05, .014, .016], [.03, .014, .016], [.083, .054, .019], [.12, .035, .018], [.2, .034, .018], [.3, .032, .017], [.4, .031, .016], [.5, .03, .016]],
    straps: [{ along: .118, angle: 2, belt }, { along: .206, angle: 44, belt }],
    under: [[-.14, 0], [.92, 0]],
  },
  axe: {
    bone: 'Hips$', position: [-.2, .09, -.09], rotation: [21, 0, 175], out: [-1, 0, 0],
    touches: [[-.16, .02, .02], [-.05, .02, .02], [.05, .02, .02], [.135, .034, .034], [.25, .02, .02], [.4, .02, .02]],
    straps: [{ along: .135, angle: 10, belt }, { along: .135, angle: 40, belt }],
    under: [[-.16, 0], [.53, 0], [.53, .15]],
  },
  // Down along the back, which leans forward less than the bone does.
  twoHandedAxe: { bone: 'Spine2$', position: [-.266,.18,-.295], rotation: [-11,0,-151] },
  spear: { bone: 'Spine2$', position: [-.28,.18,-.305], rotation: [-4,0,-147] },
  // Level across the small of the back on the belt, edge up, the grip out to
  // the right hip where the draw clip reaches for it.
  seax: {
    bone: 'Hips$', position: [-0.205, 0.23, -0.125], rotation: [90, 0, -90], out: [0, 0, -1],
    touches: [[.08, .012, .016], [.12, .012, .016], [.16, .012, .016], [.19, .012, .016]],
    under: [[-.07, 0], [.37, 0]],
  },
}

/**
 * Per weapon family, a grip that replaces the main-hand socket. The general
 * socket suits a hanging hand; a seax in the fighting stance points its
 * blade forward and slightly up, edge down (solved against Fight_Idle).
 */
// Matches the grip used by prop-pose, expressed as XYZ socket angles.
export const haftGrip: Socket = {bone:'RightHand$',position:[0,.102,-.035],rotation:[90,0,90]}
const mixamoGrips: Partial<Record<string, Socket>> = {
  seax: { bone: 'RightHand$', position: [0, 0.07, 0.01], rotation: [43.7, -21.1, -30.3] },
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
