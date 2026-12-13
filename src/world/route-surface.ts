import * as T from 'three'
import { n, pathDistance, smooth } from './cove.ts'
import { surface } from './grain.ts'
import { exposed } from './weather.ts'

// Sample the actual lanes more finely than the one-metre collision grid.
// The outer texels fade to zero so the clamped mask ends without a seam.
const width = 496,
  depth = 352
export function trackMask() {
  const data = new Uint8Array(width * depth)
  for (let row = 0; row < depth; row++) {
    const z = (row + 0.5) / 4 - 8
    for (let col = 0; col < width; col++) {
      const x = (col + 0.5) / 4 - 24
      const d = pathDistance(x, z)
      if (d > 2) continue
      const wear = d + 0.39 * n(x * 1.4, z * 1.4) + 0.18 * n(x * 3.2, z * 3.2)
      // The harbour end keeps its old fade; the coast path east runs lower.
      const low = x > 18 ? z + 7 : z - 2
      const fade = smooth(Math.min(low, 79 - z, x + 23, 99 - x) / 4)
      data[row * width + col] = Math.round(
        255 * fade * (1 - smooth((wear - 0.52) / 0.94)),
      )
    }
  }
  const texture = new T.DataTexture(data, width, depth, T.RedFormat)
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function coveSurface() {
  const { map, normalMap } = surface('earth')
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    normalMap,
    normalScale: new T.Vector2(0.72, 0.72),
    roughness: 0.94,
  })
  exposed(material, { absorption: 0.86, poolLight: 0.13, wetRoughness: 0.38 })
  const weather = material.onBeforeCompile
  const tracks = trackMask()
  material.onBeforeCompile = (shader, renderer) => {
    weather.call(material, shader, renderer)
    shader.uniforms.tracks = { value: tracks }
    // Reuse the earth grain for the ragged grass margin and exposed gravel.
    shader.fragmentShader =
      'uniform sampler2D tracks;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        float grit = diffuseColor.r;
        #include <color_fragment>
        float wear = texture2D(tracks, (place.xz + vec2(24.,8.)) / vec2(124.,88.)).r;
        float path = smoothstep(.17,.85, wear + (grit-.7)*.86) * smoothstep(0.,.17,wear);
        vec3 gravel = mix(vec3(.139,.086,.052),vec3(.36,.295,.218),smoothstep(.70,.97,grit));
        diffuseColor.rgb = mix(diffuseColor.rgb,gravel*grit,path*.72);
        diffuseColor.rgb *= 1. - .28 * (1. - smoothstep(.02,.22,abs(wear-.38)));
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        roughnessFactor = mix(roughnessFactor,.18,path*wet*pools);
        diffuseColor.rgb += vec3(.038,.062,.094)*path*wet*pools;
      `,
        )
  }
  return material
}
