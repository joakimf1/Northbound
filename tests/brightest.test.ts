import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, ShaderChunk, ShaderLib } from 'three'
import { tame } from '../src/core/brightest.ts'
import { stream } from '../src/world/watercourse.ts'

const limited = (fragment: string) => {
  const limit = fragment.indexOf(tame)
  return limit >= 0 && limit === fragment.lastIndexOf(tame) && limit < fragment.search(/gl_FragColor\s*=/)
}

test('three.js’ own materials bring their light down before it reaches the picture', () => {
  assert.ok(limited(ShaderChunk.opaque_fragment))
})

test('so does everything in the stream, where the water writes its own light', () => {
  const seen = new Set<MeshStandardMaterial>()
  stream({ value: 0 }).traverse((node) => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) seen.add(node.material)
  })
  assert.ok(seen.size > 1, 'no water found')
  for (const material of seen) {
    const shader = { ...ShaderLib.standard, uniforms: {} }
    material.onBeforeCompile(shader as never, undefined as never)
    const fragment = shader.fragmentShader.replace('#include <opaque_fragment>', ShaderChunk.opaque_fragment)
    assert.ok(limited(fragment), material.name || material.type)
  }
})
