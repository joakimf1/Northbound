// How the skin of a hand lies round a haft: measured from the posed points of
// the fingers themselves, whatever closed them.
import { Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three'
import { slantOf, type Shaft, type Side } from '../../src/character/fingers.ts'
import { fistOf } from '../../src/character/grasp.ts'

/** Where the middle of a haft that runs along `along` in the world lies in a hand, in the world. */
export function heldAt(bone: Object3D, radius: number, along: Vector3) {
  const turn = bone.getWorldQuaternion(new Quaternion())
  const slant = slantOf(bone.name.includes('Right') ? 1 : -1, along.clone().applyQuaternion(turn.clone().invert()))
  return fistOf(bone, radius, new Vector3(), slant).applyQuaternion(turn).add(bone.getWorldPosition(new Vector3()))
}

export const digits = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const

/** The skin of one hand, a list of points for each finger and for the rest of it. */
export function handSkin(root: Object3D, side: Side) {
  const skin = root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh, { bones } = skin.skeleton
  const { position, skinIndex, skinWeight } = skin.geometry.attributes
  const whose = bones.map(({ name }) => {
    if (!name.includes(side + 'Hand')) return ''
    return digits.find((d) => name.includes('Hand' + d)) ?? 'Palm'
  })
  const parts = new Map<string, number[]>([...digits, 'Palm'].map((d) => [d, []]))
  for (let i = 0; i < position!.count; i++) {
    let most = 0, part = ''
    for (let k = 0; k < 4; k++) {
      const w = skinWeight!.getComponent(i, k)
      if (w > most) most = w, (part = whose[skinIndex!.getComponent(i, k)]!)
    }
    if (part && most > 0.5) parts.get(part)!.push(i)
  }
  const bone = bones.find((b) => b.name === `mixamorig${side}Hand`)!, p = new Vector3()
  return {
    parts,
    /** Every point of a part, in metres in the frame of the hand. */
    points(part: string, see: (p: Vector3) => void) {
      const size = bone.getWorldScale(new Vector3()).x
      for (const i of parts.get(part)!) see(bone.worldToLocal(skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld)).multiplyScalar(size))
    },
    settle() {
      root.updateMatrixWorld(true)
      skin.skeleton.update()
    },
  }
}

/** How near each part comes to the wood and on how many of its eight sides there is flesh. */
export function gripOf(skin: ReturnType<typeof handSkin>, { at, along, radius }: Shaft) {
  skin.settle()
  const x = new Vector3(0, 0, 1).addScaledVector(along, -along.z).normalize(), y = new Vector3().crossVectors(along, x)
  const sides = new Set<number>(), near: Record<string, number> = {}, off = new Vector3()
  let inside = 0, about = 0
  for (const part of skin.parts.keys()) {
    near[part] = Infinity
    skin.points(part, (p) => {
      off.copy(p).sub(at)
      const [a, b] = [off.dot(x), off.dot(y)], far = Math.hypot(a, b) - radius
      near[part] = Math.min(near[part]!, far)
      if (far > 0.03 || Math.abs(off.dot(along)) > 0.04) return
      about++
      if (far < -0.35 * radius) inside++
      sides.add(Math.floor((Math.atan2(b, a) / Math.PI + 1) * 4) % 8)
    })
  }
  return { near, sides: sides.size, inside: inside / Math.max(1, about) }
}
