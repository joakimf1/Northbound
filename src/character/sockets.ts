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
}

export type Sockets = Partial<Record<SlotKind, Socket>>

// Mixamo naming, shared by both Meshy rigs. Values tuned by eye against the
// Meshy traveller; held items point their long axis along the bone's +Y.
const mixamo: Sockets = {
  mainHand: { bone: 'RightHand$', position: [0, 0.07, 0.01], rotation: [75, 0, 0] },
  offHand: { bone: 'LeftHand$', position: [0, 0.09, 0.02], rotation: [0, 0, 0] },
  head: { bone: 'Head$', position: [0, 0.06, 0.035], rotation: [0, 0, 0] },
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
