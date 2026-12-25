import { fabric, travelWear } from './travel-wear.ts'
import { expression } from './expression.ts'
import { build, deep, girth, type Build } from './builds.ts'
import { cloakCloth, cloaks, type Cloak } from './cloaks.ts'
import { trousers, tunics, type Trousers, type Tunic } from './clothes.ts'
import { bath, bathing, dyeOf, dyes, ownFur, ownTrousers, type Bath, type Dye } from './dyes.ts'
import { dresser, type Tailor } from './garments.ts'
import { bareSkin, strands } from './groom.ts'
import {
  beardColour, beardColours, beards, complexions, eyeColours, hairColours, hairstyles,
  type Beard, type BeardColour, type Complexion, type EyeColour, type Growth, type HairColour, type Hairstyle,
} from './looks.ts'
import { Color, Vector4, MathUtils, MeshStandardMaterial, SkinnedMesh, type Object3D } from 'three'

export interface Appearance {
  hairstyle: Hairstyle
  hair: HairColour
  beard: Beard
  beardColour: BeardColour
  complexion: Complexion
  eyes: EyeColour
  build: Build
  tunic: Tunic
  /** The dyes of his tunic, trousers and cloak. */
  cloth: Dye
  trousers: Trousers
  trouserDye: Dye
  cloak: Cloak
  cloakDye: Dye
}

export const original: Appearance = {
  hairstyle: 'Swept', hair: 'Flax', beard: 'Natural', beardColour: 'Same', complexion: 'Fair', eyes: 'Grey', build: 'Regular',
  tunic: 'Travelling', cloth: 'Made', trousers: 'Travelling', trouserDye: 'Made', cloak: 'Fur', cloakDye: 'Made',
}
export const appearanceKey = 'northbound.traveller.v1'
/** Every choice there is. A saved one that is not here is as he came. */
export const choices: Readonly<Record<keyof Appearance, object>> = {
  hairstyle: hairstyles, hair: hairColours, beard: beards, beardColour: beardColours, complexion: complexions, eyes: eyeColours, build,
  tunic: tunics, cloth: dyes, trousers, trouserDye: dyes, cloak: cloaks, cloakDye: dyes,
}

export function readAppearance(raw: string | null): Appearance {
  try {
    const data = JSON.parse(raw ?? 'null')
    const result = { ...original }
    for (const [key, options] of Object.entries(choices)) {
      if (typeof data?.[key] === 'string' && Object.hasOwn(options, data[key]))
        Object.assign(result, { [key]: data[key] })
    }
    return result
  } catch { return { ...original } }
}

const stains = new WeakMap<Object3D, { value: number }>()
export function stainCloth(model: Object3D, amount: number) {
  const blood = stains.get(model)
  if (blood) blood.value = MathUtils.clamp(blood.value + amount, 0, 1)
}

const expressions = new WeakMap<Object3D, ReturnType<typeof expression>>()

export function animateFace(model: Object3D, time: number) {
  expressions.get(model)?.update(time, false, travelWear(model).w)
}

/** Blood on the front of what he has on; `h` and `front` are up and forward. */
const spatter = `
      if (blood > 0. && h > .53 && h < 1.52) {
        vec3 grain = floor(bindPoint*175.);
        float spatter = fract(sin(dot(grain,vec3(17.12,45.41,67.15)))*4187.);
        float drip = sin(254.*bindPoint.x + 15.*h + 97.*front);
        float spread = length(vec2((h-1.21)*.81,bindPoint.x+.12));
        float spots = smoothstep(.68,.96,spatter+.13*drip);
        float splash = 1.-smoothstep(.042,.16,spread+.032*drip+.035*spatter);
        float mask = max(splash,spots*(1.-smoothstep(.1,.39,spread)));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.11,.004,.002),blood*mask*.87);
      }
`
/** Wet wool is darker, and shines a little. */
const damper = `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor - wetCloth * .31 + .07 * textile, .22, 1.);
`

