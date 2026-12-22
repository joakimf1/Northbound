import * as T from 'three'
import { surface } from './grain.ts'
import type { Finish } from './joinery.ts'
import { exposed } from './weather.ts'

let shared: Record<Finish, T.MeshStandardMaterial> | undefined
let hides: Record<Finish, T.MeshStandardMaterial> | undefined

/** Timber, stone, turf and painted or forged parts of every house built with
 * joinery.ts. Weathered timber is dull: `roughness` scales the grain's own. */
export function villageMaterials() {
  if (shared) return shared
  const wood = new T.MeshStandardMaterial({ ...surface('wood'), vertexColors: true, roughness: 1.3 })
  const stone = new T.MeshStandardMaterial({ ...surface('rock'), vertexColors: true, roughness: 1.2 })
  const sod = new T.MeshStandardMaterial({ ...surface('earth'), vertexColors: true, roughness: 1.7 })
  const plain = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.91 })
  const cloth = new T.MeshStandardMaterial({ ...surface('cloth'), vertexColors: true, side: T.DoubleSide, roughness: 1.4 })
  exposed(wood, { patina: true, absorption: 0.52, wetRoughness: 0.42, poolLight: 0.1 })
  exposed(stone, { absorption: 1.2, damp: 0.12, wetRoughness: 0.24, poolLight: 0.2 })
  exposed(sod, { patina: true, absorption: 0.7, wetRoughness: 0.85, poolLight: 0 })
  exposed(plain, { absorption: 0.5, wetRoughness: 0.4, poolLight: 0.1 })
  exposed(cloth, { absorption: 0.4, wetRoughness: 0.6, poolLight: 0 })
  return (shared = { wood, stone, sod, plain, cloth })
}

/** The same, but cloth is skin and fur. */
export function furMaterials() {
  if (hides) return hides
  const skins = new T.MeshStandardMaterial({ ...surface('hide'), vertexColors: true, side: T.DoubleSide, roughness: 1.1 })
  exposed(skins, { absorption: 0.5, wetRoughness: 0.4, poolLight: 0 })
  return (hides = { ...villageMaterials(), cloth: skins })
}
