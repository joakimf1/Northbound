// Clothes for the rigged Community figures (brigands.ts), so one model can be
// several people. The colours are worked out in the shader from the figure's
// own texture: a garment is found by its cloth (like the residents' in
// village-style.ts), dyed, and can be given a woven pattern, while skin,
// leather and fur keep their own. No outfit adds a texture or a file.
import { Color, Float32BufferAttribute, MeshStandardMaterial, SkinnedMesh, Vector2, Vector3, Vector4, type Object3D } from 'three'

export type Figure = 'outlaw' | 'raider-chief' | 'raider-hooded' | 'raider-masked'
export const weaves = ['plain', 'bands', 'stripes', 'checks'] as const
export type Weave = (typeof weaves)[number]

/**
 * Where a garment is on the model: its share of red and green (blue is the
 * rest), how far a thread may stray from that, its darkest and lightest
 * thread, and the heights in metres it is worn between, at rest.
 */
type Cloth = readonly [red: number, green: number, stray: number, dark: number, light: number, low: number, high: number]
/** Beard and brows: lowest and highest point, half the width, how far forward, the hair's own lightness. */
type Hair = readonly [low: number, high: number, half: number, front: number, own: number]

export const wardrobe: Readonly<Record<Figure, { main: Cloth; second: Cloth; hair?: Hair }>> = {
  // The coat, and the leg wraps with the cap.
  outlaw: { main: [0.55, 0.28, 0.075, 0.004, 0.1, 0.4, 1.53], second: [0.44, 0.32, 0.04, 0.012, 0.3, 0.13, 0.52], hair: [1.5, 1.69, 0.085, 0.02, 0.05] },
  // The linen shirt, and the trousers.
  'raider-chief': { main: [0.42, 0.33, 0.045, 0.1, 0.6, 0.55, 1.52], second: [0.44, 0.32, 0.05, 0.03, 0.2, 0.3, 0.72], hair: [1.4, 1.79, 0.1, 0.03, 0.3] },
  // Hood, cape and trousers, and the tunic under them.
  'raider-hooded': { main: [0.4, 0.34, 0.035, 0.014, 0.1, 0.3, 1.8], second: [0.45, 0.33, 0.035, 0.06, 0.26, 0.6, 1.3], hair: [1.45, 1.57, 0.07, 0.03, 0.02] },
  // Everything light, and the dark cloth of the mask, sash and wraps.
  'raider-masked': { main: [0.42, 0.32, 0.03, 0.1, 0.42, 0.3, 1.8], second: [0.46, 0.315, 0.04, 0.018, 0.085, 0.1, 1.6] },
}

export interface Outfit {
  /** Dye of the main garment. Without one it keeps its own colour. */
  main?: number
  /** Dye of the second garment. */
  second?: number
  weave?: Weave
  /** The other thread of a woven pattern. */
  thread?: number
  hair?: number
  /** 1 is the model's own complexion, less is darker and more weathered. */
  skin?: number
  /** Mud up the legs and hem, 0 to 1. */
  mud?: number
  /** Height beside the model's own. */
  build?: number
}

// Muted plant dyes, undyed wool and iron-black, as in the residents' clothes.
const madder = 0x7a3527, woad = 0x3d5468, weld = 0x94793f, moss = 0x55603a, bark = 0x5a4029,
  walnut = 0x3c2c21, ash = 0x77736a, soot = 0x34322f, linen = 0xa99d85, heather = 0x5d4a5a
const fair = 0xb08a55, copper = 0x8a4526, brown = 0x4d3322, black = 0x1d1815, grey = 0x86817a

