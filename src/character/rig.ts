import { Bone, Group, Object3D } from 'three'
import { Models } from '../assets/models.ts'

const manifest = new Map([
  [
    'traveller',
    {
      url: '/assets/traveller.glb',
      metersPerUnit: 1,
      rigId: 'northbound-v1',
      attribution: 'Northbound original temporary fixture, tools/traveller.mjs',
    },
  ],
])
const models = new Models(manifest)

export function bindRig(root: Object3D, rigId: string | undefined) {
  if (rigId !== 'northbound-v1')
    throw new Error('Unsupported skeleton: ' + rigId)
  function bone(name: string) {
    const node = root.getObjectByName(name)
    if (!(node instanceof Bone)) throw new Error('Missing joint: ' + name)
    return node
  }
  const limbs = (side: string) => ({
    arm: bone('Arm' + side),
    fore: bone('Fore' + side),
    hand: bone('Hand' + side),
    thigh: bone('Thigh' + side),
    shin: bone('Shin' + side),
    foot: bone('Foot' + side),
  })
  const hips = bone('Hips'),
    chest = bone('Chest'),
    head = bone('Head')
  const left = limbs('L'),
    right = limbs('R')
  function socket(name: string, parent: Bone, x: number, y: number, z: number) {
    const anchor = new Group()
    anchor.name = name
    anchor.position.set(x, y, z)
    parent.add(anchor)
    return anchor
  }
  const sockets = {
    leftHand: socket('leftHand', left.hand, 0, -0.08, 0),
    rightHand: socket('rightHand', right.hand, 0, -0.08, 0),
    hip: socket('hip', hips, -0.195, 0.055, 0),
    back: socket('back', chest, 0, 0.18, 0.215),
  }
  return { root, hips, chest, head, left, right, sockets }
}
export type Rig = ReturnType<typeof bindRig>
export async function loadRig(id: string) {
  const { root, rigId } = await models.instantiate(id)
  return bindRig(root, rigId)
}
