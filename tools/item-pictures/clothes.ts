// Pictures of the clothes he can choose (src/character/clothes.ts), taken off
// him as he stands at rest. His own tunic has one for every dye.
import { BufferGeometry, Group, Mesh, MeshStandardMaterial, SkinnedMesh, type BufferAttribute, type Object3D } from 'three'
import { cloth, original, travellerAppearance, type Appearance } from '/src/character/appearance.ts'
import { mantles, trousers, tunics } from '/src/character/clothes.ts'
import { partsOf } from '/src/character/garments.ts'
import type { Lay } from '/src/items/picture-light.ts'
import { loader } from './goods.ts'

const { scene: he } = await loader.loadAsync('/assets/characters/meshy-traveller-male.glb')
const { scene: map } = await loader.loadAsync('/assets/characters/garment-traveller.glb')
map.updateMatrixWorld(true)
const body = he.getObjectByName('char1') as SkinnedMesh, whole = body.geometry.index!.clone()
const order = partsOf(body.geometry, body.geometry.getAttribute('position').clone() as BufferAttribute, map)
let come = () => {}
const apply = travellerAppearance(he, () => come())!

/** What of his skin is one of `parts`. */
function skin(...parts: (typeof order)[number][]) {
  const from = body.geometry.clone(), index: number[] = []
  order.forEach((part, t) => { if (parts.includes(part)) for (let k = 0; k < 3; k++) index.push(whole.getX(t * 3 + k)) })
  // The size of the picture counts only what is left.
  return still(from.setIndex(index).toNonIndexed(), body.material as MeshStandardMaterial)
}
function still(geometry: BufferGeometry, worn: MeshStandardMaterial) {
  const material = worn.clone()
  material.onBeforeCompile = worn.onBeforeCompile
  material.customProgramCacheKey = () => 'picture' + worn.customProgramCacheKey()
  return new Mesh(geometry, material)
}
const worn = (name: string) => {
  const mesh = body.getObjectByName(name) as SkinnedMesh
  return still(mesh.geometry, mesh.material as MeshStandardMaterial)
}
async function wearing(look: Partial<Appearance>, take: () => Object3D[]) {
  const there = new Promise<void>((resolve) => { come = resolve })
  // Always something else first, so that there is something to wait for.
  apply({ ...original, tunic: 'Work', trousers: 'Hunter', cloak: 'Wool' })
  await there
  const dressed = new Promise<void>((resolve) => { come = resolve })
  apply({ ...original, cloak: 'None', ...look })
  if (look.cloak !== 'Fur') await dressed
  return new Group().add(...take())
}

export const clothes: Record<string, () => Promise<Lay & { item: Object3D }>> = {}
for (const dye of Object.keys(cloth) as Appearance['cloth'][])
  clothes['tunic-Travelling-' + dye] = async () => ({ item: await wearing({ cloth: dye }, () => [skin('top', 'bib'), worn('worn:top')]) })
for (const tunic of Object.keys(tunics) as Appearance['tunic'][]) if (tunic !== 'Travelling')
  clothes['tunic-' + tunic] = async () => ({ item: await wearing({ tunic }, () => [worn('worn:top')]) })
for (const choice of Object.keys(trousers) as Appearance['trousers'][])
  clothes['trousers-' + choice] = async () => ({ turn: [4, 20, 0], item: await wearing({ tunic: 'Mail', trousers: choice },
    () => choice === 'Travelling' ? [skin('legs'), worn('worn:thighs')] : [worn('worn:legs')]) })
for (const cloak of Object.keys(mantles) as Appearance['cloak'][]) if (cloak !== 'None')
  clothes['cloak-' + cloak] = async () => ({ turn: cloak === 'Fur' || cloak === 'Leather' ? [6, -22, 0] : [0, 205, 0], item: await wearing({ cloak },
    () => cloak === 'Fur' ? [skin('cape', 'clasp')] : [skin('clasp'), worn('worn:yoke'), ...(cloak === 'Leather' ? [] : [worn('traveller:cloak')])]) })