/** `own` is the model as it came. Every other name is another person. */
export const outfits = {
  outlaw: {
    own: { mud: 0.35 },
    drover: { main: woad, second: linen, weave: 'bands', thread: ash, hair: fair, build: 1.02 },
    charcoal: { main: soot, second: walnut, hair: black, skin: 0.8, mud: 0.7, build: 0.98 },
    pedlar: { main: moss, second: weld, weave: 'checks', thread: walnut, hair: copper, mud: 0.2 },
    farmhand: { main: madder, second: ash, hair: brown, skin: 0.9, mud: 0.5, build: 0.97 },
  },
  'raider-chief': {
    own: { mud: 0.3 },
    trapper: { main: moss, second: bark, hair: copper, skin: 0.9, mud: 0.6, build: 0.98 },
    skipper: { main: woad, second: soot, weave: 'bands', thread: linen, hair: fair },
    headman: { main: madder, second: walnut, weave: 'stripes', thread: weld, hair: brown, build: 1.01 },
    hermit: { main: heather, second: ash, hair: grey, skin: 0.82, mud: 0.8, build: 0.96 },
  },
  'raider-hooded': {
    own: { mud: 0.3 },
    forester: { main: bark, second: moss, hair: copper, mud: 0.6, build: 1.02 },
    pilgrim: { main: ash, second: linen, weave: 'bands', thread: walnut, hair: grey, build: 0.97 },
    ferryman: { main: woad, second: ash, hair: brown, skin: 0.88, build: 1.01 },
    exile: { main: madder, second: soot, weave: 'checks', thread: walnut, hair: black, skin: 0.78, mud: 0.7 },
  },
  'raider-masked': {
    own: { mud: 0.3 },
    poacher: { main: moss, second: walnut, mud: 0.6 },
    scout: { main: walnut, second: madder, skin: 0.85, mud: 0.4, build: 1.02 },
    courier: { main: woad, second: soot, weave: 'stripes', thread: ash, build: 0.98 },
    herder: { main: weld, second: bark, weave: 'checks', thread: bark, mud: 0.5 },
  },
} as const satisfies Record<Figure, Record<string, Outfit>>
export type OutfitName<F extends Figure = Figure> = F extends Figure ? keyof (typeof outfits)[F] : never

const share = new Vector3(0.25, 0.65, 0.1)
/** Part of the way to its own grey. */
function faded(dye: number, by: number) {
  const c = new Color(dye)
  return c.lerp(new Color().setScalar(c.r * share.x + c.g * share.y + c.b * share.z), by)
}
/** A dye at the depth of the cloth it colours: rgb per unit of the cloth's own lightness. */
export function dyed(dye: number, [, , , dark, light]: Cloth) {
  const c = faded(dye, 0.34)
  const depth = c.r * share.x + c.g * share.y + c.b * share.z
  const own = Math.sqrt(dark * light)
  // Between the dye's own depth and the cloth's: black wool stays dark, and
  // pale linen takes most of the dye.
  return c.multiplyScalar(Math.pow(depth / own, depth < own ? 0.8 : 0.4) / depth)
}

