// How a shield sits in a left hand: the bar across the closed fist, the
// knuckles in the hollow of the boss and the board on the side of the back of
// the hand. The bar turns in the fist, so the shield can tip toward the
// fingers. Every shield in the game is made round the same bar and boss as
// the round shield (public/assets/items/round-shield.glb); only the size of
// the board differs, which its model tells (`board`, tools/war-gear).
import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three'

/** How a shield sits on the left hand, in the hand bone's own frame. */
export interface Board {
  /** The way it faces, over the back of the hand. */
  faces: Vector3
  /** Its middle, in metres. */
  at: Vector3
  thumb: Vector3
  /** Held by a bar in the fist, so that it can tip toward the fingers. */
  tips?: boolean
}
/** From the middle of a shield to its rim, in metres. */
export const boardRadius = (shield?: Object3D) => (shield?.userData.board as number | undefined) ?? 0.42

/** The game's own shields. */
export const itemBoard: Board = {
  faces: new Vector3(0, 0, 1), at: new Vector3(0, 0.102, -0.035), thumb: new Vector3(1, 0, 0), tips: true,
}

/** The middle of the bar in the model, which faces −x with its bar along z. */
const bar = new Vector3(-0.0115, 0.12, 0)
const m = new Matrix4(), q = new Quaternion(), x = new Vector3(), z = new Vector3(1, 0, 0), y = new Vector3(), at = new Vector3()

/**
 * With the fist in the hole behind the boss, the forearm has to come out of
 * the hole again before the board begins: it can never lie along the board.
 */
const least = 0.7
const up = new Vector3(0, 1, 0), side = new Vector3(), deep = new Vector3(), own = new Quaternion()
/**
 * The hand in line with a forearm along `fore`, turned so that the shield
 * faces `faces` as nearly as it can: into `hand`, and into `local` the way it
 * then faces in the hand's frame. Returns how far off it is.
 */
export function layShield(board: Board, fore: Vector3, faces: Vector3, hand: Quaternion, local: Vector3) {
  const tip = board.tips ? MathUtils.clamp(Math.asin(MathUtils.clamp(fore.dot(faces), -1, 1)), least, 1.2) : 0
  local.copy(board.faces)
  if (board.tips) local.multiplyScalar(Math.cos(tip)).addScaledVector(up, Math.sin(tip))
  m.makeBasis(side.copy(board.faces).setY(0).normalize(), up, deep.crossVectors(side, up))
  hand.setFromRotationMatrix(m).invert()
  side.copy(faces).addScaledVector(fore, -faces.dot(fore)).normalize()
  m.makeBasis(side, fore, deep.crossVectors(side, fore))
  hand.premultiply(own.setFromRotationMatrix(m))
  return deep.copy(local).applyQuaternion(hand).angleTo(faces)
}

/** Turns it so that it faces `faces` in the hand's frame, square to the bar. */
export function seatShield(shield: Object3D, faces: Vector3, share = 1) {
  x.copy(faces).setX(0).normalize().negate()
  m.makeBasis(x, y.crossVectors(z, x), z)
  shield.quaternion.slerp(q.setFromRotationMatrix(m), share)
  const size = shield.parent!.getWorldScale(at).x
  shield.position.copy(bar).applyQuaternion(shield.quaternion).negate().add(itemBoard.at).divideScalar(size)
  shield.updateMatrixWorld(true)
}
