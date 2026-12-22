// The light in the longhouse, for the room itself and for whoever is in it.
// The sky reaches in only through the doors, so little of it is kept; the
// long hearth gives the rest: what comes straight from the flames, and what
// the walls and the roof send back. Any standard material can be put
// `underRoof`; outside the walls it looks as it always did.
import { ShaderChunk, ShaderLib, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { hall, hallHearth } from './hall-layout.ts'

/** How brightly the hearth burns. A typed array, so that every material
 * shares it (see air.ts). */
export const hearthGlow = { value: new Float32Array([1]) }
ShaderLib.standard.uniforms.hearthGlow = hearthGlow
ShaderLib.physical.uniforms.hearthGlow = hearthGlow

const n = (x: number) => x.toFixed(2)
const long = n(hallHearth.w / 2 - 0.5)

ShaderChunk.common += `
#ifdef USE_ROOM
  varying vec3 vRoom;
  uniform float hearthGlow[1];
#endif`
ShaderChunk.project_vertex += `
#ifdef USE_ROOM
  vRoom = (modelMatrix * vec4(transformed, 1.)).xyz - vec3(${n(hall.x)}, ${n(hall.floor)}, ${n(hall.z)});
#endif`
// fill-light.ts takes the light of the open sky away by roomShade.
ShaderChunk.lights_fragment_begin = `
#ifdef USE_ROOM
  vec2 roomEdge = abs(vRoom.xz) - vec2(${n(hall.w / 2 - 0.15)}, ${n(hall.d / 2 - 0.15)});
  float roomShade = 1. - smoothstep(0., .6, max(roomEdge.x, roomEdge.y));
#endif
` + ShaderChunk.lights_fragment_begin
ShaderChunk.lights_fragment_maps = `
#if defined( USE_ROOM ) && defined( RE_IndirectDiffuse )
  vec3 toFire = vec3(clamp(vRoom.x, -${long}, ${long}), .52, 0.) - vRoom;
  float fireOff = dot(toFire, toFire);
  float fireFacing = dot(inverseTransformDirection(normal, viewMatrix), toFire) / sqrt(fireOff + .02);
  irradiance = mix(irradiance, irradiance * .3 + hearthGlow[0] * (
    vec3(1., .5, .2) * 17. * max(0., fireFacing * .82 + .18) / (fireOff + 1.3)
    + vec3(1., .62, .35) * 1.6 * exp(-.018 * fireOff) + vec3(.5, .36, .25)), roomShade);
#endif
` + ShaderChunk.lights_fragment_maps

/** Lets a figure or a thing take the hall's light whenever it is inside. */
export function underRoof(root: Object3D) {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return
    for (const material of [node.material].flat()) {
      if (!(material instanceof MeshStandardMaterial)) continue
      const { defines } = material as MeshStandardMaterial & { defines: Record<string, string> }
      if ('USE_ROOM' in defines) continue
      defines.USE_ROOM = ''
      material.needsUpdate = true
    }
  })
}
