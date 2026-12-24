import { armoury, type Arm } from './armoury.ts'
import { forged } from './forged.ts'
// Item models by the asset id an item definition names in `model`. Matches
// the ModelResolver signature in src/character/gear.ts. Items whose model is
// not listed fall back to their temporary blockout.
//
// A model comes from its authored file once `loadItemAssets` has read it
// (src/items/item-assets.ts), else from its built-in stand-in made in code.
// A file holds a node named after the id without its namespace ('seax' for
// 'northbound:seax'); a sheathed item also has `<name>_sheath` holding the
// empty `<name>_seat` where it rests. Both share the knife's frame.
import type { Object3D } from 'three'
import type { ItemDefinition } from './definitions.ts'
import { seaxModel } from './seax-model.ts'

const builders: Readonly<Record<string, () => Object3D>> = {
  'northbound:seax': seaxModel,
}

/** Where a blade leaves the grip and where its point is, along +Y (m). */
const blades: Readonly<Record<string, readonly [number, number]>> = {
  'northbound:seax': [0.075, 0.375],
}

/** The bar behind the boss of the round shield, which a hand goes round: its middle, the way it runs and its radius (m). */
export const shieldBar = { at: [-0.0115, 0.12, 0], along: [0, 0, 1], radius: 0.0132 }
/** What a hand holds where that is not the haft along +Y at the origin (src/character/grasp.ts). */
const handles: Readonly<Record<string, typeof shieldBar>> = {
  'northbound:round-shield': shieldBar,
}

const assets = new Map<string, Object3D>()

/** Uses the nodes of a loaded file for the model `id` from now on. */
export function useItemAsset(id: string, scene: Object3D) {
  const name = id.slice(id.indexOf(':') + 1)
  const node = scene.getObjectByName(name)
  if (!node) throw new Error('Item asset lacks node ' + name)
  const sheath = scene.getObjectByName(name + '_sheath')
  assets.set(id, node)
  if (sheath) node.userData.sheathSource = sheath
}

function fromAsset(source: Object3D) {
  const node = source.clone()
  node.position.set(0, 0, 0)
  node.quaternion.identity()
  const sheathSource = source.userData.sheathSource as Object3D | undefined
  delete node.userData.sheathSource
  if (sheathSource) {
    const sheath = sheathSource.clone()
    const name = source.name
    sheath.userData.seat = sheath.getObjectByName(name + '_seat') ?? sheath
    node.userData.sheath = sheath
  }
  return node
}

export function itemModel(item: Readonly<ItemDefinition>): Object3D | undefined {
  if (!item.model) return undefined
  const asset = assets.get(item.model)
  const node = Object.hasOwn(armoury,item.model) ? forged(item.model as Arm) :
    asset ? fromAsset(asset) : builders[item.model]?.()
  if (!node) return undefined
  if (blades[item.model]) node.userData.blade = blades[item.model]
  if (handles[item.model]) node.userData.handle = handles[item.model]
  if (item.equip?.twoHanded) node.userData.twoHanded = true
  return node
}
