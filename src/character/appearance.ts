import { fabric, travelWear } from './travel-wear.ts'
import { expression } from './expression.ts'
import { cloakColour, cloaks, drape, shoulderShape, type Cloak } from './cloaks.ts'
import { Float32BufferAttribute, Color, Vector4, MathUtils, MeshStandardMaterial, SkinnedMesh, type Object3D } from 'three'

export const hair = {
  Flax: 0, Chestnut: 0x60402d, Copper: 0xb35930, Raven: 0x302a2b, Silver: 0xbab7af,
}
export const cloth = {
  Indigo: 0, Madder: 0x752a2a, Spruce: 0x254c3e, Heather: 0x583853,
  Ochre: 0x906127, Charcoal: 0x292a2d, Linen: 0x97876b,
}
export const beard = { Trimmed: -.024, Natural: 0, Full: .033, Long: .065 }
export const build = { Lean: -.11, Regular: 0, Broad: .12, Stout: .21 }
export interface Appearance {
  cloak: Cloak
  hair: keyof typeof hair
  beard: keyof typeof beard
  cloth: keyof typeof cloth
  build: keyof typeof build
}

export const original: Appearance = { cloak: 'Fur', hair: 'Flax', beard: 'Natural', cloth: 'Indigo', build: 'Regular' }
export const appearanceKey = 'northbound.traveller.v1'

export function readAppearance(raw: string | null): Appearance {
  try {
    const data = JSON.parse(raw ?? 'null')
    const result = { ...original }
    for (const [key, options] of Object.entries({ hair, beard, cloth, build, cloak: cloaks })) {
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

// Bind-space regions for the owner-supplied 1.8 m traveller. Leave other rigs alone.
// Use the albedo to distinguish the dyed wool from leather, fur and embroidery.
export function travellerAppearance(model: Object3D) {
  const node = model.getObjectByName('char1')
  if (!(node instanceof SkinnedMesh) || !(node.material instanceof MeshStandardMaterial)
    || node.geometry.getAttribute('position').count !== 23877) return
  if (!node.userData.ownGeometry) {
    node.geometry = node.geometry.clone()
    node.userData.ownGeometry = true
  }
  const pos = node.geometry.getAttribute('position')
  const rest = pos.clone()
  node.geometry.setAttribute('yoke', new Float32BufferAttribute(new Float32Array(pos.count), 1))
  let fitted: ReturnType<typeof shoulderShape>
  let panel: ReturnType<typeof drape>
  let lastCut = ''
  const mantle = { value: new Color(0) }
  const material = node.material.clone()
  node.material = material
  const hairTint = { value: new Color() }
  const clothTint = { value: new Color() }
  const face = expression(new Vector4(-.0015,1.672,.0335,1),0)
  expressions.set(model, face)
  const blood = { value: 0 }
  stains.set(model, blood)
  material.onBeforeCompile = shader => {
    shader.uniforms.travelState = { value: travelWear(model) }
    shader.uniforms.blood = blood
    shader.uniforms.mantle = mantle
    shader.uniforms.hairTint = hairTint
    shader.uniforms.clothTint = clothTint
    shader.vertexShader = 'uniform vec3 mantle; attribute float yoke; varying float shoulder; varying vec3 bindPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbindPoint = position; shoulder = yoke;').replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        if (mantle.r > 0.) {
          vec3 rounded = normalize(vec3(position.x*.6, max(.015, position.y-1.29),position.z));
          objectNormal = mix(objectNormal,rounded,smoothstep(.04,.4,yoke));
        }
      `)
    shader.fragmentShader = `
      varying float shoulder; uniform vec3 mantle; varying vec3 bindPoint;
      uniform vec3 hairTint, clothTint; uniform float blood; uniform vec4 travelState;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 c = diffuseColor.rgb;
      float luma = dot(c, vec3(.25,.65,.10));
      float side = abs(bindPoint.x);
      float h = bindPoint.y;
      float front = bindPoint.z;
      float wool = smoothstep(.002,.014,c.b - c.r) * (1.-smoothstep(1.43,1.52,h));
      if (clothTint.r > 0.) diffuseColor.rgb = mix(c,clothTint*min(luma/.019,2.4),wool);
      if (mantle.r > 0.) {
        float seam = smoothstep(.32,.42,shoulder)*(1.-smoothstep(.42,.52,shoulder));
        vec3 hide = mantle*(.82+.27*min(1.,luma*6.)) + seam*vec3(.17,.094,.035);
        diffuseColor.rgb = mix(diffuseColor.rgb,hide,smoothstep(.05,.35,shoulder));
      }
      ${fabric}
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
      float crown = smoothstep(1.71,1.75,h) + (1.-smoothstep(.01,.055,front))*smoothstep(1.57,1.65,h);
      float chin = (1.-smoothstep(1.59,1.625,h))*smoothstep(.042,.075,front)
                 * (1.-smoothstep(.07,.092,side))*smoothstep(1.43,1.5,h);
      float strands = min(1.,crown+chin) * (1.-smoothstep(.25,.52,c.r));
      if (hairTint.r > 0.) diffuseColor.rgb = mix(diffuseColor.rgb,hairTint*min(luma/.10,1.32),strands);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      if (mantle.r > 0.) normal = normalize(mix(normal,normalize(vNormal),smoothstep(.04,.35,shoulder)));
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor - wetCloth * .31 + .07 * textile, .22, 1.);
    `)
    face.shader(shader, 'position')
  }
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
    const cut = style.cloak + style.build
    if (cut !== lastCut) {
      panel?.removeFromParent()
      panel?.geometry.dispose()
      panel?.material.dispose()
      panel = undefined
      if (style.cloak !== 'Fur') {
        fitted ??= shoulderShape(node)
        if (style.cloak !== 'Leather') panel = drape(node, style.cloak, build[style.build])
      }
      lastCut = cut
    }
    mantle.value.setHex(cloakColour(style.cloak))
    hairTint.value.setHex(hair[style.hair])
    clothTint.value.setHex(cloth[style.cloth])
    for (const [n, i] of indices.entries()) {
      const fit = style.cloak === 'Fur' ? undefined : fitted?.(i)
      const x = fit?.[0] ?? rest.getX(i), y = fit?.[1] ?? rest.getY(i), z = fit?.[2] ?? rest.getZ(i)
      const side = Math.abs(x)
      const jaw = smooth(y,1.51,1.54) * (1-smooth(y,1.537,1.596))
        * smooth(z,.04,.085) * (1-smooth(side,.035,.075))
      // Fade towards shoulders, wrists and knees so the sockets stay on the rig.
      const torso = smooth(y,.43,.78) * (1-smooth(y,1.27,1.51)) * (1-smooth(side,.19,.34))
      const width = build[style.build] * torso
      const length = beard[style.beard] * jaw
      const to = [x*(1+width), y-length, z*(1+width*.78)+length*.35] as const, was = n * 3
      pos.setXYZ(i, pos.getX(i)+to[0]-last[was]!, pos.getY(i)+to[1]-last[was+1]!, pos.getZ(i)+to[2]-last[was+2]!)
      to.forEach((value, k) => { last[was+k] = value })
    }
    pos.needsUpdate = true
  }
}