/** His trousers and his fur, in the dyes chosen for them. `marks`: trousers, fur, hair, beard. */
const dyed = `
      if (legTint.r > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, legTint * luma, .92 * marks.x * (1. - smoothstep(.07, .12, luma)) * smoothstep(.36, .42, h));
      if (furTint.r > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, furTint * luma, .75 * marks.y);
`
/** The colours of his hair, beard, skin and eyes. */
const complexion = `
      float strands = 1. - smoothstep(.25, .52, c.r);
      float brow = smoothstep(1.674, 1.678, h) * (1. - smoothstep(1.7, 1.71, h)) * smoothstep(.055, .065, front) * smoothstep(.004, .012, side);
      if (hairTint.r > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, hairTint * min(luma / .1, 1.32), strands * max(marks.z, .7 * brow));
      if (beardTint.r > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, beardTint * min(luma / .1, 1.32), strands * marks.w);
      // Skin is redder than anything else on him; between hairs less so.
      float red = c.r - c.g, hue = red / max(c.r, .001);
      float flesh = max(smoothstep(.02, .08, red) * smoothstep(.36, .47, hue), smoothstep(.02, .06, red) * smoothstep(.2, .35, hue) * (1. - max(marks.z, marks.w)));
      flesh *= max(smoothstep(.4, .44, side), smoothstep(1.4, 1.47, h)) * (1. - marks.y);
      diffuseColor.rgb *= mix(vec3(1.), skinTint, flesh);
      float iris = (1. - smoothstep(.0045, .0062, length(vec2(abs(bindPoint.x + .0015) - .0337, h - 1.6722)))) * (1. - smoothstep(.02, .08, red)) * step(.05, front);
      if (eyeTint.r > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, eyeTint * min(luma / .2, 1.6), .85 * iris);
`

