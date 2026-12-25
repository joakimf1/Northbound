// What the traveller can have over his shoulders: the cut of every cloak, and
// the cloth of it with the border round its edges. cloak-fall.ts hangs the long
// part of it.
import { Color, DoubleSide, MeshStandardMaterial, Vector4 } from 'three'
import type { Cut } from './cloak-fall.ts'

export const cloaks = { None: 0, Fur: 0, Leather: 0x4b3625, Scout: 0x204638, Voyager: 0x233851, Herald: 0x7c2427 }
/** The one in the bag goes over whichever he has chosen. */
export const wool = 0x4a3b2c
export type Cloak = keyof typeof cloaks | 'Wool'
export const cloakColour = (style: Cloak) => (style === 'Wool' ? wool : cloaks[style])

/** Those that hang down his back. The hem of a scout's slants, a herald's comes down in two points. */
export const cuts: Partial<Record<Cloak, Cut>> = {
  Leather: { hem: (u) => .9 + .08 * u ** 8, wide: .275, folds: .016 },
  Scout: { hem: (u) => .84 + .16 * u + .06 * Math.abs(u), wide: .29, folds: .034, aslant: -.03 },
  Voyager: { hem: (u) => .43 + .05 * u ** 8, wide: .31, folds: .048 },
  Herald: { hem: (u) => .47 + .2 * (1 - Math.abs(u)), wide: .305, folds: .045 },
}

/** The thread of the border, and how it is made: metres to its inner edge, whether it is woven in lozenges, and whether the edge is hide with a seam. */
interface Trim { thread: number; wide: number; woven?: boolean; hide?: boolean }
const trims: Partial<Record<Cloak, Trim>> = {
  Leather: { thread: 0x9a7f58, wide: .009, hide: true },
  Scout: { thread: 0xa08c5c, wide: .012 },
  Voyager: { thread: 0xc2a263, wide: .03, woven: true },
  Herald: { thread: 0xd9b050, wide: .036, woven: true },
}
/** How long the lozenges of a border are (tools/garment-own.ts). */
const repeat = .024

const vertex = `
  attribute vec4 sewn, made; varying vec4 seams, rests;
`
const fragment = `
  uniform vec3 cloth, thread; uniform vec4 trim; varying vec4 seams, rests;
  float speck(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float grain(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(speck(i), speck(i + vec3(1,0,0)), f.x), mix(speck(i + vec3(0,1,0)), speck(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(speck(i + vec3(0,0,1)), speck(i + vec3(1,0,1)), f.x), mix(speck(i + vec3(0,1,1)), speck(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // 1 within half_ of nought, softened when it is too far off to see.
  float stripe(float at, float half_, float blur) { return 1. - smoothstep(half_ - blur, half_ + blur, abs(at)); }
  // Light on a surface that stands so many metres out.
  vec3 raised(vec3 n, vec3 p, float high, float face) {
    vec3 x = dFdx(p), y = dFdy(p), a = cross(y, n), b = cross(n, x);
    float whole = dot(x, a) * face;
    return normalize(abs(whole) * n - sign(whole) * (dFdx(high) * a + dFdy(high) * b));
  }
`
/** `far` and `on`: from the nearest edge and along it. The inside is plain. */
const pattern = `
  vec3 at = rests.xyz;
  vec2 edge = seams.x < seams.z ? seams.xy : seams.zw;
  float far = edge.x, on = edge.y / ${repeat}, outer = gl_FrontFacing ? 1. : 0.;
  float dot_ = max(length(dFdx(at)), length(dFdy(at))), fine = 1. - smoothstep(.0003, .0009, dot_), blur = max(dot_ * .7, .0004);
  float soft = grain(at * 9.) * .6 + grain(at * 31.) * .4, fibre = grain(at * vec3(520., 190., 520.));
  float high = 0., rough_ = 1.;
  vec3 dyed;
  if (trim.z > .5) {
    // Hide: rubbed pale where it is worn, with a fine grain, dark at the cut edge.
    float pores = grain(at * 310.) * .6 + grain(at * 620.) * .4;
    float scuff = smoothstep(.4, .8, grain(at * vec3(15., 11., 15.)) * .45 + grain(at * 43.) * .33 + grain(at * 160.) * .22);
    dyed = cloth * (.74 + .42 * soft) * (.9 + .2 * mix(.5, pores, fine));
    dyed = mix(dyed, cloth * 1.5 + .01, .42 * scuff);
    dyed *= .55 + .45 * smoothstep(.0005, .0045, far);
    rough_ = mix(.92, .74, smoothstep(.4, .7, soft));
    high = fine * .0003 * pores - .0012 * stripe(far - trim.x, .0011, blur);
    float hole = stripe(fract(on * 2.6) - .5, .3, .08);
    float stitch = hole * stripe(far - trim.x, .0011, blur);
    dyed = mix(dyed, thread * (.7 + .5 * fibre), .85 * stitch);
    high += .0009 * stitch;
  } else {
    // Fulled wool: a faint twill, and uneven where it has been worn.
    float twill = sin((at.x + at.y * 1.05) * 2094.) * fine;
    dyed = cloth * (.8 + .34 * soft) * (.93 + .14 * mix(.5, fibre, fine) + .06 * twill);
    high = fine * .0004 * fibre;
    float band = 0., gold = .8 + .35 * mix(.5, fibre, fine);
    if (trim.y > .5) {
      // Tablet-woven: a line on either side, and lozenges with a dot between them.
      float half_ = trim.x * .5, middle = far - half_ - .003, wide = trim.x * .5 - .0062;
      float lozenge = abs(fract(on) - .5) * 2. * wide + abs(middle) - wide * .8, step_ = max(blur, .0005);
      band = max(stripe(middle - half_ + .0017, .0011, step_), stripe(middle + half_ - .0017, .0011, step_));
      band = max(band, max(stripe(lozenge, .0011, step_), 1. - smoothstep(-wide * .42 - step_, -wide * .42 + step_, lozenge)));
      float ribbon = stripe(middle, half_, step_);
      dyed = mix(dyed, dyed * .62, ribbon * (1. - band));
      high += .0011 * ribbon + .0004 * band;
    } else band = stripe(far - trim.x, .0017, blur) * (.75 + .25 * stripe(fract(on * 4.) - .5, .32, .1));
    dyed = mix(dyed, thread * gold, band * outer);
    // Turned in and sewn down.
    dyed *= .72 + .28 * smoothstep(.0, .003, far);
  }
  diffuseColor.rgb *= dyed * (1. - .42 * rests.w) * mix(.72, 1., outer);
`

/** The cloth of a cloak in the colour of `style` or a dye. Its geometry must have `sewn` and `made` (cloak-fall.ts). */
export function cloakCloth(style: Cloak, dye = 0) {
  const { thread, wide, woven = false, hide = false } = trims[style] ?? { thread: 0xccad70, wide: .012 }
  const material = new MeshStandardMaterial({ side: DoubleSide, roughness: hide ? .8 : .95 })
  const uniforms = { cloth: { value: new Color(dye || cloakColour(style)) }, thread: { value: new Color(thread) }, trim: { value: new Vector4(wide, +woven, +hide, 0) } }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = vertex + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nseams = sewn; rests = made;')
    shader.fragmentShader = fragment + shader.fragmentShader
      .replace('#include <map_fragment>', pattern)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= rough_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = raised(normal, -vViewPosition, high, faceDirection);')
  }
  return material
}
