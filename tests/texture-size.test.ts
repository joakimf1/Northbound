import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, MeshStandardMaterial, Texture } from 'three'
import { fitTextures, textureLimits } from '../src/assets/texture-size.ts'
import { profiles } from '../src/core/quality.ts'

const picture = (width: number, height = width) => new Texture({ width, height } as HTMLImageElement)
const size = (t: Texture | null) => [t!.image.width, t!.image.height]

/** Runs `work` with a document that can only make canvases; returns how many it made. */
function withCanvas(work: () => void) {
  let made = 0
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => (made++, { width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) },
  })
  try { work() } finally {
    if (before) Object.defineProperty(globalThis, 'document', before)
    else delete (globalThis as { document?: unknown }).document
  }
  return made
}

test('a model keeps its colours, and its roughness no larger than it shows', () => {
  const rough = picture(1024), map = picture(2048), normalMap = picture(1024)
  const root = new Group(), material = new MeshStandardMaterial({ map, normalMap, roughnessMap: rough, metalnessMap: rough })
  root.add(new Mesh(undefined, material), new Mesh(undefined, material))
  assert.equal(withCanvas(() => fitTextures(root, textureLimits(profiles.High.detail))), 1)
  assert.deepEqual([size(material.map), size(material.normalMap), size(material.roughnessMap)], [[2048, 2048], [1024, 1024], [512, 512]])
  assert.equal(material.metalnessMap, material.roughnessMap)
})

test('a phone gets smaller pictures, and keeps their shape', () => {
  const material = new MeshStandardMaterial({ map: picture(2048), normalMap: picture(512, 1024), roughnessMap: picture(256) })
  assert.equal(withCanvas(() => fitTextures(new Mesh(undefined, material), textureLimits(profiles.Low.detail))), 2)
  assert.deepEqual([size(material.map), size(material.normalMap), size(material.roughnessMap)], [[1024, 1024], [256, 512], [256, 256]])
})

test('see-through pictures and models without any are left alone', () => {
  const material = new MeshStandardMaterial({ map: picture(4096), transparent: true })
  assert.equal(withCanvas(() => fitTextures(new Mesh(undefined, material))), 0)
  assert.deepEqual(size(material.map), [4096, 4096])
  fitTextures(new Mesh(undefined, new MeshStandardMaterial({ map: new Texture() })))
})
