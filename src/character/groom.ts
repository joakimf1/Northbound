// Hair and beards that are not his own, and the skin they grow on. Their files
// (tools/hair.ts) hold them in shades of grey, so any of them can have any
// colour. The skin has a picture of where hair grows on it, and each head of
// hair one of where the skin under it is dark; between them they decide which
// of the small hairs in the skin's own picture show.
import { Color, DataTexture, DoubleSide, MeshStandardMaterial, type Texture } from 'three'
import type { expression } from './expression.ts'

interface Tint { value: Color }
export interface Tints { hair: Tint; beard: Tint; skin: Tint }
type Face = ReturnType<typeof expression>

const nothing = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
nothing.needsUpdate = true

/** The hairs of a beard, which all hang: locks with thinner ones in them, that run together from afar. */
const hanging = `
      vec2 lie = vec2(atan(facePoint.x, facePoint.z + .02) + .012 * sin(facePoint.y * 83.) + .006 * sin(facePoint.y * 211. + facePoint.x * 120.), facePoint.y);
      float near = 1. - smoothstep(.5, 1.5, fwidth(lie.x) * 120.);
      float hair = .5 * tuft(lie * vec2(58., 62.)) + .5 * mix(.5, tuft(lie * vec2(131., 97.)), near);
      diffuseColor.rgb *= .42 + 1.2 * hair;
      // Its edge ends in hairs.
      diffuseColor.a += (hair - .5) * .9;
`
const tuft = `
      float tuft(vec2 at) {
        vec2 i = floor(at), f = fract(at); f *= f * (3. - 2. * f);
        #define HAIR(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5)
        return mix(mix(HAIR(vec2(0, 0)), HAIR(vec2(1, 0)), f.x), mix(HAIR(vec2(0, 1)), HAIR(vec2(1, 1)), f.x), f.y);
      }
`

/** `source` is what the file has. A beard and the jaw under it move with his face. */
export function strands(source: MeshStandardMaterial, tint: Tint, face?: Face) {
  const material = new MeshStandardMaterial({ map: source.map, normalMap: source.normalMap, roughness: 0.68, side: DoubleSide, alphaTest: 0.5 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tint = tint
    shader.fragmentShader = 'uniform vec3 tint;\n' + tuft + shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 strand = texture2D(map, vMapUv);
      diffuseColor = vec4(tint * min(strand.r / .18, 1.7), strand.a);
      ${face ? hanging : ''}
    `)
    face?.shader(shader, 'position')
  }
  if (face) material.customProgramCacheKey = () => 'beard'
  return material
}

/** Skin without hair on it, whose `cover` is where the hair over it darkens it and `stubble` how much there is besides. */
export function bareSkin(source: MeshStandardMaterial, { skin }: Tints, tint: Tint, face: Face) {
  const cover = { value: nothing as Texture }, stubble = { value: 0 }
  const material = new MeshStandardMaterial({ map: source.map, side: DoubleSide })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { cover, stubble, tint, complexion: skin, growth: { value: source.emissiveMap } })
    shader.fragmentShader = 'uniform sampler2D cover, growth; uniform vec3 tint, complexion; uniform float stubble;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 bare = texture2D(map, vMapUv);
        float grown = max(texture2D(cover, vMapUv).r, stubble * texture2D(growth, vMapUv).r);
        // Each hair has a growth it comes with, and all are there when it is dense; from afar they are one shade.
        float far = length(fwidth(vMapUv)) * 512.;
        float comes = min(bare.a, .8), hairs = mix(smoothstep(comes - .12, comes + .12, grown * 1.24 - .12), grown, smoothstep(.7, 2.2, far));
        diffuseColor.rgb = mix(bare.rgb * complexion, tint * .55, hairs * .93);
      `)
      // As shiny as his own skin and hair.
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.53, .68, hairs);')
    face.shader(shader, 'position')
  }
  return { material, wear(under: Texture | null | undefined, thick = 0) { cover.value = under ?? nothing; stubble.value = thick } }
}
