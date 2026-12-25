// Puts an outfit (outfits.ts) on a figure. The colours are worked out in the
// shader from the figure's own texture: a garment is found by its cloth, dyed,
// and can be given a woven pattern, while skin, leather and fur keep their own.
import { Color, Float32BufferAttribute, MeshStandardMaterial, SkinnedMesh, Vector2, Vector3, Vector4, type Object3D } from 'three'
import { expression } from './expression.ts'
import { eyes, wardrobe, weaves, type Cloth, type Figure, type Outfit } from './outfits.ts'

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

/** In a shader: how much of a cloth there is in a colour's `thread` and `light`, `y` metres up. */
export const worn = `
      float worn(vec3 thread, float light, float y, vec4 cloth, vec3 span) {
        float on = 1. - smoothstep(cloth.z, cloth.z * 1.7, length(thread.rg - cloth.xy));
        on *= smoothstep(span.x * .4, span.x, light) * (1. - smoothstep(span.y, span.y * 1.4, light));
        return on * smoothstep(cloth.w - .03, cloth.w + .03, y) * (1. - smoothstep(span.z - .03, span.z + .03, y));
      }
`

/** Sets one apart from the next, so nobody blinks together. */
let faces = 0

/**
 * Dresses one instance, before it is animated: `root` still stands at rest,
 * facing +z. Returns the face, which is to be updated every frame.
 */
export function dress(root: Object3D, figure: Figure, outfit: Outfit) {
  const skin = root.getObjectByProperty('isSkinnedMesh', true)
  if (!(skin instanceof SkinnedMesh) || !(skin.material instanceof MeshStandardMaterial)) return
  root.updateMatrixWorld(true)
  const geometry = skin.geometry.clone()
  const position = geometry.getAttribute('position')
  const rest = new Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  const point = new Vector3()
  let height = 0
  for (let i = 0; i < position.count; i++) {
    skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld)
    rest.setXYZ(i, point.x, point.y, point.z)
    height = Math.max(height, point.y)
  }
  geometry.setAttribute('costume', rest)
  geometry.computeBoundingBox()
  const units = geometry.boundingBox!.getSize(point).y / height
  const [side, up, half, tone] = eyes[figure] ?? [0, 99, 1, 1]
  const face = expression(new Vector4(side, up, half, tone), faces++ * 1.73, units)
  skin.geometry = geometry
  const { main, second, hair, apron = [-1, -2, 0, 0] } = wardrobe[figure]
  const colour = (dye: number | undefined, cloth: Cloth) => dye === undefined ? new Color(0) : dyed(dye, cloth)
  const uniforms = {
    clothA: { value: new Vector4(...main.slice(0, 3), main[5]) }, spanA: { value: new Vector3(main[3], main[4], main[6]) },
    clothB: { value: new Vector4(...second.slice(0, 3), second[5]) }, spanB: { value: new Vector3(second[3], second[4], second[6]) },
    dyeA: { value: colour(outfit.main, main) }, dyeB: { value: colour(outfit.second, second) },
    threadA: { value: colour(outfit.thread, main) },
    use: { value: new Vector4(+(outfit.main !== undefined), +(outfit.second !== undefined), weaves.indexOf(outfit.weave ?? 'plain'), outfit.mud ?? 0) },
    beard: { value: hair ? new Vector4(hair[0], hair[1], hair[2], hair[3]) : new Vector4(9, 9, 1, 0) },
    bib: { value: new Vector4(...apron) },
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
      uniform vec4 clothA, clothB, use, beard, bib; uniform vec3 spanA, spanB, dyeA, dyeB, threadA, strand; uniform vec2 looks;
      varying vec3 bodyPoint;
      ${worn}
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
          float down = (bib.x - bodyPoint.y) / (bib.x - bib.y);
          float front = (1. - smoothstep(-.008, .008, abs(bodyPoint.x) - mix(bib.z, bib.w, down))) * step(0., bodyPoint.z);
          front *= smoothstep(-.01, .01, down) * (1. - smoothstep(.99, 1.01, down));
          float a = use.x * worn(thread, light, bodyPoint.y, clothA, spanA) * (1. - flesh) * (1. - front);
          float b = use.y * max(front, worn(thread, light, bodyPoint.y, clothB, spanB)) * (1. - flesh) * (1. - a);
          float round_ = atan(bodyPoint.x, bodyPoint.z) * 3.2;
          float across = woven(bodyPoint.y * 13., .17), along = woven(round_ * 1.6, .15);
          float pattern = use.z < .5 ? 0. : use.z < 1.5 ? across : use.z < 2.5 ? along : (across + along) * .5;
          vec3 cloth = mix(dyeA, threadA, .72 * pattern);
          vec3 worked = mix(c, cloth * light, .9 * a);
          worked = mix(worked, dyeB * light, .9 * b);
          worked *= mix(1., looks.y, flesh);
          float chin = smoothstep(beard.x - .02, beard.x + .02, bodyPoint.y) * (1. - smoothstep(beard.y - .02, beard.y + .02, bodyPoint.y));
          // Narrower at the bottom, so a beard's dye stays off the shoulders.
          float wide = beard.z * mix(.55, 1., smoothstep(beard.x, beard.x + .1, bodyPoint.y));
          chin *= (1. - smoothstep(wide * .8, wide * 1.1, abs(bodyPoint.x))) * smoothstep(beard.w - .02, beard.w + .02, bodyPoint.z);
          chin *= (1. - flesh) * (1. - smoothstep(.05, .12, c.r - c.g) * smoothstep(.49, .53, thread.r)) * step(.0001, looks.x);
          chin *= smoothstep(.9, 1.5, length(vec2((abs(facePoint.x) - eyeLine.z) / .016, facePoint.y / .009)));
          worked = mix(worked, strand * min(1.6, .2 + .6 * light * looks.x), .8 * chin);
          float splash = smoothstep(.62, .0, bodyPoint.y + .32 * (grain(bodyPoint * 17.) - .5) + .16 * (grain(bodyPoint * 61.) - .5));
          diffuseColor.rgb = mix(worked, vec3(.052, .036, .023) * (.6 + 2.2 * light), .85 * use.w * splash);
        }
      `)
    face.shader(shader, 'costume')
  }
  if (outfit.build) root.scale.multiplyScalar(outfit.build)
  return eyes[figure] && face
}
