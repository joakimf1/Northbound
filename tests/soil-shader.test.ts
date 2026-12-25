import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { MeshStandardMaterial, ShaderLib } from 'three'
import { soils } from '../src/world/soil.ts'
import { exposed } from '../src/world/weather.ts'

// The ground's own lines go into three.js' standard shader by the names of its
// parts. A new three.js that calls them something else would drop ours silently.
for (const terrain of soils)
  test(`only the pools of the ${terrain} ground gleam at a low angle`, () => {
    const material = new MeshStandardMaterial()
    exposed(material, { terrain })
    const shader = { ...ShaderLib.standard, uniforms: {} }
    material.onBeforeCompile(shader as never, undefined as never)
    const order = ['float pools', '#include <lights_physical_fragment>', 'material.specularF90 = mix(', 'material.specularF90 *= gleam', '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', 'outgoingLight = mix(outgoingLight,sky,pools']
    const places = order.map((part) => shader.fragmentShader.indexOf(part))
    assert.ok(places.every((place) => place >= 0), order.filter((_, i) => places[i]! < 0).join(', '))
    assert.deepEqual(places, [...places].sort((a, b) => a - b))
  })