/** Dresses one instance, before it is animated: `root` still stands at rest, facing +Z. */
export function dress(root: Object3D, figure: Figure, outfit: Outfit) {
  const skin = root.getObjectByProperty('isSkinnedMesh', true)
  if (!(skin instanceof SkinnedMesh) || !(skin.material instanceof MeshStandardMaterial)) return
  root.updateMatrixWorld(true)
  const geometry = skin.geometry.clone()
  const position = geometry.getAttribute('position')
  const rest = new Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  const point = new Vector3()
  for (let i = 0; i < position.count; i++) {
    skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld)
    rest.setXYZ(i, point.x, point.y, point.z)
  }
  geometry.setAttribute('costume', rest)
  skin.geometry = geometry
  const { main, second, hair } = wardrobe[figure]
  const colour = (dye: number | undefined, cloth: Cloth) => dye === undefined ? new Color(0) : dyed(dye, cloth)
  const uniforms = {
    clothA: { value: new Vector4(...main.slice(0, 3), main[5]) }, spanA: { value: new Vector3(main[3], main[4], main[6]) },
    clothB: { value: new Vector4(...second.slice(0, 3), second[5]) }, spanB: { value: new Vector3(second[3], second[4], second[6]) },
    dyeA: { value: colour(outfit.main, main) }, dyeB: { value: colour(outfit.second, second) },
    threadA: { value: colour(outfit.thread, main) },
    use: { value: new Vector4(+(outfit.main !== undefined), +(outfit.second !== undefined), weaves.indexOf(outfit.weave ?? 'plain'), outfit.mud ?? 0) },
    beard: { value: hair ? new Vector4(hair[0], hair[1], hair[2], hair[3]) : new Vector4(9, 9, 1, 0) },
    strand: { value: faded(outfit.hair ?? 0, 0.4) },
    looks: { value: new Vector2(hair && outfit.hair !== undefined ? 1 / hair[4] : 0, outfit.skin ?? 1) },
  }
  const material = skin.material.clone()
  skin.material = material
  material.customProgramCacheKey = () => 'outfit'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute vec3 costume; varying vec3 bodyPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbodyPoint = costume;')
    shader.fragmentShader = `
      uniform vec4 clothA, clothB, use, beard; uniform vec3 spanA, spanB, dyeA, dyeB, threadA, strand; uniform vec2 looks;
      varying vec3 bodyPoint;
      float worn(vec3 thread, float light, float y, vec4 cloth, vec3 span) {
        float on = 1. - smoothstep(cloth.z, cloth.z * 1.7, length(thread.rg - cloth.xy));
        on *= smoothstep(span.x * .4, span.x, light) * (1. - smoothstep(span.y, span.y * 1.4, light));
        return on * smoothstep(cloth.w - .03, cloth.w + .03, y) * (1. - smoothstep(span.z - .03, span.z + .03, y));
      }
      // One woven stripe per step, softened when it is too far off to resolve.
      float woven(float at, float width) {
        float blur = max(fwidth(at), .02);
        float d = abs(fract(at) - .5);
        return mix(1. - smoothstep(width - blur, width + blur, d), width * 2., smoothstep(.25, .8, blur));
      }
      float grain(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        #define H(o) fract(sin(dot(i + o, vec3(127.1, 311.7, 74.7))) * 43758.5)
        return mix(mix(mix(H(vec3(0,0,0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y),
          mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1,1,1)), f.x), f.y), f.z);
      }
      ` + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float light = dot(c, vec3(.25, .65, .1));
          vec3 thread = c / max(.0001, c.r + c.g + c.b);
          float flesh = smoothstep(.055, .15, c.r - c.g) * smoothstep(.455, .5, thread.r) * smoothstep(.1, .2, light);
          float a = use.x * worn(thread, light, bodyPoint.y, clothA, spanA) * (1. - flesh);
          float b = use.y * worn(thread, light, bodyPoint.y, clothB, spanB) * (1. - flesh) * (1. - a);
          float round_ = atan(bodyPoint.x, bodyPoint.z) * 3.2;
          float across = woven(bodyPoint.y * 13., .17), along = woven(round_ * 1.6, .15);
          float pattern = use.z < .5 ? 0. : use.z < 1.5 ? across : use.z < 2.5 ? along : (across + along) * .5;
          vec3 cloth = mix(dyeA, threadA, .72 * pattern);
          vec3 worked = mix(c, cloth * light, .9 * a);
          worked = mix(worked, dyeB * light, .9 * b);
          worked *= mix(1., looks.y, flesh);
          float chin = smoothstep(beard.x - .02, beard.x + .02, bodyPoint.y) * (1. - smoothstep(beard.y - .02, beard.y + .02, bodyPoint.y));
          chin *= (1. - smoothstep(beard.z * .8, beard.z * 1.1, abs(bodyPoint.x))) * smoothstep(beard.w - .02, beard.w + .02, bodyPoint.z);
          chin *= (1. - flesh) * step(.0001, looks.x);
          worked = mix(worked, strand * min(1.6, .2 + .6 * light * looks.x), .8 * chin);
          float splash = smoothstep(.62, .0, bodyPoint.y + .32 * (grain(bodyPoint * 17.) - .5) + .16 * (grain(bodyPoint * 61.) - .5));
          diffuseColor.rgb = mix(worked, vec3(.052, .036, .023) * (.6 + 2.2 * light), .85 * use.w * splash);
        }
      `)
  }
  if (outfit.build) root.scale.multiplyScalar(outfit.build)
}
