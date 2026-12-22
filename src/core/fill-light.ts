// The fill light stands in for light from the whole sky, so it must not leave
// a highlight as a lamp would: it made dry ground shine blue against it.
// three.js sorts lights that cast shadows first; the sun is the only one.
import { ShaderChunk } from 'three'

const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
const from = ShaderChunk.lights_fragment_begin.indexOf('( NUM_DIR_LIGHTS > 0 )')
const at = ShaderChunk.lights_fragment_begin.indexOf(call, from)
if (from < 0 || at < 0) throw new Error('The fill light does not fit this three.js')

ShaderChunk.lights_fragment_begin =
  ShaderChunk.lights_fragment_begin.slice(0, at) +
  `
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS
      {
        #ifdef USE_ROOM
          // Under a roof (world/firelight.ts).
          directLight.color *= 1. - .92 * roomShade;
        #endif
        vec3 unlitGloss = reflectedLight.directSpecular;
        ${call}
        reflectedLight.directSpecular = unlitGloss;
      }
    #else
      ${call}
    #endif` +
  ShaderChunk.lights_fragment_begin.slice(at + call.length)