// Bind-space regions for the owner-supplied 1.8 m traveller. Leave other rigs alone.
// Use the albedo to distinguish the dyed wool from leather, fur and embroidery.
// `changed` is told when he has it on, for clothes may have to be fetched.
export function travellerAppearance(model: Object3D, changed?: () => void) {
  const node = model.getObjectByName('char1')
  if (!(node instanceof SkinnedMesh) || !(node.material instanceof MeshStandardMaterial)
    || node.geometry.getAttribute('position').count !== 23877) return
  if (!node.userData.ownGeometry) {
    node.geometry = node.geometry.clone()
    node.userData.ownGeometry = true
  }
  const pos = node.geometry.getAttribute('position')
  const rest = pos.clone()
  const material = node.material.clone()
  node.material = material
  // Black where he keeps his own colour.
  const colours = { hair: { value: new Color() }, beard: { value: new Color() }, skin: { value: new Color() }, eyes: { value: new Color() }, cloth: { value: new Color() }, legs: { value: new Color() }, fur: { value: new Color() } }
  // Hair that is not his own has no colour until it is given one.
  const tints = { hair: { value: new Color() }, beard: { value: new Color() }, skin: colours.skin }
  const face = expression(new Vector4(-.0015,1.672,.0335,1),0)
  expressions.set(model, face)
  const blood = { value: 0 }
  stains.set(model, blood)
  material.onBeforeCompile = shader => {
    shader.uniforms.travelState = { value: travelWear(model) }
    shader.uniforms.blood = blood
    Object.assign(shader.uniforms, {
      hairTint: colours.hair, beardTint: colours.beard, skinTint: colours.skin, eyeTint: colours.eyes,
      clothTint: colours.cloth, legTint: colours.legs, furTint: colours.fur,
    })
    shader.vertexShader = 'attribute vec4 marked; varying vec4 marks; varying vec3 bindPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbindPoint = position; marks = vec4(marked.xyz, 1. - marked.w);')
    shader.fragmentShader = `
      varying vec3 bindPoint; varying vec4 marks;
      uniform vec3 hairTint, beardTint, skinTint, eyeTint, clothTint, legTint, furTint; uniform float blood; uniform vec4 travelState;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 c = diffuseColor.rgb;
      float luma = dot(c, vec3(.25,.65,.10));
      float side = abs(bindPoint.x);
      float h = bindPoint.y;
      float front = bindPoint.z;
      float wool = smoothstep(.002,.014,c.b - c.r) * (1.-smoothstep(1.55,1.58,h));
      if (clothTint.r > 0.) diffuseColor.rgb = mix(c,clothTint*min(luma/.019,2.4),wool);
      ${dyed}
      ${fabric}
      ${spatter}
      ${complexion}
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', damper)
    face.shader(shader, 'position')
  }
  // Other clothes get as wet and as dirty as his own.
  const soil = (other: MeshStandardMaterial, dyed: Bath) => {
    other.onBeforeCompile = shader => {
      shader.uniforms.travelState = { value: travelWear(model) }
      shader.uniforms.blood = blood
      Object.assign(shader.uniforms, dyed)
      shader.vertexShader = 'varying vec3 bindPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nbindPoint = position;')
      shader.fragmentShader = 'varying vec3 bindPoint; uniform float blood; uniform vec4 travelState;\n' + bathing + shader.fragmentShader
        .replace('#include <map_fragment>', `
          #include <map_fragment>
          float h = bindPoint.y, front = bindPoint.z, wool = 0.;
          diffuseColor.rgb = bathed(diffuseColor.rgb, h);
          ${fabric}
          ${spatter}
        `).replace('#include <roughnessmap_fragment>', damper)
    }
  }
  // What he has had on is kept, for the next time.
  const made = new Map<string, MeshStandardMaterial>(), bare = new Map<string, ReturnType<typeof bareSkin>>()
  let look = original
  const tailor: Tailor = ({ file, mesh, stuff, stubble }, source, shade) => {
    if (stuff === 'own') return material
    if (stuff === 'scalp' || stuff === 'jaw') {
      const skin = bare.get(stuff) ?? bareSkin(source, tints, stuff === 'scalp' ? tints.hair : tints.beard, face)
      bare.set(stuff, skin)
      skin.wear(shade, stubble)
      return skin.material
    }
    const dye = stuff === 'yoke' ? look.cloakDye : mesh === 'top' ? look.cloth : mesh === 'legs' ? look.trouserDye : 'Made'
    const id = [file, mesh, stuff === 'yoke' && look.cloak, dye].join(), known = made.get(id)
    if (known) return known
    let cloth: MeshStandardMaterial
    if (stuff === 'hair') cloth = strands(source, tints.hair)
    else if (stuff === 'beard') cloth = strands(source, tints.beard, face)
    else if (stuff === 'yoke') cloth = cloakCloth(look.cloak, dyes[dye])
    else soil(cloth = source.clone(), bath(file.replace('garment-', '') + ':' + mesh, dye))
    made.set(id, cloth)
    return cloth
  }
  const wear = dresser(node, rest, tailor)
  const smooth = MathUtils.smoothstep
  const indices: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y > .43 && y < 1.596) indices.push(i)
  }
  // Where these looks last had each vertex. Only the change is added, so that
  // hair and cloth drawn in under gear (tuck.ts) stay there.
  const last = indices.flatMap((i) => [rest.getX(i), rest.getY(i), rest.getZ(i)])
  return (style: Appearance) => {
    look = style
    const hue = (tint: { value: Color }, own: boolean, colour: number) => tint.value.setHex(own ? 0 : colour)
    const beardHue = style.beardColour === 'Same' ? style.hair : style.beardColour
    tints.hair.value.setHex(hairColours[style.hair])
    tints.beard.value.setHex(beardColour(style.beardColour, style.hair))
    hue(colours.hair, style.hair === 'Flax', hairColours[style.hair])
    hue(colours.beard, beardHue === 'Flax', tints.beard.value.getHex())
    colours.skin.value.fromArray(complexions[style.complexion])
    colours.eyes.value.setHex(eyeColours[style.eyes])
    colours.cloth.value.setHex(dyes[style.cloth])
    colours.legs.value.copy(dyeOf(style.trouserDye, ownTrousers))
    colours.fur.value.copy(dyeOf(style.cloakDye, ownFur))
    void wear({
      ...style, cloakDye: dyes[style.cloakDye], dyes: style.cloth + style.trouserDye,
      marked: style.hair !== 'Flax' || beardHue !== 'Flax' || style.complexion !== 'Fair'
        || (style.trousers === 'Travelling' && style.trouserDye !== 'Made') || (style.cloak === 'Fur' && style.cloakDye !== 'Made'),
    }).then((other) => { if (other) changed?.() })
    // Another beard is not his chin.
    const longer = (beards[style.beard] as Growth).own ?? 0
    for (const [n, i] of indices.entries()) {
      const x = rest.getX(i), y = rest.getY(i), z = rest.getZ(i)
      const side = Math.abs(x)
      const jaw = smooth(y,1.51,1.54) * (1-smooth(y,1.537,1.596))
        * smooth(z,.04,.085) * (1-smooth(side,.035,.075))
      const width = girth(build[style.build], x, y)
      const length = longer * jaw
      const to = [x*(1+width), y-length, z*(1+width*deep)+length*.35] as const, was = n * 3
      pos.setXYZ(i, pos.getX(i)+to[0]-last[was]!, pos.getY(i)+to[1]-last[was+1]!, pos.getZ(i)+to[2]-last[was+2]!)
      to.forEach((value, k) => { last[was+k] = value })
    }
    pos.needsUpdate = true
  }
}
