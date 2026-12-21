// Softer shadows for less work. three.js reads the shadow map 17 times for
// every pixel; nearly all of them are fully lit or fully shaded, which five
// readings tell. Only the edges take the rest. Leaves and grass, too busy to
// show a soft edge, define LEAF_SHADOW and take four.
import { ShaderChunk, type Material } from 'three'

const source = ShaderChunk.shadowmap_pars_fragment
const from = source.indexOf('shadow = (', source.indexOf('defined( SHADOWMAP_TYPE_PCF )'))
const to = source.indexOf('1.0 / 17.0 );', from)
if (from < 0 || to < 0) throw new Error('The shadow filter does not fit this three.js')

const tap = (x: string, y: string) => `texture2DCompare( shadowMap, shadowCoord.xy + vec2( ${x}, ${y} ), shadowCoord.z )`
const sum = (at: readonly (readonly [string, string])[]) => at.map(([x, y]) => tap(x, y)).join(' + ')

ShaderChunk.shadowmap_pars_fragment =
  source.slice(0, from) +
  `
  #ifdef LEAF_SHADOW
    shadow = .25 * ( ${sum([['dx2', 'dy0'], ['dx1', 'dy2'], ['dx3', 'dy1'], ['dx0', 'dy3']])} );
  #else
    shadow = ${sum([['0.', '0.'], ['dx0', 'dy0'], ['dx1', 'dy0'], ['dx0', 'dy1'], ['dx1', 'dy1']])};
    if ( shadow > .01 && shadow < 4.99 ) {
      shadow += ${sum([
        ['0.', 'dy0'], ['dx2', 'dy2'], ['0.', 'dy2'], ['dx3', 'dy2'], ['dx0', '0.'], ['dx2', '0.'],
        ['dx3', '0.'], ['dx1', '0.'], ['dx2', 'dy3'], ['0.', 'dy3'], ['dx3', 'dy3'], ['0.', 'dy1'],
      ])};
      shadow *= 1. / 17.;
    } else shadow *= .2;
  #endif
` +
  source.slice(to + '1.0 / 17.0 );'.length)

/** Marks a material as leaves or grass. */
export function leafShadow(material: Material) {
  // three.js reads `defines` from every material; its types list only some.
  ;(material as Material & { defines?: Record<string, string> }).defines = { LEAF_SHADOW: '' }
}
