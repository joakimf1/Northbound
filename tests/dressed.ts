// The traveller in whatever he has chosen, from the game's own files but
// without their pictures.
import { mock } from 'node:test'
import type { Object3D, SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { original, travellerAppearance, type Appearance } from '../src/character/appearance.ts'
import { rigAsset, traveller } from './fighter.ts'

mock.method(GLTFLoader.prototype, 'loadAsync', (url: string) => rigAsset(url.replace(/^.*\/|\.glb$/g, '')))

export const rig = 'meshy-humanoid-v1'
export async function dressed(look: Partial<Appearance> = {}) {
  const { scene: model } = await traveller()
  let told = () => {}, last = ''
  const apply = travellerAppearance(model, () => told())!
  /** Gives him another look, and waits until he has it on. */
  const wear = async (next: Partial<Appearance>) => {
    const whole = { ...original, ...next }, same = JSON.stringify(whole)
    if (same === last) return
    last = same
    const on = new Promise<void>((resolve) => { told = resolve })
    apply(whole)
    await on
    model.updateMatrixWorld(true)
  }
  await wear(look)
  return { model, apply, wear, skin: model.getObjectByName('char1') as SkinnedMesh, bone: (name: string) => model.getObjectByName('mixamorig' + name)! }
}
export function worn(model: Object3D) {
  const out: string[] = []
  model.traverse((node) => { if (/^(worn|traveller):/.test(node.name)) out.push(node.name) })
  return out.sort()
}
