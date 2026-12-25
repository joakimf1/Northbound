import { ShaderChunk } from 'three'

// A spark of sun off water or ice can be a thousand times as bright as white.
// The glow (lighting.ts) reads smaller and smaller copies of the picture, so a
// single point of that kind lights up a whole square of it.
const most = 20

/** GLSL: brings `outgoingLight` down to twenty times white and keeps its colour. */
export const tame = `outgoingLight *= ${most}./max(${most}.,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)));`

// Every material of three.js writes its light through this part.
ShaderChunk.opaque_fragment = `${tame}\n${ShaderChunk.opaque_fragment}`
