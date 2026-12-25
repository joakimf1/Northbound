// The pictures inside the models, no larger than they show. How rough or how
// bright a person is has no detail finer than a few centimetres, and a phone's
// screen shows less of the rest. Smaller pictures upload faster, and a phone
// closes a page that needs too much memory.
import type { Material, Mesh, Object3D, Texture } from 'three'
import { detail } from '../core/quality.ts'

/** Longest side in pixels of a model's colours, its bumps and all the rest. */
export const textureLimits = (share: number) =>
  share < 0.5 ? { map: 1024, normalMap: 512, rest: 256 } : { map: 2048, normalMap: 2048, rest: 512 }

const slots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'] as const
type Slots = Partial<Record<(typeof slots)[number], Texture | null>>

/** Call it once for a model, before it is first drawn. */
export function fitTextures(root: Object3D, limits = textureLimits(detail.value)) {
  const done = new Set<Texture>()
  root.traverse((node) => {
    for (const material of [(node as Mesh).material ?? []].flat() as (Material & Slots)[]) {
      // A canvas loses the colour of what is see-through.
      if (material.transparent || material.alphaTest > 0) continue
      for (const slot of slots) {
        const texture = material[slot]
        if (!texture || done.has(texture)) continue
        done.add(texture)
        fit(texture, slot === 'map' || slot === 'normalMap' ? limits[slot] : limits.rest)
      }
    }
  })
}

function fit(texture: Texture, limit: number) {
  const image = texture.image as HTMLImageElement | undefined
  const long = Math.max(image?.width ?? 0, image?.height ?? 0)
  if (!image || long <= limit) return
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round((image.width * limit) / long))
  canvas.height = Math.max(1, Math.round((image.height * limit) / long))
  const paper = canvas.getContext('2d')
  if (!paper) return
  paper.imageSmoothingQuality = 'high'
  paper.drawImage(image, 0, 0, canvas.width, canvas.height)
  texture.image = canvas
  texture.needsUpdate = true
}
